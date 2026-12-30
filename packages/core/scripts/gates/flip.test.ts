import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { ROUTERS } from "../../src/routers/index.ts";
import { changeOneStop, fitFlip, flipOutcome, flipPassed, flipTable, judge, SCHEMA, SECTIONS_FILE, SECTIONS_WANT, scaleFlip, sectionsAttempts, winFlip, withSpin, type ArmRead, type FlipArm } from "./flip.ts";
import { firstDifference } from "./same-stops.ts";
import { WIN_PAIR, type WinArm } from "./win-fixture.ts";

const read = (over: Partial<ArmRead>): ArmRead => ({ id: "a", fault: null, exit: 0, text: "pass", ...over });
const clean: FlipArm = judge(read({}), { exit: 0, reason: "pass" });
const fault: FlipArm = judge(read({ id: "b", fault: "150 MB", exit: 1, text: "fail: above" }), { exit: 1, reason: "above" });

describe("judge", () => {
  it("needs the exit code and the reason", () => {
    expect(clean.ok).toBe(true);
    expect(judge(read({ exit: 1 }), { exit: 0, reason: "pass" }).ok).toBe(false);
    expect(judge(read({ text: "crash" }), { exit: 0, reason: "pass" }).ok).toBe(false);
  });

  it("does not read a crash as a red", () => {
    expect(judge(read({ fault: "150 MB", exit: 1, text: "TypeError: x" }), { exit: 1, reason: "above" }).ok).toBe(false);
    expect(judge(read({ fault: "150 MB", exit: null, text: "" }), { exit: 1, reason: "above" }).ok).toBe(false);
  });
});

describe("flipPassed", () => {
  it("passes on a green clean arm and a red fault arm", () => {
    expect(flipPassed([clean, fault])).toBe(true);
  });

  it("fails on an arm that is not as stated", () => {
    expect(flipPassed([clean, { ...fault, ok: false }])).toBe(false);
    expect(flipPassed([{ ...clean, ok: false }, fault])).toBe(false);
  });

  it("fails when an arm of the pair is absent", () => {
    expect(flipPassed([clean])).toBe(false);
    expect(flipPassed([fault])).toBe(false);
    expect(flipPassed([])).toBe(false);
  });
});

describe("flipOutcome", () => {
  const noRead = judge(read({ exit: 1, text: "cannot decide, in the words of the home cannot decide: no read", runs: 4, noRead: true }), { exit: 1, reason: "no read" });

  it("reads an arm with no read as not stated, whatever its exit code and text", () => {
    expect(noRead.ok).toBe(false);
  });

  it("gives pass, fail and no read", () => {
    expect(flipOutcome([clean, fault])).toBe("pass");
    expect(flipOutcome([noRead, fault])).toBe("no read");
    expect(flipOutcome([clean, { ...fault, ok: false }])).toBe("fail");
    expect(flipOutcome([clean])).toBe("fail");
  });

  it("puts a fail before a no read", () => {
    expect(flipOutcome([noRead, { ...fault, ok: false }])).toBe("fail");
  });

  it("names a no read in the table", () => {
    const table = flipTable({ schema: SCHEMA, check: "sections", arms: [noRead, fault], passed: false, outcome: "no read", env: { cpu: "c", cores: 1, os: "linux", arch: "x64", node: "v26", mode: "fresh" } });
    expect(table).toContain("## The flip of `sections`: no read");
    expect(table).toContain("| 4 |  | no read |");
  });
});

