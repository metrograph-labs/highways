import { describe, expect, it } from "vitest";
import { nestedGridBoard } from "../../cases.ts";
import type { Graph } from "../../model.ts";
import { sectionsRouter } from "../../routers/sections.ts";
import { buildSections } from "../../sections.ts";
import { testLevelStrategy } from "../catalog.test-util.ts";
import { ladderLevels, pickRungs, type Rung } from "./index.ts";

testLevelStrategy("ladder");

describe("pickRungs (WILD-011)", () => {
  const rungs = (counts: readonly number[], links = 0): Rung[] => counts.map((items) => ({ items, links }));

  it("takes the counts of the target ratio when they are there", () => {
    const all = rungs(Array.from({ length: 256 }, (_, i) => i + 1));
    expect(pickRungs(all, { ratio: 4, over: 0 }).map((i) => all[i]!.items)).toEqual([1, 4, 16, 64, 256]);
  });

  it("goes over the budget fewer times when the cost is larger", () => {
    const all = rungs(Array.from({ length: 1024 }, (_, i) => i + 1));
    const over = (cost: number): number => pickRungs(all, { ratio: 2, budget: 64, over: cost }).filter((i) => all[i]!.items > 64).length;
    expect(over(0)).toBe(4);
    // The last level has no cost, and it is always there.
    expect(over(100)).toBe(1);
  });

  it("keeps the first and the last candidate, also with 1 or 2 candidates", () => {
    expect(pickRungs([])).toEqual([]);
    expect(pickRungs(rungs([5]))).toEqual([0]);
    expect(pickRungs(rungs([1, 500]))).toEqual([0, 1]);
  });

  it("gives a more even ladder than the depths of the tree", () => {
    const graph = nestedGridBoard();
    const input = { graph, root: buildSections(graph.nodes), routes: [] };
    const spread = (counts: readonly number[]): number => {
      const steps = counts.slice(1).map((c, i) => Math.log(c / counts[i]!) - Math.log(4));
      return steps.reduce((s, x) => s + x * x, 0) / steps.length;
    };
    const ladder = ladderLevels(input, { over: 0 }).map((l) => l.items.length);
    const depths = catalogDepths(graph);
    expect(spread(ladder)).toBeLessThanOrEqual(spread(depths));
  });
});

/** This function gives the item counts of the levels of `depths`. */
function catalogDepths(graph: Graph): number[] {
  return (sectionsRouter({ name: "depths" }).route(graph).levels ?? []).map((l) => l.items.length);
}
