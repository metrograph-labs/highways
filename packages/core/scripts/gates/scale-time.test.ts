import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aaId } from "./paired.ts";
import { falseBlocks, inTurn, scaleTime, scaleTimeAA, scaleTimeText, type CleanRun } from "./scale-time.ts";
import { roundsReport } from "./time-gate.ts";

const env = { cpu: "test", cores: 1, os: "test", arch: "test", node: "test" };
const routers = ["corners", "shared"];

/** This function gives a report of the screen: `rounds` rounds of three arms, with a drift of the runner and a factor on the head. */
function report(rounds: number, factor: (router: string) => number) {
  const arm = (id: string, times: (router: string) => number) => ({
    id,
    rounds: Array.from({ length: rounds }, (_, k) => routers.map((router) => ({ router, ms: 10 * times(router) * (1 + 0.005 * ((k * 7 + id.length) % 5)) }))),
  });
  return roundsReport([arm("base", () => 1), arm("head", factor), arm(aaId("base"), () => 1)], (r) => r.router, (r) => r.ms, env, "test");
}
const reads = (v: ReturnType<typeof scaleTime>) => v.cases.map((c) => `${c.case} ${c.read}`);

describe("the time claim of Scale", () => {
  it("gives no read on the 5 rounds of the job", () => {
    const v = scaleTime(report(5, () => 2), "head");
    expect(v.outcome).toBe("no read");
    expect(v.cases.map((c) => c.jobs[0]!.rounds)).toEqual([4, 4]);
  });

  it("reads each router at 17 rounds, which give 12 pairs", () => {
    expect(scaleTime(report(16, () => 1), "head").outcome).toBe("no read");
    expect(reads(scaleTime(report(17, () => 1), "head"))).toEqual(["corners not slower", "shared not slower"]);
    expect(reads(scaleTime(report(17, (r) => (r === "shared" ? 1.3 : 1)), "head"))).toEqual(["corners not slower", "shared slower"]);
  });

  it("puts the two orders in turn, with the same count of each", () => {
    const list = ["a", "a", "b", "a", "a", "b", "a"].map((first, round) => ({ case: "x", round, first: first as "a" | "b", a: 1, b: 1 }));
    expect(inTurn(list).map((r) => `${r.first}${r.round}`)).toEqual(["a0", "b2", "a1", "b5"]);
  });

  it("reads the A/A arm against itself, and a slow head does not change it", () => {
    const aa = scaleTimeAA(report(36, () => 3));
    expect(aa.cases.map((c) => c.read)).toEqual(["not slower", "not slower"]);
    expect(aa.cases.map((c) => c.jobs[0]!.rounds)).toEqual([12, 12]);
  });

  it("tells in the table that a no read is not a pass", () => {
    const text = scaleTimeText(report(5, () => 1), "head").join("\n");
    expect(text).toContain("0 not slower, 0 slower, 2 no read");
    expect(text).toContain("needs 12 pairs, and this run gives 4");
  });
});

describe("the false blocks on the clean runs of CI", () => {
  const noise = JSON.parse(readFileSync(new URL("../data/gate-noise/scale-screen-2026-12-22.json", import.meta.url), "utf8")) as { rows: CleanRun[]; time: unknown };

  it("gives the counts that the data file states", () => {
    expect(falseBlocks(noise.rows)).toEqual(noise.time);
  });

  it("finds a slower half", () => {
    const slow = noise.rows.map((r) => ({ ...r, aa: { p10: 0.9, p90: 1.3 }, ratio: { x: 1 } }));
    expect(falseBlocks(slow, 5).verdict).toMatchObject({ reads: 5, slower: 0, notSlower: 5 });
    expect(falseBlocks(slow, 5).band.slower).toBe(0);
  });
});
