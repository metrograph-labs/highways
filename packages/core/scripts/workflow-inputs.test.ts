// The inputs of the hand-started workflows reach their scripts. GitHub reads a workflow only after its merge, so a lost input shows first in a run of an hour.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPTS = fileURLToPath(new URL(".", import.meta.url));
const workflow = (name: string): string => readFileSync(join(SCRIPTS, "../../../.github/workflows", name), "utf8");
/** This function gives the shell text of the step with the name, without its indent. */
const stepOf = (text: string, name: string): string => {
  const [, after = ""] = text.split(new RegExp(`name: ${name}\\n`));
  return (/run: \|\n((?: {10}.*\n)+)/.exec(after)?.[1] ?? "").replaceAll(/^ {10}/gm, "");
};

let folder = "";
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "workflow-inputs-"));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("Grammar screen", () => {
  const text = workflow("grammar-screen.yml");

  it("takes its shards from the plan job, and each job reads the same file of points", () => {
    expect(text).toContain("shard: ${{ fromJSON(needs.plan.outputs.shards) }}");
    expect(text.match(/grammar-points\.ts "/g)).toHaveLength(1);
    expect(text.match(/name: grammar-points$/gm)).toHaveLength(3);
  });

  it("has a default budget that keeps each shard below half of the time limit", () => {
    const shards = /shards:\n.*\n\s+default: "([^"]+)"/.exec(text)![1]!;
    const minutes = Number(/minutes:\n.*\n\s+default: "(\d+)"/.exec(text)![1]);
    const file = join(folder, "points.json");
    const out = execFileSync(process.execPath, [join(SCRIPTS, "grammar-points.ts"), file, "1000", "1", shards, "screen-v1"], { encoding: "utf8" });
    const list = JSON.parse(out.trimEnd().split("\n").at(-1)!) as number[];
    const { parts } = JSON.parse(readFileSync(file, "utf8")) as { parts: { seconds: number }[] };
    expect(list).toEqual(parts.map((_, k) => k));
    expect(Math.max(...parts.map((p) => p.seconds))).toBeLessThanOrEqual((minutes * 60) / 2);
  }, 30_000);
});

describe("Sweep", () => {
  /** This function runs the shell that makes the arguments of the sweep, with a stand-in for `node` that prints them. */
  const argsOf = (env: Record<string, string>): string => {
    const shell = stepOf(workflow("sweep.yml"), "Sweep the options");
    const make = shell.split("\n").filter((line) => /^(args=|if \[ )/.test(line)).join("\n");
    expect(make).toContain("--pairs");
    const run = spawnSync("bash", ["-euo", "pipefail", "-c", `${make}\necho "\${args[@]}"`], { encoding: "utf8", env: { PATH: process.env["PATH"] ?? "", GITHUB_WORKSPACE: "/w", RECORD: "r.json", STEP: "router", STRATEGIES: "repel", FAMILIES: "", DRAW: "", PAIRS: "", OPTIONS: "true", ...env } });
    expect(run.stderr).toBe("");
    return run.stdout.trim();
  };

  it("gives no new argument at the defaults", () => {
    expect(argsOf({})).toBe("--step router --strategy repel --out /w/out/r.json");
    // A run of the schedule has no inputs, so the value is empty.
    expect(argsOf({ OPTIONS: "" })).toBe("--step router --strategy repel --out /w/out/r.json");
  });

  it("gives the pairs and the defaults-only read to the script, each with no fit", () => {
    expect(argsOf({ PAIRS: "2" })).toMatch(/ --pairs 2 --fit no$/);
    expect(argsOf({ OPTIONS: "false" })).toMatch(/ --options no --fit no$/);
  });
});

describe("Records", () => {
  const text = workflow("records.yml");

  it("offers only records that have a script", () => {
    const names = [...text.split("options:\n")[1]!.split("\n      records:")[0]!.matchAll(/^ {10}- ([a-z0-9-]+)$/gm)].map((m) => m[1]!);
    expect(names).toContain("route-tie");
    expect(names.filter((name) => !existsSync(join(SCRIPTS, `${name}.ts`)))).toEqual([]);
  });

  it("stops at a name with no script before it starts a script", () => {
    const shell = stepOf(text, "Write the records");
    const fake = join(folder, "node");
    writeFileSync(fake, "#!/bin/sh\necho \"STARTED $1\"\n", { mode: 0o755 });
    const run = (records: string) =>
      spawnSync("bash", ["-euo", "pipefail", "-c", shell], { encoding: "utf8", cwd: join(SCRIPTS, "../../.."), env: { PATH: `${folder}:${process.env["PATH"] ?? ""}`, RECORDS: records, GITHUB_STEP_SUMMARY: join(folder, "summary.md") } });
    const bad = run("through-check ../../../etc/passwd");
    expect(bad.status).toBe(1);
    expect(bad.stdout).not.toContain("STARTED");
    expect(bad.stdout).toContain("is not a script of a record");
  });
});

describe("Sections bisect", () => {
  it("checks the names of the routers in the plan job", () => {
    expect(workflow("sections-bisect.yml")).toMatch(/--plan "\$PAIRS" --rounds "\$ROUNDS" --routers "\$ROUTERS"/);
  });
});