describe("the wanted reads of the sections flip", () => {
  // The texts of the runs of the job sections of run 44204869166, with the outcome first, as sectionsFlip writes them.
  const beyond = "fail, in the words of the home cannot decide: The home finds the head beyond the limit 1.10 of the fixed base (ratio 1.420, floor 1.250).";
  const slower = "fail, in the words of the home slower: The home finds the head slower than the parent (ratio 1.232).";
  const unread = "cannot decide, in the words of the home cannot decide: The home cannot decide the head against the limit 1.10 of the fixed base (ratio 1.149, bound 1.214).";
  const closed = "fail, in the words of the home not measured: A check has no time, so the run fails (FAIL-CLOSED).";
  const passed = "pass, in the words of the home same: The home finds the head same against the parent (ratio 0.998).";

  it("takes only a decided fail of the check against the fixed base as the red of the slower arm", () => {
    expect(judge(read({ fault: "spin", exit: 1, text: beyond }), SECTIONS_WANT.slower).ok).toBe(true);
    expect(judge(read({ fault: "spin", exit: 1, text: slower }), SECTIONS_WANT.slower).ok).toBe(false);
    expect(judge(read({ fault: "spin", exit: 1, text: unread }), SECTIONS_WANT.slower).ok).toBe(false);
    expect(judge(read({ fault: "spin", exit: 1, text: closed }), SECTIONS_WANT.slower).ok).toBe(false);
  });

  it("gives the clean arm up to 3 runs of 2 times the rounds, after a first run of the base rounds or in its place", () => {
    expect(sectionsAttempts("clean", "1")).toEqual(["1", "2", "2", "2"]);
    expect(sectionsAttempts("clean", "2")).toEqual(["2", "2", "2"]);
    expect(sectionsAttempts("slower", "1")).toEqual(["1", "2"]);
    expect(sectionsAttempts("slower", "2")).toEqual(["1", "2"]);
  });

  it("takes only a pass as the green of the clean arm, and not a text that says it does not pass", () => {
    expect(judge(read({ exit: 0, text: passed }), SECTIONS_WANT.clean).ok).toBe(true);
    expect(judge(read({ exit: 0, text: `${unread} A run that cannot decide does not pass.` }), SECTIONS_WANT.clean).ok).toBe(false);
  });
});

describe("withSpin", () => {
  it("wraps the router of the real file", () => {
    const source = readFileSync(new URL(`../../../../${SECTIONS_FILE}`, import.meta.url), "utf8");
    const spun = withSpin(source, 0.2);
    expect(spun.split("export function sectionsRouter(").length).toBe(2);
    expect(spun).toContain("function flipPlainRouter(options: SectionsOptions): Router {");
    expect(spun).toContain("* 1.2;");
  });

  it("refuses a file with no anchor", () => {
    expect(() => withSpin("const a = 1;", 0.2)).toThrow("does not hold one");
  });
});

describe("the stops", () => {
  it("changes one stop and keeps the others", () => {
    const text = `${JSON.stringify({ budget: 1, evaluations: 4 })}\n${JSON.stringify({ budget: 10, evaluations: 9 })}\n`;
    const changed = changeOneStop(text).split("\n");
    expect(JSON.parse(changed[0]!)).toEqual({ budget: 1, evaluations: 5 });
    expect(changed.slice(1)).toEqual(text.split("\n").slice(1));
  });

  it("finds the first difference of two files", () => {
    const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
    expect(firstDifference(bytes("abc"), bytes("abc"))).toBeNull();
    expect(firstDifference(bytes("abc"), bytes("abd"))).toBe(2);
    expect(firstDifference(bytes("abc"), bytes("ab"))).toBe(2);
    expect(firstDifference(bytes(""), bytes(""))).toBeNull();
  });
});

describe("flipTable", () => {
  it("states the result and each arm", () => {
    const table = flipTable({ schema: SCHEMA, check: "heap", arms: [clean, fault], passed: true, outcome: "pass", env: {} as never });
    expect(table).toContain("The flip of `heap`: passed");
    expect(table).toContain("| b | 150 MB | 1 | 1 | above |");
  });
});

describe("the budgets of the heap gate", () => {
  it("name each default router, so that no default router is out of the gate", () => {
    const budgets = JSON.parse(readFileSync(new URL("../data/heap/budgets.json", import.meta.url), "utf8")) as { routers: Readonly<Record<string, unknown>> };
    for (const router of ROUTERS) expect(Object.keys(budgets.routers)).toContain(router.name);
  });
});

