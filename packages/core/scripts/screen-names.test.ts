import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, onTestFinished } from "vitest";

const SCRIPT = fileURLToPath(new URL("screen.ts", import.meta.url));
const MODULE = fileURLToPath(new URL("screens/seams.ts", import.meta.url));

/** This function screens one strategy on the smallest family, with the module of `seams`. It gives the result of the program and the names of the records. */
const screened = (strategy: string) => {
  const dir = mkdtempSync(join(tmpdir(), "screen-names-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const out = join(dir, "screen.jsonl");
  const run = spawnSync(process.execPath, [SCRIPT, "--step", "router", "--set", "screen-v1", "--families", "tiny-uniform", "--strategy", strategy, "--module", MODULE, "--baselines", "shared", "--out", out], { cwd: dir, encoding: "utf8" });
  const names = (): string[] => [...new Set(readFileSync(out, "utf8").trim().split("\n").map((line) => (JSON.parse(line) as { strategy: string }).strategy))].sort();
  return { run, names };
};

// The workflow `Screen` gives the names of `strategy` to the screen and to the promotion test. So the name of a strategy of `module` must work there.
describe("the names of `--strategy` of the screen", () => {
  it("finds a router of the module by its name, so the workflow can judge it", () => {
    const { run, names } = screened("seams");
    expect(run.stderr).not.toContain("Error");
    expect(run.status).toBe(0);
    expect(names()).toEqual(["seams", "shared"]);
  }, 60_000);

  it("refuses a name with no strategy", () => {
    const { run } = screened("no-such-router");
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('There is no router "no-such-router"');
  }, 60_000);
});
