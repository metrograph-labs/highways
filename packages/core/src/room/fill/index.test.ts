import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { boardSpan, roomDemand, roomLinks, type Gap } from "../index.ts";
import { fillRoom, waterFill } from "./index.ts";

const sum = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0);
const growth = (gaps: readonly Gap[], axis: "x" | "y"): number => sum(gaps.filter((g) => g.axis === axis).map((g) => g.need - g.width));
const board = packedGridBoard();
const links = roomLinks(board);

/** This function gives the weighted sum of the squared shortfalls. */
const cost = (d: readonly number[], w: readonly number[], x: readonly number[]): number => sum(d.map((v, i) => w[i]! * (v - x[i]!) ** 2));

describe("waterFill (WILD-017)", () => {
  it("gives each demand its amount when the budget is large enough", () => {
    expect(waterFill([4, 2, 0], [1, 1, 1], 6)).toEqual([4, 2, 0]);
    expect(waterFill([], [], 5)).toEqual([]);
  });

  it("gives the known amounts of a small example", () => {
    // The shortfall is 3 for each demand above 3, and the smallest demand gets nothing.
    expect(waterFill([10, 5, 2], [1, 1, 1], 9)).toEqual([7, 2, 0]);
    expect(waterFill([10, 10], [3, 1], 12)).toEqual([8, 4]);
    expect(waterFill([10, 5], [1, 1], 0)).toEqual([0, 0]);
  });

  it("has no better way: a small move of room between two demands never lowers the cost", () => {
    const d = [12, 7, 7, 3, 1, 0, 25];
    const w = [1, 4, 2, 8, 1, 3, 1];
    for (const budget of [1, 5, 17, 33, 50]) {
      const x = waterFill(d, w, budget);
      expect(sum(x)).toBeCloseTo(budget, 9);
      x.forEach((v, i) => expect(v >= 0 && v <= d[i]!).toBe(true));
      for (let a = 0; a < d.length; a++)
        for (let b = 0; b < d.length; b++) {
          const step = Math.min(1e-3, x[a]!, d[b]! - x[b]!);
          if (a === b || step <= 0) continue;
          const y = [...x];
          y[a]! -= step;
          y[b]! += step;
          expect(cost(d, w, y)).toBeGreaterThanOrEqual(cost(d, w, x) - 1e-9);
        }
    }
  });
});

describe("the room strategy fill (WILD-017)", () => {
  it("keeps the growth of each axis in its limit, and has less weighted shortfall than the shares of routes", () => {
    const full = roomDemand(board.nodes, links);
    for (const maxGrowth of [0.12, 0.25]) {
      const fill = fillRoom(board.nodes, links, { maxGrowth });
      const cap = roomDemand(board.nodes, links, { maxGrowth });
      for (const axis of ["x", "y"] as const) expect(growth(fill, axis)).toBeLessThanOrEqual(maxGrowth * boardSpan(board.nodes, axis) + 1e-9);
      const short = (gaps: readonly Gap[]): number => sum(full.map((g, i) => Math.max(1, g.lanes) * (g.need - gaps[i]!.need) ** 2));
      expect(short(fill)).toBeLessThan(short(cap));
    }
  });

  it("gives the demand of routes when the limit is not reached", () => {
    expect(fillRoom(board.nodes, links, { maxGrowth: 100 })).toEqual(roomDemand(board.nodes, links));
  });

  it("has three weights with valid options", () => {
    const results = (["lanes", "need", "one"] as const).map((weight) => JSON.stringify(catalogOperators.fill.run({ items: board.nodes, links }, { weight, maxGrowth: 0.12 })));
    expect(new Set(results).size).toBe(3);
    expect(checkOptions(catalogOperators.fill, { weight: "need", maxGrowth: 0.1, gutter: 4 })).toEqual([]);
  });
});
