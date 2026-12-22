import { describe, expect, it } from "vitest";
import { CASES } from "../cases.ts";
import { dist, segmentHitsBox } from "../geom.ts";
import type { Graph, Result } from "../model.ts";
import { sharedRouter } from "../routers/shared.ts";
import { longStubs } from "./stubs.ts";

const box = (x: number, y: number, w = 40, h = 40) => ({ x, y, w, h });

/** This function gives a bundle of `n` edges that leaves one plug of `a`, goes down and ends at one plug of `b`. */
function bundle(n: number, extra: Graph["nodes"] = []): { graph: Graph; result: Result } {
  const edges = Array.from({ length: n }, (_, i) => ({ id: `e${i}`, source: { node: "a" }, target: { node: "b" } }));
  const points = [
    { x: 40, y: 20 },
    { x: 45, y: 20 },
    { x: 100, y: 120 },
    { x: 155, y: 220 },
    { x: 160, y: 220 },
  ];
  const graph: Graph = { nodes: [{ id: "a", box: box(0, 0) }, { id: "b", box: box(160, 200) }, ...extra], edges };
  return {
    graph,
    result: {
      routes: edges.map((e) => ({ edge: e.id, points })),
      levels: [],
      runs: n > 1 ? [{ points, edges: edges.map((e) => e.id) }] : [],
    } as unknown as Result,
  };
}

describe("longStubs", () => {
  it("makes the two stubs of a bundle longer, along the stub, for all of its routes and its run", () => {
    const { graph, result } = bundle(4);
    const out = longStubs(result, graph);
    const points = out.routes[0]!.points;
    expect(points[0]).toEqual({ x: 40, y: 20 });
    expect(points[4]).toEqual({ x: 160, y: 220 });
    expect(points[1]!.y).toBe(20);
    expect(points[1]!.x).toBeGreaterThan(45);
    expect(points[1]!.x).toBeLessThanOrEqual(64);
    expect(points[3]!.x).toBeLessThan(155);
    for (const r of out.routes) expect(r.points).toEqual(points);
    expect(out.runs![0]!.points).toEqual(points);
  });

  it("does not change its input, and gives the same result each time", () => {
    const { graph, result } = bundle(4);
    const before = structuredClone(result);
    const out = longStubs(result, graph);
    expect(result).toEqual(before);
    expect(longStubs(result, graph)).toEqual(out);
  });

  it("keeps a route that is alone, and a stub at the largest length", () => {
    const one = bundle(1);
    expect(longStubs(one.result, one.graph)).toBe(one.result);
    const four = bundle(4);
    expect(longStubs(four.result, four.graph, { maxStub: 5 })).toBe(four.result);
  });

  it("stops before a box: the longer stub keeps the clearance", () => {
    const { graph, result } = bundle(4, [{ id: "c", box: box(54, 10, 10, 20) }]);
    const tip = longStubs(result, graph).routes[0]!.points[1]!;
    expect(tip.x).toBeLessThanOrEqual(54 - 2.5);
  });

  it("does not turn the next leg past a right angle", () => {
    const { graph, result } = bundle(4);
    for (const maxStub of [10, 24, 200]) {
      const p = longStubs(result, graph, { maxStub }).routes[0]!.points;
      expect(p[2]!.x - p[1]!.x).toBeGreaterThanOrEqual(-1e-9);
      expect(p[3]!.x - p[2]!.x).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it.each(["case-dense-groups", "case-hub-chain", "case-many-groups"])("on %s: each route keeps its plugs, and no new leg goes through a box", (name) => {
    const graph = CASES.find((c) => c.name === name)!.make();
    const result = sharedRouter({ name: "shared-all" }).route(graph);
    const out = longStubs(result, graph, { maxWidth: 16 });
    const hits = (r: Result): number =>
      r.routes.reduce((s, { points }) => s + points.slice(1).filter((p, i) => graph.nodes.some((n) => segmentHitsBox(points[i]!, p, n.box))).length, 0);
    out.routes.forEach((r, i) => {
      const was = result.routes[i]!;
      expect(r.edge).toBe(was.edge);
      expect(r.points).toHaveLength(was.points.length);
      expect(r.points[0]).toEqual(was.points[0]);
      expect(r.points.at(-1)).toEqual(was.points.at(-1));
      for (let k = 1; k < r.points.length; k++) expect(dist(r.points[k - 1]!, r.points[k]!)).toBeGreaterThan(0);
    });
    expect(hits(out)).toBeLessThanOrEqual(hits(result));
  });
});
