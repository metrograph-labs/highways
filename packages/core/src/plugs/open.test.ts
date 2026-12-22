import { describe, expect, it } from "vitest";
import { highwaysRegistry } from "../families/index.ts";
import type { Edge, Graph, Node, Router } from "../model.ts";
import { cornersRouter } from "../routers/corners.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { sharedRouter } from "../routers/shared.ts";
import { trunksRouter } from "../routers/trunks.ts";
import { WayFinder } from "../ways.ts";
import { wayOfEnds } from "./open.ts";

const ROUTERS: readonly Router[] = [cornersRouter({ name: "corners" }), sharedRouter({ name: "shared" }), sectionsRouter({ name: "sections" }), trunksRouter({ name: "trunks", rule: "collection" })];

/** Four boxes in a row that touch: `a`, `b`, `c` and `d`. */
const row = (ports?: Node["ports"]): Node[] => ["a", "b", "c", "d"].map((id, i) => ({ id, box: { x: 100 * i, y: 0, w: 100, h: 60 }, ...(id === "b" && ports ? { ports } : {}) }));

const edge = (port?: string): Edge => ({ id: "e", source: { node: "b", ...(port ? { port } : {}) }, target: { node: "d" } });

const wayOf = (nodes: Node[], e: Edge, ways = new WayFinder(nodes)) => wayOfEnds(ways, nodes[1]!, e.source, nodes[3]!, e.target);

describe("the open sides of a free plug", () => {
  it("finds the way around the outside of `packed-grid` from tile p0-5 to tile p0-3", () => {
    const { graph } = highwaysRegistry().generate("packed-grid", 0);
    const pair = graph.edges.filter((e) => [e.source.node, e.target.node].sort().join() === "p0-3,p0-5");
    expect(pair.length).toBeGreaterThan(0);
    for (const router of ROUTERS) {
      const routes = router.route({ ...graph, edges: pair }).routes;
      expect(routes.map((r) => r.through), router.name).toEqual(pair.map(() => undefined));
      const top = Math.min(...graph.nodes.map((n) => n.box.x));
      const left = Math.min(...graph.nodes.map((n) => n.box.y));
      // The way leaves the board: a stop has a coordinate before the first tile.
      for (const r of routes) expect(r.points.some((p) => p.x < top || p.y < left), router.name).toBe(true);
    }
  });

  it("keeps the mark `through` on each route of `packed-grid` with a closed end", { timeout: 60_000 }, () => {
    const count = (router: Router): number => [0, 1, 2].reduce((sum, seed) => sum + router.route(highwaysRegistry().generate("packed-grid", seed).graph).routes.filter((r) => r.through !== undefined).length, 0);
    expect(ROUTERS.slice(0, 3).map(count)).toEqual([246, 246, 246]);
    expect(count(cornersRouter({ name: "off", outSteps: false }))).toBe(292);
  });

  it("goes from an outer side around the box between, and not through it", () => {
    const nodes = row();
    const way = wayOf(nodes, edge());
    expect([way[0]!.y, way.at(-1)!.y]).toEqual([0, 0]);
    expect(way.slice(1, -1).every((p) => p.y < 0)).toBe(true);
  });

  it("keeps a plug whose port names its side", () => {
    const nodes = row([{ id: "p", side: "east" }]);
    const way = wayOf(nodes, edge("p"));
    expect(way[0]!.x).toBe(200);
    expect(way).toEqual(new WayFinder(nodes).between({ point: way[0]!, normal: { x: 1, y: 0 } }, { point: way.at(-1)!, normal: { x: -1, y: 0 } }, new Set([nodes[1]!, nodes[3]!])));
  });

  it("changes no way that goes through no box, and nothing with `outSteps: false`", () => {
    const apart: Node[] = row().map((n, i) => ({ ...n, box: { ...n.box, x: 200 * i } }));
    const ways = new WayFinder(apart);
    expect(wayOf(apart, edge(), ways)).toEqual(cornersRouter({ name: "corners" }).route({ nodes: apart, edges: [edge()] } as Graph).routes[0]!.points);
    const off = wayOf(row(), edge(), new WayFinder(row(), { outSteps: false }));
    expect(off).toHaveLength(2);
  });
});
