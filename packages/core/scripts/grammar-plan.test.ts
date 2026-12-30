import { readFileSync } from "node:fs";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { routeDrawSpace } from "../src/route-space.ts";
import { GRAMMAR_TIMES_SCHEMA, partsForBudget, planParts, pointCosts, pointKind, type GrammarTimes, type PointCost } from "./grammar-plan-rows.ts";
import { grammarPoints, pointsFile, readShard, splitOf, withParts, type GrammarPart, type GrammarPoint } from "./grammar-points-rows.ts";
import { POINT_LIMIT_S } from "./grammar-limit.ts";
import { GRAMMAR_COST_SCHEMA } from "./grammar-screen.ts";
import { CPU_MS, GRAMMAR_TIMES_PATH, grammarTimes, toSlowest, type FinishedShard } from "./grammar-times.ts";

const INPUTS = ["in/a", "in/b", "in/c"];
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
/** The time of each part, from the costs of its items and not from its own field. */
const timesOf = (parts: readonly GrammarPart[], costs: readonly PointCost[]): number[] =>
  parts.map((p) => sum(p.points.map((i) => sum(costs[i]!.seconds))) + sum(p.split.map((s) => sum(s.inputs.map((i) => costs[s.point]!.seconds[INPUTS.indexOf(i)]!)))));
/** This function gives random costs of 1 to 30 points, a count of parts and a budget, with a seed. */
const drawn = (seed: number): { list: PointCost[]; count: number; budget: number } => {
  const random = mulberry32(seed);
  const list = Array.from({ length: 1 + Math.floor(random() * 30) }, (_, index): PointCost => ({ index, seconds: INPUTS.map(() => 1 + Math.floor(random() * 500)), measured: true }));
  return { list, count: 1 + Math.floor(random() * 9), budget: 100 + Math.floor(random() * 2900) };
};
const SEEDS = Array.from({ length: 80 }, (_, i) => i + 1);

describe("planParts", () => {
  it("gives each point and input to one part", () => {
    for (const seed of SEEDS) {
      const { list, count } = drawn(seed);
      const parts = planParts(list, INPUTS, count);
      const cells = parts.flatMap((p) => [...p.points.flatMap((i) => INPUTS.map((x) => `${i} ${x}`)), ...p.split.flatMap((s) => s.inputs.map((x) => `${s.point} ${x}`))]);
      expect(cells.sort()).toEqual(list.flatMap((c) => INPUTS.map((x) => `${c.index} ${x}`)).sort());
    }
  });

  it("gives no part more than the mean and one item, and an item is no longer than the mean or one input", () => {
    for (const seed of SEEDS) {
      const { list, count } = drawn(seed);
      const share = sum(list.flatMap((c) => c.seconds)) / count;
      const item = Math.max(share, ...list.flatMap((c) => c.seconds));
      expect(Math.max(...timesOf(planParts(list, INPUTS, count), list))).toBeLessThanOrEqual(share + item + 1e-6);
    }
  });

  it("refuses a count that is not a whole number of 1 or more", () => {
    expect(() => planParts([], INPUTS, 0)).toThrow("count of parts 0");
  });
});

describe("partsForBudget", () => {
  it("keeps each part within the budget, or within the longest route on one input", () => {
    for (const seed of SEEDS) {
      const { list, budget } = drawn(seed);
      const longest = Math.max(...timesOf(partsForBudget(list, INPUTS, budget), list));
      expect(longest).toBeLessThanOrEqual(Math.max(budget, ...list.flatMap((c) => c.seconds)) + 1);
    }
  });

  it("refuses a budget of 0", () => {
    expect(() => partsForBudget([], INPUTS, 0)).toThrow("budget of 0");
  });
});

