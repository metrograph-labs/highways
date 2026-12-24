import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { boardGaps, openGaps, roomDemand, roomLinks } from "../index.ts";
import { sandpileRoom, stableRow } from "./index.ts";

/** This function topples one place at a time, always the last unstable place or always the first one. It is the plain form of the rule. */
function slowRow(grains: readonly number[], limits: readonly number[], last: boolean): number[] {
  const out = [...grains];
  for (;;) {
    const over = out.flatMap((g, i) => (g > limits[i]! ? [i] : []));
    if (over.length === 0) return out;
    const i = last ? over[over.length - 1]! : over[0]!;
    out[i]! -= 2;
    if (i > 0) out[i - 1]!++;
    if (i + 1 < out.length) out[i + 1]!++;
  }
}

describe("stableRow (RULE-033)", () => {
  it("gives the known state of a small pile", () => {
    expect(stableRow([0, 0, 3, 0, 0], [1, 1, 1, 1, 1])).toEqual([0, 1, 1, 1, 0]);
    expect(stableRow([1, 1], [1, 1])).toEqual([1, 1]);
    expect(stableRow([], [])).toEqual([]);
  });

  it("gives the state of each order of the topples, and no place is over its limit", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const count = 1 + (seed % 9);
      const grains = Array.from({ length: count }, (_, i) => (seed * (i + 3) * 7) % 23);
      const limits = Array.from({ length: count }, (_, i) => 1 + ((seed + i * 5) % 4));
      const stable = stableRow(grains, limits);
      expect(stable).toEqual(slowRow(grains, limits, true));
      expect(stable).toEqual(slowRow(grains, limits, false));
      stable.forEach((g, i) => expect(g >= 0 && g <= limits[i]!).toBe(true));
    }
  });
});

describe("the room strategy sandpile (RULE-033)", () => {
  const board = packedGridBoard();
  const links = roomLinks(board);

  it("keeps each gap at its capacity, and a large capacity gives the peak of no gap away", () => {
    for (const capacity of [1, 2, 4]) for (const g of sandpileRoom(board.nodes, links, { capacity })) expect(g.lanes).toBeLessThanOrEqual(capacity + Math.max(0, Math.floor((g.width - 8) / 4)));
    // Without topples, a place counts each lane that goes along it. So no gap has fewer lanes than the demand of `routes`.
    const free = sandpileRoom(board.nodes, links, { capacity: 1000 });
    roomDemand(board.nodes, links).forEach((g, i) => expect(free[i]!.lanes).toBeGreaterThanOrEqual(g.lanes));
  });

  it("gives each gap its lanes when the open board has one gap more", () => {
    // With the snap 2, the left edges 60 and 62 make one gap, and the edges 64 and 66 make one. The gap at 64 moves the edge 62, because it is in the snap.
    // So the open board has the edges 66, 70, 72 and 74, and those make three gaps.
    const items = [58, 20, 20, 20, 20].map((w, k) => ({ id: "abcde"[k]!, box: { x: [0, 60, 62, 64, 66][k]!, y: 30 * k, w, h: 20 } }));
    const pairs = ["b", "c", "d", "e"].map((target) => ({ source: "a", target }));
    const gaps = boardGaps(items, 2);
    const open = openGaps(items, gaps.map((g) => ({ ...g, need: Math.max(g.width, 8) })), 2);
    expect(boardGaps(open, 2)).toHaveLength(gaps.length + 1);
    const out = sandpileRoom(items, pairs, { snap: 2 });
    expect(out.map((g) => [g.axis, g.at, g.width])).toEqual(gaps.map((g) => [g.axis, g.at, g.width]));
    // The links of the box a go down in the first gap.
    expect(out[0]!.lanes).toBeGreaterThan(0);
  });

  it("runs from the registry", () => {
    expect(catalogOperators.sandpile.run({ items: board.nodes, links })).toEqual(sandpileRoom(board.nodes, links));
    expect(checkOptions(catalogOperators.sandpile, { capacity: 3, gutter: 4 })).toEqual([]);
  });
});
