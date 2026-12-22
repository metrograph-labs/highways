import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import type { Router } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { boardSpan, roomLinks, type Boxed, type Gap } from "../index.ts";
import { desireRoom } from "./index.ts";

const row: Boxed[] = Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, box: { x: i * 100, y: 0, w: 100, h: 40 } }));

/** A router that gives each edge a way with a detour of `times`: down, along and up again. */
const detour = (times: number): Router => ({
  name: "detour",
  route: (graph) => ({
    routes: graph.edges.map((e, i) => {
      const long = 100 * (i + 1);
      const deep = (long * (times - 1)) / 2;
      return { edge: e.id, points: [{ x: 0, y: 0 }, { x: 0, y: deep }, { x: long, y: deep }, { x: long, y: 0 }] };
    }),
  }),
});
const grown = (gaps: readonly Gap[]): number[] => gaps.map((g) => g.need - g.width);

describe("the room strategy desire (NAT-006)", () => {
  it("opens the gaps that the straight line of a long detour crosses, and no other gap", () => {
    const gaps = desireRoom(row, [{ source: "c0", target: "c2" }], { router: detour(2) });
    expect(gaps.map((g) => g.lanes)).toEqual([1, 1, 0]);
    expect(grown(gaps).map((v) => v > 0)).toEqual([true, true, false]);
  });

  it("does not read a link with a detour below the threshold", () => {
    const links = [{ source: "c0", target: "c3" }];
    expect(grown(desireRoom(row, links, { router: detour(1.3) }))).toEqual([0, 0, 0]);
    expect(Math.max(...grown(desireRoom(row, links, { router: detour(1.3), threshold: 1.2 })))).toBeGreaterThan(0);
  });

  it("shares a small budget by the weight of the lines", () => {
    // The first link crosses gap 0 only, and the second one crosses each gap. The two detours are 2, so gap 0 has two times the weight of the others.
    const links = [{ source: "c0", target: "c1" }, { source: "c0", target: "c3" }];
    const g = grown(desireRoom(row, links, { router: detour(2), area: 1.02 }));
    expect(g[0]! / g[1]!).toBeCloseTo(2, 9);
    expect(g[1]).toBe(g[2]);
    expect(g[0]! + g[1]! + g[2]!).toBeCloseTo((Math.sqrt(1.02) - 1) * 400, 9);
  });

  it("keeps the area budget on a board, and runs from the registry", () => {
    const board = packedGridBoard();
    const links = roomLinks(board);
    for (const area of [1, 1.1, 1.5])
      for (const axis of ["x", "y"] as const) {
        const gaps = catalogOperators.desire.run({ items: board.nodes, links }, { area, threshold: 1 }).filter((g) => g.axis === axis);
        expect(grown(gaps).reduce((s, v) => s + v, 0)).toBeLessThanOrEqual((Math.sqrt(area) - 1) * boardSpan(board.nodes, axis) + 1e-9);
      }
    expect(checkOptions(catalogOperators.desire, { weight: "count", area: 1.1, threshold: 1.2 })).toEqual([]);
  });
});
