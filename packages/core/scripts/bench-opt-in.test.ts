import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const BENCH = fileURLToPath(new URL("./bench.ts", import.meta.url));
const bench = (...args: string[]): { status: number | null; out: string } => {
  const run = spawnSync(process.execPath, [BENCH, ...args], { encoding: "utf8" });
  return { status: run.status, out: run.stdout + run.stderr };
};

describe("the option --opt-in of the benchmark", () => {
  it("gives a row to a router with no screen in CI, by its name", () => {
    const { status, out } = bench("--opt-in", "best-response", "--routers", "best-response", "--max", "30", "--repeat", "1", "--rows-only", "--suite-steps", "router");
    expect(status, out).toBe(0);
    expect(out).toMatch(/^\| best-response \| tiny-uniform \| 10 \|/m);
  }, 60_000);

  it("refuses a name that no router has, and it does not race best-response with the word all", () => {
    expect(bench("--opt-in", "no-router").out).toContain('There is no opt-in router "no-router"');
    expect(bench("--opt-in", "all", "--routers", "best-response").out).toContain('There is no router "best-response"');
  }, 60_000);
});
