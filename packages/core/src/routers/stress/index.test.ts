import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import type { Point } from "../../geom.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import type { Graph, Route } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { STRESS_DEFAULTS, STRESS_SCHEMA, stressBends, stressStrategy } from "./index.ts";

const base = (graph: Graph): readonly Route[] => sharedRouter({ name: "shared", rule: byCollection }).route(graph).routes;
const length = (p: readonly Point[]): number => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i]!.x, q.y - p[i]!.y), 0);

/** Two far boxes on one row, and one box between them when `wall` is true. */
const pair = (wall: boolean): Graph => ({
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 20, h: 20 } },
    { id: "b", box: { x: 200, y: 0, w: 20, h: 20 } },
    ...(wall ? [{ id: "wall", box: { x: 80, y: -30, w: 40, h: 80 } }] : []),
  ],
  edges: [{ id: "e", source: { node: "a" }, target: { node: "b" } }],
});
const bent: readonly Route[] = [{ edge: "e", points: [{ x: 20, y: 10 }, { x: 70, y: -40 }, { x: 130, y: -40 }, { x: 200, y: 10 }] }];

describe("stressBends (RULE-008)", () => {
  it("makes a route straight when no box is in its way", () => {
    const { routes, stress } = stressBends(pair(false), bent, { passes: 100 });
    for (const p of routes[0]!.points) expect(Math.abs(p.y - 10)).toBeLessThan(0.5);
    expect(stress.at(-1)!).toBeLessThan(stress[0]!);
  });

  it("pulls a route to a box and no leg goes through the box", () => {
    const { routes } = stressBends(pair(true), bent, { passes: 100, clearance: 2 });
    expect(length(routes[0]!.points)).toBeLessThan(length(bent[0]!.points) - 1);
    expect(checkProperties(pair(true), { routes: [...routes] }, 1_000_000)).toEqual([]);
    // The two bends stay above the box with the space of the clearance.
    for (const p of routes[0]!.points.slice(1, -1)) expect(p.y).toBeLessThanOrEqual(-32 + 1e-6);
  });

  it("raises the stress in no pass, and keeps the ends", () => {
    for (const graph of [hub, clustered])
      for (const options of [{}, { gap: 0 }, { gap: 12 }, { exponent: 0 }]) {
        const start = base(graph);
        const { routes, stress } = stressBends(graph, start, options);
        for (let i = 1; i < stress.length; i++) expect(stress[i]!, `${JSON.stringify(options)} ${i}`).toBeLessThanOrEqual(stress[i - 1]! * (1 + 1e-9));
        expect(stress.at(-1)!).toBeLessThan(stress[0]!);
        routes.forEach((r, k) => {
          expect(r.points[0]).toEqual(start[k]!.points[0]);
          expect(r.points.at(-1)).toEqual(start[k]!.points.at(-1));
        });
      }
  }, 30_000);

  it("keeps two routes together where they share their bends", () => {
    const graph: Graph = {
      nodes: [...pair(false).nodes, { id: "c", box: { x: 200, y: 60, w: 20, h: 20 } }],
      edges: [...pair(false).edges, { id: "f", source: { node: "a" }, target: { node: "c" } }],
    };
    const p = bent[0]!.points;
    const start = [...bent, { edge: "f", points: [p[0]!, p[1]!, p[2]!, { x: 200, y: 70 }] }];
    const { routes } = stressBends(graph, start);
    expect(routes[0]!.points[1]).not.toEqual(p[1]);
    expect(routes[1]!.points.slice(0, 3)).toEqual(routes[0]!.points.slice(0, 3));
  });

  it("gives the same routes for each order of the edges", () => {
    const start = base(clustered);
    const back = stressBends({ ...clustered, edges: [...clustered.edges].reverse() }, [...start].reverse()).routes;
    const first = stressBends(clustered, start).routes;
    const own = new Map(back.map((r) => [r.edge, r.points] as const));
    for (const r of first) r.points.forEach((p, i) => {
      expect(own.get(r.edge)![i]!.x).toBeCloseTo(p.x, 6);
      expect(own.get(r.edge)![i]!.y).toBeCloseTo(p.y, 6);
    });
  }, 30_000);
});

describe("the router stress (RULE-008)", () => {
  it("gives the same routes each time, with no break of a hard rule", () => {
    for (const graph of [hub, clustered]) {
      const first = stressStrategy.run(graph, { ...STRESS_DEFAULTS });
      expect(stressStrategy.run(graph, { ...STRESS_DEFAULTS })).toEqual(first);
      expect(first.routes.length).toBe(graph.edges.length);
      expect(checkProperties(graph, first, 1_000_000)).toEqual([]);
      expect(first.routes).not.toEqual(stressStrategy.run(graph, { ...STRESS_DEFAULTS, passes: 0 }).routes);
    }
  }, 30_000);

  it("has a key and declares each option in its schema", () => {
    expect(catalogOperators.stress).toBe(stressStrategy);
    expect(checkOptions(stressStrategy, STRESS_DEFAULTS)).toEqual([]);
    expect(Object.keys(STRESS_SCHEMA).sort()).toEqual(Object.keys(STRESS_DEFAULTS).sort());
  });
});
