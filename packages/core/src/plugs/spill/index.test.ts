import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { CASES } from "../../cases.ts";
import type { Edge, Graph, Node } from "../../model.ts";
import type { PlugPair } from "../../strategies/model.ts";
import { asRouter } from "../../strategies/model.ts";
import { routerStrategies } from "../../strategies/builtins.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { facingEnds } from "../facing/index.ts";
import { sideOfNormal } from "../free-ends.ts";
import { sideCapacity, SPILL_DEFAULTS, spillEnds } from "./index.ts";

/** A small card at the origin, and `count` far boxes in a column to its east, 400 units away. */
function fan(count: number, h = 30): Graph {
  const nodes: Node[] = [{ id: "card", box: { x: 0, y: 0, w: 60, h } }];
  const edges: Edge[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ id: `far${i}`, box: { x: 400, y: (i - (count - 1) / 2) * 40, w: 20, h: 20 } });
    edges.push({ id: `e${i}`, source: { node: "card" }, target: { node: `far${i}` } });
  }
  return { nodes, edges };
}

/** This function counts the source plugs of each side. */
function counts(pairs: readonly PlugPair[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of pairs) out[sideOfNormal(p.source.normal)] = (out[sideOfNormal(p.source.normal)] ?? 0) + 1;
  return out;
}

describe("the plug strategy spill (WILD-004)", () => {
  it("gives a side the capacity of its length", () => {
    expect(sideCapacity(30, 6)).toBe(4);
    expect(sideCapacity(3, 6)).toBe(1);
  });

  it("moves the ends over the capacity to the next sides, and the outer ends go first", () => {
    const graph = fan(12);
    expect(counts(facingEnds({ graph }))).toEqual({ east: 12 });
    const pairs = spillEnds({ graph });
    // The east side holds 4 plugs. The top and the bottom hold 9 plugs each.
    expect(counts(pairs)).toEqual({ east: 4, north: 4, south: 4 });
    const side = (s: string): string[] => pairs.filter((p) => sideOfNormal(p.source.normal) === s).map((p) => p.edge);
    expect(side("north")).toEqual(["e0", "e1", "e2", "e3"]);
    expect(side("east")).toEqual(["e4", "e5", "e6", "e7"]);
    expect(side("south")).toEqual(["e8", "e9", "e10", "e11"]);
  });

  it("keeps the plugs of a changed side apart, in the order of their angles", () => {
    const pairs = spillEnds({ graph: fan(12) });
    const east = pairs.filter((p) => p.source.normal.x === 1).map((p) => p.source.point.y);
    for (let i = 1; i < east.length; i++) expect(east[i]! - east[i - 1]!).toBeGreaterThanOrEqual(6 - 1e-9);
    // On the top side, the end with the steepest angle is nearest to the middle, so the lines do not cross.
    const north = pairs.filter((p) => p.source.normal.y === -1).map((p) => p.source.point.x);
    expect(north).toEqual([...north].sort((a, b) => a - b));
  });

  it("keeps the plugs of facing on a board where each side has room", () => {
    const graph = fan(4);
    expect(spillEnds({ graph })).toEqual(facingEnds({ graph }));
  });

  it("does not move an end with a side of its port, and a fixed plug takes its place first", () => {
    const base = fan(12);
    const node = { ...base.nodes[0]!, ports: [{ id: "p", side: "east" as const }] };
    const graph: Graph = { nodes: [node, ...base.nodes.slice(1)], edges: base.edges.map((e) => ({ ...e, source: { node: "card", port: "p" } })) };
    expect(counts(spillEnds({ graph }))).toEqual({ east: 12 });
  });

  it("never makes a side fuller than the side that an end leaves", () => {
    for (const count of [20, 60, 200])
      for (const to of ["near", "both"] as const) {
        const n = counts(spillEnds({ graph: fan(count) }, { to }));
        expect(Object.values(n).reduce((a, b) => a + b, 0)).toBe(count);
        expect(Math.max(...Object.values(n))).toBeLessThan(count);
      }
  });

  it("gives the same plugs for the same input on each case board, one pair for each edge", () => {
    for (const c of CASES) {
      const graph = c.make();
      const pairs = spillEnds({ graph }, { slot: 16 });
      expect(pairs, c.name).toEqual(spillEnds({ graph }, { slot: 16 }));
      expect(pairs.map((p) => p.edge), c.name).toEqual(facingEnds({ graph }).map((p) => p.edge));
    }
  });

  it("runs from the registry, and the routes keep the hard rules", () => {
    expect(checkOptions(catalogOperators.spill, { slot: 8, to: "near", passes: 1 })).toEqual([]);
    expect(catalogOperators.spill.defaults).toEqual(SPILL_DEFAULTS);
    const graph = fan(12);
    expect(checkProperties(graph, asRouter(routerStrategies.corners, { plug: catalogOperators.spill }).route(graph))).toEqual([]);
  });
});
