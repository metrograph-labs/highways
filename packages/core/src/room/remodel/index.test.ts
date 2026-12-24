import { describe, expect, it } from "vitest";
import { boxesOverlap } from "../../bench/links.ts";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { boardSpan, openGaps, roomLinks } from "../index.ts";
import { remodelRoom, remodelStep } from "./index.ts";

const sum = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0);
const board = packedGridBoard();
const links = roomLinks(board);

describe("the room strategy remodel (NAT-042)", () => {
  it("keeps the budget and moves the room to the gap with the higher load", () => {
    const next = remodelStep([10, 10], [2, 2], [6, 2], 0.3, 16);
    expect(sum(next)).toBeCloseTo(20, 9);
    expect(next[0]!).toBeGreaterThan(10);
    expect(next[1]!).toBeLessThan(10);
    expect(remodelStep([10, 10], [2, 2], [0, 0], 0.3, 16)).toEqual([10, 10]);
  });

  it("goes to one load for all the gaps", () => {
    let width = [10, 10, 10];
    for (let i = 0; i < 60; i++) width = remodelStep(width, [0, 0, 0], [1, 2, 3], 0.3, 30);
    width.forEach((w, i) => expect(w).toBeCloseTo([5, 10, 15][i]!, 6));
  });

  it("gives the board the area of its budget, and no two boxes overlap", () => {
    for (const area of [1.1, 1.25, 1.5]) {
      const gaps = remodelRoom(board.nodes, links, { area });
      const open = openGaps(board.nodes, gaps);
      const size = (items: typeof board.nodes): number => boardSpan(items, "x") * boardSpan(items, "y");
      expect(size(open) / size(board.nodes)).toBeCloseTo(area, 6);
      for (const g of gaps) expect(g.need).toBeGreaterThanOrEqual(g.width - 1e-9);
      for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) expect(boxesOverlap(open[i]!.box, open[j]!.box)).toBe(false);
    }
  });

  it("keeps the size of a board with no link", () => {
    for (const g of remodelRoom(board.nodes, [])) expect(g.need).toBe(g.width);
    expect(remodelRoom([], [])).toEqual([]);
    expect(checkOptions(catalogOperators.remodel, { area: 1.3, rate: 0.2, passes: 2 })).toEqual([]);
  });
});
