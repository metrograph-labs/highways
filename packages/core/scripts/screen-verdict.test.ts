// The tests of the verdict step of `Screen` (VERDICT-RUN): the rule of the rows, the bases, the list of steps and the check.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseLines, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { baseWays, baseWaysLine, checkRows, recordsText, screenVerdicts, snapshotRows, snapshotStrategies, STEP_BASE, type StoredSnapshot, VERDICT_STEPS } from "./screen-verdict.ts";

const root = new URL("../../../", import.meta.url);
const verdicts = new URL("docs/research/verdicts/", root);

describe("snapshotStrategies", () => {
  it("keeps the built-in strategies of the records in their sequence, without the base", () => {
    expect(snapshotStrategies(["shared", "corners", "variant-a", "trunks", "corners"], ["trunks", "corners", "shared", "seams"], "shared")).toEqual(["corners", "trunks"]);
  });

  it("gives no strategy when the records hold only opt-in strategies", () => {
    expect(snapshotStrategies(["variant-a", "variant-b"], ["corners"], "shared")).toEqual([]);
  });
});

describe("STEP_BASE", () => {
  it("gives the base of each committed snapshot of the page", () => {
    const files = readdirSync(verdicts).filter((f) => /^screen-v\d+-[a-z]+\.json$/.test(f));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const snapshot = JSON.parse(readFileSync(new URL(file, verdicts), "utf8")) as { step: string; base: string };
      expect(STEP_BASE[snapshot.step], file).toBe(snapshot.base);
    }
  });

  it("has a base for each step of the verdict", () => {
    for (const step of VERDICT_STEPS) expect(STEP_BASE[step], step).toBeDefined();
  });
});

describe("VERDICT_STEPS", () => {
  it("is the list of steps in the condition of the verdict step of screen-run.yml", () => {
    const text = readFileSync(new URL(".github/workflows/screen-run.yml", root), "utf8");
    const lists = [...text.matchAll(/contains\(fromJSON\('(\[[^\]]*\])'\), matrix\.step\)/g)].map((m) => JSON.parse(m[1]!) as string[]);
    expect(lists).toEqual([[...VERDICT_STEPS]]);
  });
});

describe("checkRows", () => {
  const row = (strategy: string, guard: string, label: string) => ({ strategy, guard, label });

  it("passes when each row has the same label", () => {
    const rows = [row("corners", "R1", "better"), row("corners", "R4", "no verdict")];
    expect(checkRows(rows, rows)).toEqual({ moved: [], missing: [], added: [] });
  });

  it("names a moved label, a missing row and a new row", () => {
    const stored = [row("corners", "R1", "better"), row("trunks", "R1", "worse")];
    const fresh = [row("corners", "R1", "depends on the mix"), row("seams", "R1", "better")];
    expect(checkRows(stored, fresh)).toEqual({
      moved: ['corners R1: the label moved from "better" to "depends on the mix"'],
      missing: ["trunks R1: the row is missing"],
      added: ["seams R1: a row that the snapshot does not have"],
    });
  });
});

describe("baseWays", () => {
  const record = (strategy: string, input: string, runs?: number): LayoutRecord =>
    ({ strategy, input, measures: runs === undefined ? {} : { "route.bundle.runs": runs } }) as unknown as LayoutRecord;

  it("counts the shared ways of the base only, on each family and on each board", () => {
    const records = [record("shared", "v/keyed/s0", 3), record("shared", "v/keyed/s1", 0), record("shared", "v/plain/s0", 0), record("trunks", "v/plain/s0", 9)];
    const ways = baseWays(records, "shared")!;
    expect(ways).toEqual({ ways: 3, boards: 1, of: 3, families: { keyed: 3, plain: 0 } });
    expect(baseWaysLine("shared", ways)).toBe("The base `shared` has 3 shared ways, on 1 of 3 boards. It has none on 1 of 2 families.");
  });

  it("counts a record with B1 and no B8 as a board with no shared way", () => {
    const none = { strategy: "shared", input: "v/plain/s0", measures: { "route.bundle.ink-saved": 0 } } as unknown as LayoutRecord;
    expect(baseWays([record("shared", "v/keyed/s0", 3), none], "shared")).toEqual({ ways: 3, boards: 1, of: 2, families: { keyed: 3, plain: 0 } });
  });

  it("gives no read when no record of the base has the measure", () => {
    expect(baseWays([record("shared", "v/plain/s0"), record("trunks", "v/plain/s0", 2)], "shared")).toBeUndefined();
  });
});

