import { describe, expect, it } from "vitest";
import { applyChange, type SequenceChange } from "./bench/screen/changes-set.ts";
import { checkProperties } from "./bench/properties.ts";
import { makeFixture, type FixtureKind } from "./fixtures.ts";
import { LANE_ROOM_LIMIT } from "./lane-room.ts";
import type { Edge, Graph, Node, Result, Router } from "./model.ts";
import { reroute, type RerouteChange } from "./reroute.ts";
import { byCollection, cornersRouter, sectionsRouter, sharedRouter, trunksRouter } from "./routers/index.ts";

const corners = cornersRouter({ name: "corners" });
const shared = sharedRouter({ name: "shared", rule: byCollection });
const trunks = trunksRouter({ name: "trunks", rule: byCollection });
const ROUTERS: readonly Router[] = [corners, shared, trunks];
const KINDS: readonly FixtureKind[] = ["uniform", "clustered", "hubs", "collections"];
const CHANGES: readonly SequenceChange[] = ["resize", "add", "remove", "reorder"];

const boardOf = (kind: FixtureKind, nodes = 40): Graph => makeFixture({ name: kind, kind, nodes, edgesPerNode: 2, seed: 3 });
const node = (id: string, x: number, y: number): Node => ({ id, box: { x, y, w: 40, h: 40 } });
const edge = (id: string, source: string, target: string, collection?: string): Edge => ({ id, source: { node: source }, target: { node: target }, ...(collection === undefined ? {} : { data: { collection } }) });
const routeOf = (result: Result, id: string) => result.routes.find((route) => route.edge === id);

/** Two pairs of boxes that are far from each other. */
const FAR: Graph = {
  nodes: [node("a", 0, 0), node("b", 300, 0), node("c", 0, 2000), node("d", 300, 2000)],
  edges: [edge("near", "a", "b"), edge("far", "c", "d")],
};
/** This router counts the edges of each call. */
function counted(router: Router): { readonly router: Router; readonly calls: string[][] } {
  const calls: string[][] = [];
  return { calls, router: { name: router.name, route: (graph) => (calls.push(graph.edges.map((e) => e.id)), router.route(graph)) } };
}