describe("the plan of the first grammar screen", () => {
  const times = JSON.parse(readFileSync(GRAMMAR_TIMES_PATH, "utf8")) as GrammarTimes;
  const file = pointsFile(routeDrawSpace, { n: 1000, seed: 1, shards: 7 });
  const all = pointCosts(file.points, times);
  const seconds = all.map((c) => sum(c.seconds));

  // The run 51529456763 stopped in the parts 0, 2 and 4 at 40 minutes. The parts 1 and 5 took 20 and 12 minutes.
  // The estimate of a part with points that no run measured can be too low, so the test asks for 90% of the limit, and the budget is half of the limit.
  it("tells the parts by index that stopped at the limit", () => {
    const byIndex = Array.from({ length: 7 }, (_, k) => sum(seconds.filter((_, i) => i % 7 === k)));
    for (const k of [0, 2, 4]) expect(byIndex[k]!, `part ${k}`).toBeGreaterThan(0.9 * 40 * 60);
    for (const k of [1, 5]) expect(byIndex[k]!, `part ${k}`).toBeLessThan(25 * 60);
  });

  it("keeps each part below 20 minutes on the slowest processor, in 16 parts or fewer", () => {
    const parts = partsForBudget(all, times.inputs, 1200);
    expect(Math.max(...parts.map((p) => p.seconds))).toBeLessThanOrEqual(1200);
    expect(parts.length).toBeLessThanOrEqual(16);
    const planned = withParts(file, parts);
    const whole = parts.flatMap((_, k) => readShard(planned, routeDrawSpace, k).filter((p) => !splitOf(planned, k).has(p.index)));
    const cut = new Set(parts.flatMap((p) => p.split.map((s) => s.point)));
    expect(whole.length + cut.size).toBe(1000);
  });
});

describe("the plan with a time limit for each point", () => {
  const times = JSON.parse(readFileSync(GRAMMAR_TIMES_PATH, "utf8")) as GrammarTimes;
  const file = pointsFile(routeDrawSpace, { n: 1000, seed: 1, shards: 1 });
  const costs = pointCosts(file.points, times, POINT_LIMIT_S).map((c) => ({ ...c, all: sum(c.seconds) }));
  const parts = partsForBudget(costs, times.inputs, 1200);

  it("stops few of the measured points of the first screen", () => {
    const measured = pointCosts(file.points, times).filter((c) => c.measured);
    expect(measured.filter((c) => sum(c.seconds) > POINT_LIMIT_S)).toHaveLength(1);
  });

  it("gives each part some of the expensive points, and cuts no point", () => {
    // As many points as two for each part, the most expensive first.
    const top = new Set(costs.toSorted((a, b) => b.all - a.all).slice(0, 2 * parts.length).map((c) => c.index));
    for (const p of parts) expect(p.points.filter((i) => top.has(i)).length).toBeGreaterThanOrEqual(1);
    expect(parts.flatMap((p) => p.split)).toEqual([]);
  });

  it("leaves time in each part for 5 points that cost much more than their estimate", () => {
    expect(Math.max(...parts.map((p) => p.seconds)) + 5 * POINT_LIMIT_S).toBeLessThanOrEqual(38 * 60);
  });
});

describe("pointCosts", () => {
  const points = grammarPoints(routeDrawSpace, 3, 1);
  const kind = pointKind(points[0]!.config);
  const time = (id: string, ms: number, over: object = {}) => ({ id, ...kind, ms: [ms, ms], ...over });
  const file = (rows: GrammarTimes["points"]): GrammarTimes => ({ schema: GRAMMAR_TIMES_SCHEMA, run: "1", set: "s", inputs: ["a", "b"], law: { perRecord: 1, perRouteSecond: 2 }, points: rows });

  it("gives a measured point its own time, with the law", () => {
    expect(pointCosts(points.slice(0, 1), file([time(points[0]!.id, 500)]))).toEqual([{ index: 0, seconds: [2, 2], measured: true }]);
  });

  it("gives another point the largest time of the similar points, times its steps", () => {
    const rows = [time("x", 500, { work: kind.work / 2 }), time("y", 100), time("z", 9000, { option: "another" })];
    expect(pointCosts(points.slice(0, 1), file(rows))).toEqual([{ index: 0, seconds: [3, 3], measured: false }]);
  });

  it("gives no point more than the limit, and a stopped point the time of its stop", () => {
    const [own, other] = [points[0]!.id, "x"];
    expect(pointCosts(points.slice(0, 1), file([time(own, 9000)]), 10)[0]!.seconds).toEqual([5, 5]);
    expect(pointCosts(points.slice(0, 1), file([time(own, 0, { stopped: 60 })]))[0]!.seconds).toEqual([30, 30]);
    // The stop is the least time of the point, so a similar point with two times the steps gets two times the stop.
    expect(pointCosts(points.slice(0, 1), file([time(other, 0, { stopped: 60, work: kind.work / 2 }), time("y", 100)]))[0]!.seconds).toEqual([60, 60]);
  });

  it("reads the steps and the texts of a config", () => {
    const config = { space: "highways", stages: { routing: { option: "rules", params: { steps: 10, samples: 3, clearance: 7, preset: "torque" } } } };
    expect(pointKind(config as unknown as GrammarPoint["config"])).toEqual({ option: "rules", work: 30, kinds: ["preset=torque"] });
  });

  it("refuses a file with no point", () => {
    expect(() => pointCosts(points, file([]))).toThrow("no point");
  });
});

