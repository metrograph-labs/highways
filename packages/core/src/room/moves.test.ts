import { describe, expect, it } from "vitest";
import type { Box } from "../geom.ts";
import { boardGaps, openGaps, type Boxed, type Gap } from "./index.ts";
import { each, overlaps, randomBoard } from "./moves.test-util.ts";
import { facingPairs, fitBudget, growthOf, pushApart } from "./moves.ts";

describe("Gap.moves in openGaps", () => {
  const items: Boxed[] = [
    { id: "a", box: { x: 0, y: 0, w: 10, h: 10 } },
    { id: "b", box: { x: 20, y: 0, w: 10, h: 10 } },
    { id: "c", box: { x: 20, y: 30, w: 10, h: 10 } },
  ];
  const gap = boardGaps(items, 0.5).find((g) => g.axis === "x")!;
  const xs = (gaps: readonly Gap[]): number[] => openGaps(items, gaps).map((i) => i.box.x);

  it("moves each box after the gap by the growth, or only the boxes of the record", () => {
    expect(xs([{ ...gap, need: gap.width + 5 }])).toEqual([0, 25, 25]);
    expect(xs([{ ...gap, need: gap.width + 5, moves: { c: 3, a: -2 } }])).toEqual([-2, 20, 23]);
    expect(xs([{ ...gap, need: gap.width + 5, moves: {} }])).toEqual([0, 20, 20]);
  });

  it("reads no name of the prototype as a move", () => {
    const odd = items.map((i, k) => (k === 1 ? { ...i, id: "constructor" } : i));
    expect(openGaps(odd, [{ ...gap, moves: {} }]).map((i) => i.box.x)).toEqual([0, 20, 20]);
  });
});

describe("facingPairs and pushApart", () => {
  it("gives the pairs that see each other, and no pair behind a nearer box", () => {
    const row = [0, 20, 40].map((x): Box => ({ x, y: 0, w: 10, h: 10 }));
    expect(facingPairs(row, "x", 0.5)).toEqual([
      { a: 0, b: 1, from: 0, to: 10 },
      { a: 1, b: 2, from: 0, to: 10 },
    ]);
    // The last box is higher than the box before it, so it also sees the first box.
    expect(facingPairs([row[0]!, { ...row[1]!, h: 5 }, row[2]!], "x", 0.5).map((p) => [p.a, p.b])).toEqual([[0, 1], [1, 2], [0, 2]]);
    expect(facingPairs(row, "y", 0.5)).toEqual([]);
  });

  it("keeps all boxes apart when each pair keeps its rule", () => {
    each("push apart", 200, (int, at) => {
      const items = randomBoard(int);
      const boxes = items.map((i) => i.box);
      const pairs = facingPairs(boxes, "x", 0.5);
      const moves = pushApart(boxes.map(() => int(-60, 60)), pairs.map(({ a, b }) => ({ a, b, least: boxes[a]!.x + boxes[a]!.w - boxes[b]!.x })));
      expect(overlaps(items.map((i, k) => ({ ...i, box: { ...i.box, x: i.box.x + moves[k]! } }))), `board ${at}`).toBe(0);
    });
  });
});

describe("fitBudget", () => {
  const boxes: Box[] = [0, 10].map((x) => ({ x, y: 0, w: 10, h: 10 }));
  const pairs = [{ a: 0, b: 1, have: 0, lanes: 10, need: 48, from: 0, to: 10 }];
  const solve = (budget: number): number => growthOf(boxes, "x", fitBudget({ axis: "x", boxes, pairs, budget, snap: 0.5 }, 8, (p) => [0, p[0]!.need - p[0]!.have]));

  it("gives the full need in the budget, a part of the lane room at the limit, and never less than the gutter", () => {
    expect(solve(100)).toBe(48);
    expect(solve(30)).toBeLessThanOrEqual(30);
    expect(solve(30)).toBeGreaterThan(29);
    expect(solve(2)).toBe(8);
  });
});