describe("the static imports of flip.ts", () => {
  // The job summary of xplat.yml starts `flip.ts --check xplat` with no installed package. Node strips an `import type`, so it loads nothing.
  it("load no package, so the job summary of xplat.yml can start the flip with no install", () => {
    const patterns = [/^import\s+(?!type\s)[^;"]*?\sfrom\s*"([^"]+)"/gm, /^import\s*"([^"]+)"/gm, /^export\s+(?!type\s)(?:\*|\{[^}]*\})\s*from\s*"([^"]+)"/gm];
    const seen = new Set<string>();
    const packages: string[] = [];
    const visit = (url: URL): void => {
      if (seen.has(url.href)) return;
      seen.add(url.href);
      const src = readFileSync(url, "utf8");
      for (const pattern of patterns) {
        for (const m of src.matchAll(pattern)) {
          const spec = m[1]!;
          if (spec.startsWith("node:")) continue;
          if (spec.startsWith(".")) visit(new URL(spec, url));
          else packages.push(`${url.pathname.split("/scripts/")[1] ?? url.pathname}: ${spec}`);
        }
      }
    };
    visit(new URL("./flip.ts", import.meta.url));
    expect(packages).toEqual([]);
    // The walk reaches the files of the verdict, so it reads more than flip.ts.
    expect([...seen].some((href) => href.endsWith("/sections-gate-verdict.ts"))).toBe(true);
  });
});

describe("the flips that time nothing", () => {
  // These flips read stored or made records, so `CI OK` holds them on each pull request.
  const inFolder = <T>(run: (dir: string) => T): T => {
    const dir = mkdtempSync(join(tmpdir(), "flip-test-"));
    try {
      return run(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const notStated = (arms: readonly FlipArm[]): string[] => arms.filter((a) => !a.ok).map((a) => `${a.id}: exit ${a.exit}, ${a.text.slice(0, 400)}`);

  // The two cases of the win test read the same six runs, so the runs of the script start one time.
  const winDir = mkdtempSync(join(tmpdir(), "flip-test-win-"));
  afterAll(() => rmSync(winDir, { recursive: true, force: true }));
  let winArms: readonly FlipArm[] | undefined;
  const winRuns = (): readonly FlipArm[] => (winArms ??= winFlip(winDir));

  it.each([["fit", () => inFolder(fitFlip)], ["scale", () => inFolder(scaleFlip)], ["win", winRuns]] as const)("%s gives a green on the clean copy and a red on each fault", (_name, flip) => {
    const arms = flip();
    expect(notStated(arms)).toEqual([]);
    expect(flipOutcome(arms)).toBe("pass");
  }, 60_000);

  it("gives a loss of the win test that only the stated rule finds", () => {
    winRuns();
    // Without `--decide`, the script reports only, so a loss gives the exit code 0.
    const files = (["hard.jsonl", "hard-times.jsonl"] as const).map((name) => join(winDir, `win-${name}`));
    const report = spawnSync(process.execPath, [fileURLToPath(new URL("../promotion.ts", import.meta.url)), "--candidate", WIN_PAIR.candidate, "--baseline", WIN_PAIR.base, "--corpus", files[0]!, "--time", files[1]!, "--out", join(winDir, "p.md"), "--json", join(winDir, "p.json")], { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: "" } });
    expect(report.status, report.stderr).toBe(0);
    expect(readFileSync(join(winDir, "p.json"), "utf8")).toBe(readFileSync(join(winDir, "win-hard.json"), "utf8"));
    const failed = (arm: WinArm): string[] => {
      const t = (JSON.parse(readFileSync(join(winDir, `win-${arm}.json`), "utf8")) as { sets: { literal: { hard: { pass: boolean }; guards: { key: string; pass: boolean }[]; gain: { pass: boolean }[]; time: { pass: boolean } } }[] }).sets[0]!.literal;
      return [...(t.hard.pass ? [] : ["hard"]), ...t.guards.filter((g) => !g.pass).map((g) => g.key), ...(t.gain.some((g) => g.pass) ? [] : ["gain"]), ...(t.time.pass ? [] : ["time"])];
    };
    expect(failed("win")).toEqual([]);
    expect(failed("swapped")).toEqual(["R1.crossings", "gain"]);
    expect(failed("equal")).toEqual(["gain"]);
    expect(failed("hard")).toEqual(["hard"]);
    expect(failed("guard")).toEqual(["R5.q95"]);
    expect(failed("slow")).toEqual(["time"]);
  }, 60_000);
});