describe("the guards of a local screen", () => {
  // The room operator `b` has fewer crossings, and more ink too near another lane (R12), on each of the 6 families.
  const records = ["a", "b"].flatMap((strategy, i) =>
    ["u", "v", "w", "x", "y", "z"].map((family): LayoutRecord =>
      ({ stage: "route", step: "whole", strategy, options: {}, corpus: "s", set: "s", input: `s/${family}/s0`, seed: 0, measures: { "route.crossings": 9 - i, "route.lane.separation": 3 + i }, hard: {}, deterministic: true }) as unknown as LayoutRecord),
  );

  it("reads the guards of the step room on records of the step whole", () => {
    expect(screenVerdicts(records, "a", ["b"], undefined, "room").map((r) => `${r.guard} ${r.label}`)).toEqual(["R1 better", "R12 worse"]);
    const stored = { base: "a", guards: "room", rows: [{ strategy: "b", guard: "R1", label: "better" }] };
    expect(snapshotRows(records, stored).map((r) => r.guard)).toEqual(["R1", "R12"]);
  });

  it("reads the level links with the guards `links`, because no route of a level rule changes", () => {
    const levels = records.map((r) => ({ ...r, step: "levels", measures: { "route.crossings": 9, "route.level.far-items": 2, "route.level.ratio.max": 4, "route.level.link-agreement": r.strategy === "b" ? 3 : 5 } }) as LayoutRecord);
    expect(screenVerdicts(levels, "a", ["b"], undefined, "links").map((r) => `${r.guard} ${r.label}`)).toEqual(["Z4 no verdict", "Z5 no verdict", "Z9 better"]);
  });

  it("refuses a local snapshot that names no strategy, and a strategy with no record", () => {
    const dir = mkdtempSync(join(tmpdir(), "screen-verdict-"));
    try {
      const file = join(dir, "screen.jsonl");
      writeFileSync(file, records.map((r) => JSON.stringify(r)).join("\n"));
      const run = (...args: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL("screen-verdict.ts", import.meta.url)), file, "--default", "a", "--guards", "room", "--local", ...args], { encoding: "utf8" });
      expect(run().stderr).toContain("The option --local needs --strategies");
      expect(run("--strategies", "c").stderr).toContain("have no strategy c");
      const out = join(dir, "out.json");
      const good = run("--strategies", "b", "--date", "2026-12-25", "--json", out);
      expect(good.status, good.stderr).toBe(0);
      expect(JSON.parse(readFileSync(out, "utf8"))).toMatchObject({ step: "whole", guards: "room", run: "local-2026-12-25", rows: [{ guard: "R1", label: "better" }, { guard: "R12", label: "worse" }] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});

describe("the local snapshots", () => {
  const folder = new URL("local/", verdicts);
  const files = readdirSync(folder).filter((f) => f.endsWith(".json"));

  it.each(files)("%s reads a guard that its strategies change", (file) => {
    // With the guards of the router, each row of a level rule was 0, so the snapshot told nothing.
    const { rows } = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as { rows: readonly { stratified: number }[] };
    expect(rows.some((r) => r.stratified !== 0)).toBe(true);
  });

  it("name their guards in the file name, a local run and the default of their step", () => {
    const files = readdirSync(folder).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const s = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as { set: string; step: string; guards?: string; part?: string; base: string; run: string; date: string };
      expect(`${s.set}-${s.guards ?? s.step}${s.part === undefined ? "" : `-${s.part}`}.json`).toBe(file);
      expect(s.run, file).toBe(`local-${s.date}`);
      expect(s.base, file).toBe(STEP_BASE[s.step]);
    }
  });
});

describe("the snapshots against the own base of an idea", () => {
  const folder = new URL("own-base/", verdicts);
  const files = readdirSync(folder).filter((f) => f.endsWith(".json"));
  const load = (file: string): StoredSnapshot => JSON.parse(readFileSync(new URL(file, folder), "utf8")) as StoredSnapshot;

  it("has three ideas on three sets, and no base is the default of its step", () => {
    expect(files).toHaveLength(9);
    for (const file of files) expect(load(file).base, file).not.toBe(STEP_BASE[load(file).step]);
  });

  it.each(files)("%s follows from its records", (file) => {
    const records = parseLines<LayoutRecord>(recordsText(fileURLToPath(new URL(file.replace(/json$/, "jsonl.gz"), folder))));
    expect(JSON.parse(JSON.stringify(snapshotRows(records, load(file))))).toEqual(load(file).rows);
  });

  it("gives the numbers of the table of `best-response` in the catalog", () => {
    const text = readFileSync(new URL("../CATALOG.md", verdicts), "utf8");
    for (const set of ["screen-v2", "screen-v3"])
      for (const r of load(`${set}-router-game.json`).rows) {
        if (r.guard === "R11 min") continue;
        const line = text.split("\n").find((l) => l.startsWith(`| \`${set}\` | ${r.guard} |`))!;
        const [, , , label, gain, , counts] = line.split("|").map((c) => c.trim());
        const row = r as unknown as { label: string; stratified: number; families: readonly { sign: number }[] };
        const count = (sign: number): number => row.families.filter((f) => f.sign === sign).length;
        expect([label, counts], line).toEqual([`\`${row.label}\``, `${count(1)}, ${count(0)}, ${count(-1)}`]);
        expect(Number(gain), line).toBe(Number(row.stratified.toFixed(gain!.split(".")[1]!.length)));
      }
  });
});

describe("the committed snapshots", () => {
  it("state the shared ways of their base on each family", () => {
    for (const file of readdirSync(verdicts).filter((f) => /^screen-v\d+-[a-z]+\.json$/.test(f))) {
      const { rows, baseWays: ways } = JSON.parse(readFileSync(new URL(file, verdicts), "utf8")) as { rows: { families: { family: string }[] }[]; baseWays?: { ways: number; families: Record<string, number> } };
      expect(Object.keys(ways?.families ?? {}).sort(), file).toEqual(rows[0]!.families.map((f) => f.family).sort());
      expect(Object.values(ways!.families).reduce((a, b) => a + b, 0), file).toBe(ways!.ways);
    }
  });
});
