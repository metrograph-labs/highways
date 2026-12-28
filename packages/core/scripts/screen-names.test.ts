import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { OPT_IN_STRATEGIES } from "../src/strategies/opt-in.ts";

const SCRIPT = fileURLToPath(new URL("screen.ts", import.meta.url));

/** This function starts one child of the paired time: one arm on one small board, as the paired screen of CI does. */
const child = (strategy: string, arm: string) =>
  spawnSync(process.execPath, [SCRIPT, "--step", "router", "--set", "screen-v2", "--strategy", strategy, "--paired-child", arm, "--input", "screen-v2/tiny-uniform/s0", "--warmup", "0"], { encoding: "utf8" });

// The workflow `Screen` gives the names of `strategy` to the screen and to the promotion test. So a name with a key must work without a module.
describe("the names of `--strategy` of the screen", () => {
  it("finds an opt-in router by its name, so the paired time of CI can judge it", () => {
    expect(OPT_IN_STRATEGIES.map((s) => s.name)).toContain("seams");
    const run = child("seams", "seams");
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect((JSON.parse(run.stdout) as { ms: number }).ms).toBeGreaterThan(0);
  }, 60_000);

  it("refuses a name with no strategy", () => {
    const run = child("no-such-router", "no-such-router");
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('There is no router "no-such-router"');
  }, 60_000);
});
