import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { CASES } from "../../cases.ts";
import type { Graph } from "../../model.ts";
import { routerStrategies } from "../../strategies/builtins.ts";
import { asRouter } from "../../strategies/model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { facingEnds } from "../facing/index.ts";
import { cornerPlug, diagonalEnds } from "./index.ts";

/** A box at the origin and one far box in the direction (dx, dy). */
const pair = (dx: number, dy: number, port: object = {}): Graph => ({
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 40, h: 20 }, ports: [{ id: "p", ...port }] },
    { id: "b", box: { x: dx, y: dy, w: 40, h: 20 } },
  ],
  edges: [{ id: "e", source: { node: "a", port: "p" }, target: { node: "b" } }],
});

describe("the plug strategy diagonal (WILD-006)", () => {
  it("puts the plug of a diagonal edge at the corner, with a unit normal to the outside", () => {
    for (const [dx, dy] of [[300, 300], [-300, 300], [300, -300], [-300, -300]] as const) {
      const { source, target } = diagonalEnds({ graph: pair(dx, dy) })[0]!;
      expect(source.point).toEqual({ x: dx > 0 ? 40 : 0, y: dy > 0 ? 20 : 0 });
      expect(source.normal.x * dx > 0 && source.normal.y * dy > 0).toBe(true);
      expect(source.normal.x ** 2 + source.normal.y ** 2).toBeCloseTo(1, 12);
      expect(target.normal).toEqual({ x: -source.normal.x, y: -source.normal.y });
    }
    expect(cornerPlug({ x: 0, y: 0, w: 4, h: 4 }, { x: 1, y: -1 }).point).toEqual({ x: 4, y: 0 });
  });

  it("keeps the plugs of facing outside the window, and with the limit 0", () => {
    expect(diagonalEnds({ graph: pair(300, 100) })).toEqual(facingEnds({ graph: pair(300, 100) }));
    expect(diagonalEnds({ graph: pair(300, 100) }, { share: 0.3 })).not.toEqual(facingEnds({ graph: pair(300, 100) }));
    expect(diagonalEnds({ graph: pair(300, 300) }, { limit: 0 })).toEqual(facingEnds({ graph: pair(300, 300) }));
  });

  it("keeps a plug with a side, a range or a fixed place", () => {
    for (const port of [{ side: "east" }, { side: "east", range: [0.2, 0.4] }, { at: { x: 40, y: 5 } }]) {
      const graph = pair(300, 300, port);
      expect(diagonalEnds({ graph })[0]!.source, JSON.stringify(port)).toEqual(facingEnds({ graph })[0]!.source);
    }
  });

  it("gives a corner to the edges nearest to the diagonal, up to the limit", () => {
    const nodes = [{ id: "a", box: { x: 0, y: 0, w: 20, h: 20 } }, ...[150, 300, 240].map((y, i) => ({ id: `b${i}`, box: { x: 300, y, w: 20, h: 20 } }))];
    const graph: Graph = { nodes, edges: [0, 1, 2].map((i) => ({ id: `e${i}`, source: { node: "a" }, target: { node: `b${i}` } })) };
    const corner = (limit: number): boolean[] => diagonalEnds({ graph }, { limit }).map((p) => p.source.point.x === 20 && p.source.point.y === 20);
    expect(corner(1)).toEqual([false, true, false]);
    expect(corner(2)).toEqual([false, true, true]);
    expect(corner(3)).toEqual([true, true, true]);
  });

  it("keeps the hard rules of the routes on each case board", () => {
    expect(checkOptions(catalogOperators.diagonal, { share: 0.3, limit: 4 })).toEqual([]);
    for (const c of CASES) {
      const graph = c.make();
      expect(checkProperties(graph, asRouter(routerStrategies.corners, { plug: catalogOperators.diagonal }).route(graph)), c.name).toEqual([]);
    }
  });
});
