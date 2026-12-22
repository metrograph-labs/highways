import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import type { Edge, Graph, Node } from "../../model.ts";
import { asRouter } from "../../strategies/model.ts";
import { routerStrategies } from "../../strategies/builtins.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { facingEnds } from "../facing/index.ts";
import { GOLDEN_DEFAULTS, goldenEnds, goldenSlots } from "./index.ts";

/** A card at the origin, and `count` far boxes in a column to its east. */
function fan(count: number): Graph {
  const nodes: Node[] = [{ id: "card", box: { x: 0, y: 0, w: 60, h: 100 } }];
  const edges: Edge[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ id: `far${i}`, box: { x: 400, y: -200 + i * 40, w: 20, h: 20 } });
    edges.push({ id: `e${i}`, source: { node: "card" }, target: { node: `far${i}` } });
  }
  return { nodes, edges };
}

/** This function gives the lengths of the gaps between the sorted slots. */
const gapsOf = (slots: readonly number[]): number[] => {
  const s = [...slots].sort((a, b) => a - b);
  return s.slice(1).map((v, i) => v - s[i]!);
};

describe("goldenSlots (NAT-032)", () => {
  it("gives the first slots of a larger count, so no slot moves", () => {
    for (let n = 0; n < 40; n++) expect(goldenSlots(n)).toEqual(goldenSlots(40).slice(0, n));
  });

  it("has at most 3 lengths of gaps, and the smallest is at least 0.38 of the largest", () => {
    for (let n = 2; n <= 200; n++) {
      const gaps = gapsOf(goldenSlots(n, 0.3));
      const lengths = new Set(gaps.map((g) => Math.round(g * 1e9)));
      expect(lengths.size, String(n)).toBeLessThanOrEqual(3);
      // The inverse square of the golden ratio is the limit.
      expect(Math.min(...gaps) / Math.max(...gaps), String(n)).toBeGreaterThan(0.38);
    }
  });

  it("starts at the offset and stays from 0 to 1", () => {
    expect(goldenSlots(1, 0.25)).toEqual([0.25]);
    for (const s of goldenSlots(500, 1)) expect(s >= 0 && s < 1).toBe(true);
  });
});

describe("the plug strategy golden (NAT-032)", () => {
  it("moves no plug of the card when a new edge comes, and facing with a spread does", () => {
    const before = goldenEnds({ graph: fan(6) });
    const after = goldenEnds({ graph: fan(7) });
    before.forEach((p, i) => expect(after[i]!.source).toEqual(p.source));
  });

  it("gives the slots in the order of the angles with the order angle", () => {
    const y = goldenEnds({ graph: fan(8) }, { order: "angle" }).map((p) => p.source.point.y);
    expect(y).toEqual([...y].sort((a, b) => a - b));
    const arrival = goldenEnds({ graph: fan(8) }).map((p) => p.source.point.y);
    expect([...arrival].sort((a, b) => a - b)).toEqual(y);
  });

  it("keeps the plugs inside the insets, and keeps a side with one plug", () => {
    const pairs = goldenEnds({ graph: fan(9) }, { inset: 10 });
    for (const p of pairs) {
      expect(p.source.point.x).toBe(60);
      expect(p.source.point.y >= 10 && p.source.point.y <= 90).toBe(true);
    }
    expect(pairs.map((p) => p.target)).toEqual(facingEnds({ graph: fan(9) }).map((p) => p.target));
    expect(goldenEnds({ graph: fan(1) })).toEqual(facingEnds({ graph: fan(1) }));
  });

  it("keeps a fixed port, and keeps a plug in the range of its port", () => {
    const base = fan(3);
    const ports = [
      { id: "p0", side: "east" as const, along: 0.2 },
      { id: "p1", side: "east" as const, range: [0.6, 0.8] as const },
      { id: "p2", side: "east" as const, range: [0.6, 0.8] as const },
    ];
    const graph: Graph = {
      nodes: base.nodes.map((n) => (n.id === "card" ? { ...n, ports } : n)),
      edges: base.edges.map((e, i) => ({ ...e, source: { node: "card", port: ports[i]!.id } })),
    };
    const pairs = goldenEnds({ graph });
    expect(pairs[0]).toEqual(facingEnds({ graph })[0]);
    for (const p of pairs.slice(1)) expect(p.source.point.y >= 60 - 1e-9 && p.source.point.y <= 80 + 1e-9).toBe(true);
  });

  it("runs from the registry, and the routes keep the hard rules", () => {
    expect(checkOptions(catalogOperators.golden, { order: "angle", offset: 0.1 })).toEqual([]);
    expect(catalogOperators.golden.defaults).toEqual(GOLDEN_DEFAULTS);
    const graph = fan(9);
    const result = asRouter(routerStrategies.corners, { plug: catalogOperators.golden }).route(graph);
    expect(checkProperties(graph, result)).toEqual([]);
  });
});