describe("withParts", () => {
  const file = pointsFile(routeDrawSpace, { n: 2, seed: 1, shards: 1 });
  const part = (points: number[], split: GrammarPart["split"] = []): GrammarPart => ({ seconds: 1, points, split });

  it("refuses a plan that leaves out a point or gives it two times", () => {
    expect(() => withParts(file, [part([0])])).toThrow("no part for the point 1");
    expect(() => withParts(file, [part([0, 1]), part([1])])).toThrow("point 1 two times");
    expect(() => withParts(file, [part([0, 1], [{ point: 1, inputs: ["a"] }])])).toThrow("the whole and the parts");
    expect(() => withParts(file, [part([0], [{ point: 1, inputs: ["a"] }]), part([], [{ point: 1, inputs: ["a"] }])])).toThrow("input a of the point 1 two times");
  });
});

describe("grammarTimes", () => {
  const points = grammarPoints(routeDrawSpace, 3, 1);
  const configs = new Map(points.map((p) => [p.id, p.config]));
  const [slow, fast] = ["AMD EPYC 7763 64-Core Processor", "Intel(R) Xeon(R) 6975P-C"];
  const shard = (k: number, cpu: string, ms: number, seconds: number): FinishedShard => ({
    cost: { schema: GRAMMAR_COST_SCHEMA, set: "s", shard: k, points: 1, inputs: 2, records: 2, skipped: 0, seconds, cpu, node: "v26" },
    records: ["b", "a"].map((input) => ({ strategy: points[k]!.id, input, ms })),
  });

  it("finds the law, and moves each time to the slowest processor", () => {
    const factor = toSlowest(fast!);
    expect(factor).toBeCloseTo(CPU_MS[slow!]! / CPU_MS[fast!]!);
    // The law is 1 s for each record and 3 s for each second of a route.
    const times = grammarTimes([shard(0, slow!, 1000, 8), shard(1, fast!, 5000 / factor, 32 / factor), shard(2, slow!, 2000, 14)], configs, "7");
    expect(times.law).toEqual({ perRecord: 1, perRouteSecond: 3 });
    expect(times.inputs).toEqual(["a", "b"]);
    expect(times.points.map((p) => p.ms[0]).sort()).toEqual([1000, 2000, 5000]);
  });

  it("leaves a stopped point out of the law, and keeps the time of its stop", () => {
    const law = [shard(0, slow!, 1000, 8), shard(1, slow!, 5000, 32), shard(2, slow!, 2000, 14)];
    const more = grammarPoints(routeDrawSpace, 4, 1)[3]!;
    const { cost, records } = law[2]!;
    const stopped = ["a", "b"].map((input) => ({ strategy: more.id, input, stopped: "The limit stopped the point." }));
    const withStop: FinishedShard = { cost: { ...cost, points: 2, records: 4, seconds: 194, pointSeconds: 180, costs: { [more.id]: 180, [records[0]!.strategy]: 14 } }, records: [...records, ...stopped] };
    const times = grammarTimes([law[0]!, law[1]!, withStop], new Map([...configs, [more.id, more.config]]), "7");
    expect(times.law).toEqual({ perRecord: 1, perRouteSecond: 3 });
    expect(times.points.find((p) => p.id === more.id)).toMatchObject({ ms: [0, 0], stopped: 180 });
    expect(times.points.filter((p) => p.stopped !== undefined)).toHaveLength(1);
  });

  it("refuses a processor with no speed, and a run with two finished shards", () => {
    expect(() => toSlowest("Z80")).toThrow("Z80");
    expect(() => grammarTimes([shard(0, slow!, 1, 1), shard(1, slow!, 1, 1)], configs, "7")).toThrow("3 finished shards");
  });
});