describe("reroute", () => {
  it("routes only the edges that the change touches, and a route far from the change stays the same object", () => {
    const last = corners.route(FAR);
    const after = { ...FAR, nodes: FAR.nodes.map((n) => (n.id === "b" ? node("b", 300, 80) : n)) };
    const { router, calls } = counted(corners);
    const { result, routed } = reroute(router, { before: FAR, last, after });
    expect(calls).toEqual([["near"]]);
    expect(routed).toEqual(["near"]);
    expect(routeOf(result, "far")).toBe(routeOf(last, "far"));
    expect(routeOf(result, "near")).toEqual(routeOf(corners.route(after), "near"));
  });

  it("gives the last result with no call of the router when nothing changed", () => {
    const last = shared.route(FAR);
    const { router, calls } = counted(shared);
    const copy = structuredClone(FAR) as Graph;
    expect(reroute(router, { before: FAR, last, after: copy }).result).toBe(last);
    expect(calls).toEqual([]);
  });

  it("gives the bytes of the router in the mode full, and when the change touches each edge", () => {
    const graph = boardOf("uniform");
    const last = shared.route(graph);
    const after = applyChange(graph, "add", 1);
    expect(reroute(shared, { before: graph, last, after, mode: "full" }).result).toStrictEqual(shared.route(after));
    const moved = { ...graph, nodes: graph.nodes.map((n) => ({ ...n, box: { ...n.box, x: n.box.x + 5 } })) };
    const all = reroute(shared, { before: graph, last, after: moved });
    expect(all.result).toStrictEqual(shared.route(moved));
    expect(all.routed).toHaveLength(graph.edges.length);
  });

  it("reads the edges too: a new edge, an edge with a new end, an edge with new data and an edge that went away", () => {
    const last = corners.route(FAR);
    const step = (edges: readonly Edge[]) => reroute(corners, { before: FAR, last, after: { ...FAR, edges } });
    expect(step([...FAR.edges, edge("new", "a", "c")]).routed).toEqual(["new"]);
    expect(step([FAR.edges[0]!, edge("far", "c", "b")]).routed).toEqual(["far"]);
    expect(step([FAR.edges[0]!, edge("far", "c", "d", "x")]).routed).toEqual(["far"]);
    const gone = step([FAR.edges[1]!]);
    expect(gone.routed).toEqual([]);
    expect(gone.result.routes).toEqual([routeOf(last, "far")]);
  });

  it("gives the routes in the order of the edges", () => {
    const graph = boardOf("uniform");
    const after = applyChange(graph, "reorder", 2);
    const { result, routed } = reroute(corners, { before: graph, last: corners.route(graph), after });
    expect(routed).toEqual([]);
    expect(result.routes.map((r) => r.edge)).toEqual(after.edges.map((e) => e.id));
  });

  it("keeps a run and a bundle whole: no shared way has a kept route and a new route", () => {
    for (const router of [shared, trunks])
      for (const kind of KINDS)
        for (const change of CHANGES) {
          const graph = boardOf(kind);
          const last = router.route(graph);
          const after = applyChange(graph, change, 5);
          const { result, routed } = reroute(router, { before: graph, last, after, key: byCollection });
          const fresh = new Set(routed);
          const ids = new Set(after.edges.map((e) => e.id));
          const label = `${router.name} ${kind} ${change}`;
          for (const ways of [result.runs ?? [], result.bundles ?? []]) {
            expect(new Set(ways.map((w) => w.id)).size, label).toBe(ways.length);
            for (const way of ways) {
              expect(way.edges.every((id) => ids.has(id)), label).toBe(true);
              expect(new Set(way.edges.map((id) => fresh.has(id))).size, label).toBe(1);
            }
          }
          // With the key, no edge is alone in a part of its collection.
          const sides = new Map<string, Set<boolean>>();
          for (const e of after.edges) {
            const key = byCollection(e);
            if (key !== undefined) sides.set(key, (sides.get(key) ?? new Set()).add(fresh.has(e.id)));
          }
          for (const side of sides.values()) expect(side.size, label).toBe(1);
        }
  });

  it("drops a run when each of its edges went away", () => {
    const graph: Graph = { nodes: FAR.nodes, edges: [edge("x", "a", "b", "k"), edge("y", "a", "b", "k"), edge("z", "c", "d")] };
    const router: Router = { name: "fixed", route: (g) => ({ routes: g.edges.map((e) => ({ edge: e.id, points: [{ x: 0, y: e.id === "z" ? 2000 : 0 }, { x: 9, y: e.id === "z" ? 2000 : 0 }] })), runs: [{ id: "r0", key: "k", points: [], edges: ["x", "y"] }] }) };
    const { result } = reroute(router, { before: graph, last: router.route(graph), after: { ...graph, edges: [graph.edges[2]!] } });
    expect(result.runs).toEqual([]);
  });

  it("makes the room of a kept run smaller when a new box comes near it, and keeps the route", () => {
    // The wall makes the two edges share one way above it. The run has 5 units of room to the wall, and no box on its other side.
    const graph: Graph = {
      nodes: [node("s", 0, 0), { id: "wall", box: { x: 200, y: -60, w: 200, h: 400 } }, node("t1", 700, 0), node("t2", 700, 60)],
      edges: [edge("e1", "s", "t1", "k"), edge("e2", "s", "t2", "k")],
    };
    const last = shared.route(graph);
    expect(last.runs!.map((r) => r.room)).toEqual([{ left: LANE_ROOM_LIMIT, right: 5 }]);
    // The new box is 40 units above the run: farther than the margin of a route, and nearer than the limit of a room.
    const after = { ...graph, nodes: [...graph.nodes, node("new", 280, last.runs![0]!.points[0]!.y - 80)] };
    const { result, routed } = reroute(shared, { before: graph, last, after });
    expect(routed).toEqual([]);
    expect(result.runs).toEqual(shared.route(after).runs);
    expect(result.runs![0]!.room!.left).toBeCloseTo(40);
  });

  it("routes an edge through a box again when a change far from its route opens a clear way", () => {
    // Four walls close a ring around the target, so the route goes through the west wall. Then the east wall goes away.
    const wall = (id: string, x: number, y: number, w: number, h: number): Node => ({ id, box: { x, y, w, h } });
    const east = wall("east", 600, 0, 40, 400);
    const graph: Graph = {
      nodes: [node("s", 0, 180), wall("west", 200, 0, 40, 400), wall("north", 200, -40, 440, 40), wall("south", 200, 400, 440, 40), node("t", 400, 180), east],
      edges: [edge("e", "s", "t")],
    };
    const last = corners.route(graph);
    expect(last.routes[0]!.through).toEqual(["west"]);
    const after = { ...graph, nodes: graph.nodes.filter((n) => n !== east), edges: [...graph.edges, edge("other", "north", "south")] };
    const { result } = reroute(corners, { before: graph, last: { routes: [...last.routes] }, after });
    expect(routeOf(result, "e")!.through).toBeUndefined();
  });

  it("gives no levels to a result with kept routes", () => {
    const graph = boardOf("uniform");
    const sections = sectionsRouter({ name: "sections" });
    const last = sections.route(graph);
    expect(last.levels).toBeDefined();
    const { result, routed } = reroute(sections, { before: graph, last, after: applyChange(graph, "resize", 1) });
    expect(routed.length).toBeGreaterThan(0);
    expect(routed.length).toBeLessThan(graph.edges.length);
    expect(result.levels).toBeUndefined();
  });

  it("breaks no hard rule more than the full mode, on a sequence of changes (property, 3 routers × 4 kinds × 8 steps)", () => {
    for (const router of ROUTERS)
      for (const kind of KINDS) {
        let graph = boardOf(kind);
        let last = router.route(graph);
        for (let step = 0; step < 8; step++) {
          const after = applyChange(graph, CHANGES[step % CHANGES.length]!, step);
          const change: RerouteChange = { before: graph, last, after, key: byCollection };
          const { result, routed } = reroute(router, change);
          const label = `${router.name} ${kind} ${step}`;
          expect(result.routes.map((r) => r.edge), label).toEqual(after.edges.map((e) => e.id));
          const again = new Set(routed);
          for (const route of result.routes) if (!again.has(route.edge)) expect(route, label).toBe(routeOf(last, route.edge));
          expect(checkProperties(after, result).length, label).toBeLessThanOrEqual(checkProperties(after, router.route(after)).length);
          expect(reroute(router, change), label).toStrictEqual({ result, routed });
          [graph, last] = [after, result];
        }
      }
  });
});
