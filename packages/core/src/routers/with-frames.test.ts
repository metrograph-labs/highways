import { describe, expect, it } from "vitest";
import { splitFrames, type Graph } from "../model.ts";
import { cornersRouter } from "./corners.ts";
import { frameRoutes, withFrames } from "./frames.ts";
import { ROUTERS } from "./index.ts";
import { sectionsRouter } from "./sections.ts";

/** A card with three rows, a plug on each of two walls, and a box on each side. It has two outer edges, two inner edges from a plug, and one sibling edge. */
const board: Graph = {
  nodes: [
    { id: "left", box: { x: 60, y: 120, w: 100, h: 40 } },
    { id: "card", box: { x: 300, y: 100, w: 240, h: 140 }, ports: [{ id: "e", side: "east", along: 0.25 }, { id: "w", side: "west", along: 0.75 }] },
    ...[0, 1, 2].map((i) => ({ id: `r${i}`, parent: "card", box: { x: 330, y: 115 + 40 * i, w: 180, h: 24 } })),
    { id: "right", box: { x: 680, y: 220, w: 100, h: 40 } },
  ],
  edges: [
    { id: "in1", source: { node: "r0" }, target: { node: "card", port: "e" } },
    { id: "out1", source: { node: "card", port: "e" }, target: { node: "right" } },
    { id: "sib", source: { node: "r0" }, target: { node: "r2" } },
    { id: "in2", source: { node: "card", port: "w" }, target: { node: "r2" } },
    { id: "out2", source: { node: "left" }, target: { node: "card", port: "w" } },
  ],
};

describe("withFrames: one call for the outer routes and the inner routes", () => {
  it("gives each edge one route with each router, the outer routes first", () => {
    for (const router of ROUTERS) {
      const { routes } = withFrames(router).route(board);
      expect(routes.map((r) => r.edge).sort(), router.name).toEqual(["in1", "in2", "out1", "out2", "sib"]);
      expect(routes.map((r) => r.frame), router.name).toEqual([undefined, undefined, "card", "card", "card"]);
    }
  });

  it("gives the result of the two calls: the outer router, then frameRoutes", () => {
    const outer = sectionsRouter({ name: "sections" });
    const options = { inner: "gutter", bendCost: 8 } as const;
    const { graph, inner } = splitFrames(board);
    const first = outer.route(graph);
    expect(withFrames(outer, options).route(board)).toEqual({ ...first, routes: [...first.routes, ...frameRoutes(graph, inner, options)] });
  });

  it("changes nothing for corners, which routes the inner edges itself, and for a graph with no frame", () => {
    const corners = cornersRouter({ name: "corners" });
    expect(withFrames(corners).route(board)).toEqual(corners.route(board));
    const plain: Graph = { nodes: board.nodes.filter((n) => n.parent === undefined), edges: board.edges.filter((e) => e.id.startsWith("out")) };
    for (const router of ROUTERS) expect(withFrames(router).route(plain), router.name).toEqual(router.route(plain));
  });

  it("keeps the name and the limit of the router, and gives the errors of a bad parent", () => {
    const made = withFrames({ name: "x", maxNodes: 7, route: () => ({ routes: [] }) });
    expect([made.name, made.maxNodes, made.session]).toEqual(["x", 7, undefined]);
    expect(withFrames(ROUTERS[0]!)).not.toHaveProperty("maxNodes", undefined);
    expect(() => made.route({ nodes: [{ id: "a", parent: "none", box: { x: 0, y: 0, w: 1, h: 1 } }], edges: [] })).toThrow(RangeError);
  });
});
