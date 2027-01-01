// The test of the plan of the same-routes check: each probe finds the fault that it is for, and a clean calculation passes.
import { describe, expect, it } from "vitest";
import { screenInputs, inputGraph } from "../src/bench/screen/index.ts";
import type { HighwayInput } from "../src/highways/model.ts";
import { SEARCH_DEFAULTS, searchRun } from "../src/highways/search/index.ts";
import { countClock, insertDown, mergeUp, moveUlp, planTable, planVerdicts, probe, probeRouter, withSort, withUlp, type PlanRow } from "./xplat-plan.ts";
import { routerNames, routerOf } from "./xplat.ts";

const text = (x: unknown): string => JSON.stringify(x);
/** A relation of 3 classes with a cycle: 0 before 1, 1 before 2 and 2 before 0. */
const cycle = (a: number, b: number): number => [0, -1, 1][(((b - a) % 3) + 3) % 3]!;
const first = inputGraph(screenInputs()[0]!);

describe("the probes of the same-routes plan", () => {
  it("sorts as the engine for a total order, with ties, no compare function and undefined values", () => {
    for (const sort of [mergeUp, insertDown])
      for (const n of [0, 1, 2, 7, 65, 200]) {
        const list = Array.from({ length: n }, (_, i) => ({ key: (i * 7919) % 11, i }));
        const compare = (a: { key: number }, b: { key: number }): number => a.key - b.key;
        expect(sort(list, compare)).toEqual([...list].sort(compare));
        const plain = list.map((x) => (x.key === 3 ? undefined : x.key * 7));
        expect(withSort(sort, () => [...plain].sort())).toEqual([...plain].sort());
        expect(withSort(sort, () => plain.toSorted())).toEqual(plain.toSorted());
      }
  });

  it("puts each function of the language back, also after a throw", () => {
    const before = [Array.prototype.sort, Array.prototype.toSorted, Math.hypot, Date.now, Math.random, performance.now];
    const fail = (): never => {
      throw new Error("stop");
    };
    for (const run of [() => withSort(mergeUp, fail), () => withUlp(fail), () => countClock(fail)]) expect(run).toThrow("stop");
    expect([Array.prototype.sort, Array.prototype.toSorted, Math.hypot, Date.now, Math.random, performance.now]).toEqual(before);
  });

  it("moves a number by one unit in the last place, and keeps 0, integers and Infinity", () => {
    expect(moveUlp(1.5, 1)).toBe(1.5 + Number.EPSILON);
    expect(moveUlp(1.5, -1)).toBe(1.5 - Number.EPSILON);
    expect(moveUlp(-1.5, 1)).toBe(-1.5 - Number.EPSILON);
    expect([0, 4, Infinity].map((x) => moveUlp(x, 1))).toEqual([0, 4, Infinity]);
  });

  it("passes a clean calculation", () => {
    expect(probe("a", "b", () => [3, 1, 2].sort((x, y) => x - y), text, text)).toMatchObject({ repeat: true, sort: true, ulp: true, clock: 0 });
  });

  it("finds a compare function with a cycle, a decision on the last bit, a clock, a random number and a state", () => {
    let calls = 0;
    const row = (run: () => unknown): PlanRow => probe("a", "b", run, text, text);
    expect(row(() => Array.from({ length: 12 }, (_, i) => (i * 5) % 12).sort(cycle)).sort).toBe(false);
    expect(row(() => Math.atan2(0.3, 0.7)).ulp).toBe(false);
    expect(row(() => (Date.now(), performance.now(), Math.random(), 1)).clock).toBe(3);
    expect(row(() => calls++).repeat).toBe(false);
  });

  it("divides a clock that only gives a time from a clock that decides the result", () => {
    const row = (run: () => unknown): PlanRow => probe("a", "b", run, text, text);
    const budget = (limit: number) => (): number => {
      const start = performance.now();
      return performance.now() - start > limit ? 1 : 2;
    };
    // A limit of one minute: the engine clock never reaches it here, and a clock that jumps one hour does.
    expect(row(budget(60_000))).toMatchObject({ clock: 2, jump: false });
    expect(row(budget(Infinity))).toMatchObject({ clock: 2, jump: true });
    expect(row(() => Math.random() < 2)).toMatchObject({ clock: 1, jump: true });
  });

  it("gives the reason of each router that cannot join, and counts the rows", () => {
    const base = { record: "a", hash: "h", repeat: true, sort: true, ulp: true, clock: 0, jump: true, ms: 500 };
    const verdicts = planVerdicts([{ ...base, router: "good" }, { ...base, router: "good", record: "b", ulp: false }, { ...base, router: "bad", sort: false, clock: 2, jump: false }, { ...base, router: "timed", clock: 2 }]);
    expect(verdicts.map((v) => [v.router, v.join, v.rows, v.seconds, v.ulpRows, v.reasons.length])).toEqual([["good", true, 2, 1, 1, 0], ["bad", false, 1, 0.5, 0, 2], ["timed", true, 1, 0.5, 0, 0]]);
    expect(planTable(verdicts).split("\n")).toHaveLength(5);
    expect(planTable(verdicts)).toContain("(1 of 1 rows)");
  });

  it("knows each router of the registry and each opt-in router", () => {
    expect(routerNames()).toHaveLength(24);
    expect(new Set(routerNames()).size).toBe(24);
    expect(routerNames()).toEqual(expect.arrayContaining(["corners", "shared", "sections-tree", "shared-stretch", "portfolio", "seams", "energy", "xpbd"]));
  });

  it("finds no clock and no engine sort in the routers of the check, on one small board", () => {
    for (const name of ["corners", "shared", "sections", "shared-stretch"]) expect(probeRouter("small", name, first, routerOf(name)), name).toMatchObject({ repeat: true, sort: true, clock: 0 });
  });

  it("finds that the search with a work budget reads no clock, and that the budget stops it at the same plan", () => {
    const board = inputGraph(screenInputs()[1]!);
    const run = (work: number) => (): ReturnType<typeof searchRun> => searchRun({ graph: board } as HighwayInput, { ...SEARCH_DEFAULTS, evaluations: 30, work });
    const [full, cut] = [run(0)(), run(3)()];
    expect(cut.evaluations).toBeLessThan(full.evaluations);
    expect(probe("small", "search", run(3), text, text)).toMatchObject({ repeat: true, sort: true, clock: 0 });
  });
});
