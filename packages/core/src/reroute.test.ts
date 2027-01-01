import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyChange, type SequenceChange } from "./bench/screen/changes-set.ts";
import { checkProperties } from "./bench/properties.ts";
import { randomBoard } from "./bench/random-boards.test-util.ts";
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

  it("tries an edge with no route again only when a node is different, and an inner edge does not touch its key", () => {
    // The edge `inner` goes from a plug of the card to its row, so `shared` gives it no route.
    const card: Node = { id: "card", box: { x: 0, y: 0, w: 200, h: 200 }, ports: [{ id: "p", side: "west", along: 0.5 }] };
    const row: Node = { id: "row", box: { x: 60, y: 80, w: 80, h: 40 }, parent: "card" };
    const inner: Edge = { id: "inner", source: { node: "card", port: "p" }, target: { node: "row" }, data: { collection: "k" } };
    const graph: Graph = { nodes: [card, row, node("a", 400, 0), node("b", 800, 0), node("c", 400, 2000)], edges: [inner, edge("far", "a", "b", "k")] };
    const last = shared.route(graph);
    expect(last.routes.map((route) => route.edge)).toEqual(["far"]);
    const same = reroute(shared, { before: graph, last, after: structuredClone(graph) as Graph, key: byCollection });
    expect(same).toEqual({ result: last, routed: [] });
    expect(same.result).toBe(last);
    const after = { ...graph, nodes: graph.nodes.map((n) => (n.id === "c" ? node("c", 400, 2100) : n)) };
    expect(reroute(shared, { before: graph, last, after, key: byCollection }).routed).toEqual(["inner"]);
    // Out of its card, the row makes `inner` an outer edge.
    const out = { ...graph, nodes: graph.nodes.map((n): Node => (n.id === "row" ? { id: "row", box: { x: 0, y: 400, w: 80, h: 40 } } : n)) };
    expect(routeOf(reroute(shared, { before: graph, last, after: out, key: byCollection }).result, "inner")).toBeDefined();
  });

  it("keeps a route that only crosses the wall of its own frame when a node far away moves", () => {
    const frame: Node = { id: "frame", box: { x: 0, y: 0, w: 200, h: 200 } };
    const graph: Graph = { nodes: [frame, { ...node("a", 80, 80), parent: "frame" }, node("b", 400, 80), node("c", 0, 5000)], edges: [edge("out", "a", "b", "k")] };
    const last = shared.route(graph);
    expect(routeOf(last, "out")!.through).toEqual(["frame"]);
    const after = { ...graph, nodes: graph.nodes.map((n) => (n.id === "c" ? node("c", 0, 5100) : n)) };
    const { result, routed } = reroute(shared, { before: graph, last, after, key: byCollection });
    expect(routed).toEqual([]);
    expect(routeOf(result, "out")).toBe(routeOf(last, "out"));
  });

  it("gives the error of the router for a wrong node, also when the change touches no edge", () => {
    const wrong: readonly Node[] = [
      { ...node("e", 0, 5000), parent: "missing" },
      { ...node("e", 0, 5000), ports: [{ id: "p", side: "west", along: 2 }] },
      { ...node("e", 0, 5000), margin: -1 },
    ];
    for (const router of ROUTERS)
      for (const bad of wrong) {
        const change: RerouteChange = { before: FAR, last: router.route(FAR), after: { ...FAR, nodes: [...FAR.nodes, bad] } };
        expect(() => reroute(router, { ...change, mode: "full" })).toThrow(RangeError);
        expect(() => reroute(router, change)).toThrow(RangeError);
      }
  });

  it("reads free data that JSON cannot write: a cycle, a bigint and a set", () => {
    const withData = (data: () => Record<string, unknown>): Graph => ({ nodes: FAR.nodes.map((n) => ({ ...n, data: data() })), edges: FAR.edges.map((e) => ({ ...e, data: data() })) });
    const again = (data: () => Record<string, unknown>, other = data): readonly string[] => {
      const before = withData(data);
      const after = { nodes: before.nodes, edges: withData(other).edges };
      return reroute(corners, { before, last: corners.route(before), after }).routed;
    };
    const cycle = (size: bigint) => (): Record<string, unknown> => {
      const owner: Record<string, unknown> = { size };
      owner["self"] = owner;
      return { owner };
    };
    expect(again(cycle(1n))).toEqual([]);
    expect(again(cycle(1n), cycle(2n))).toEqual(["near", "far"]);
    expect(again(() => ({ tags: new Set(["a"]) }), () => ({ tags: new Set(["b"]) }))).toEqual(["near", "far"]);
    // The nodes have the same rule.
    const before = withData(cycle(1n));
    const last = corners.route(before);
    expect(reroute(corners, { before, last, after: withData(cycle(1n)) }).result).toBe(last);
  });

  it("gives an inner edge its route when its row comes to the board", () => {
    const card: Node = { id: "card", box: { x: 0, y: 0, w: 200, h: 200 }, ports: [{ id: "p", side: "west", along: 0.5 }] };
    const row: Node = { id: "row", box: { x: 60, y: 80, w: 80, h: 40 }, parent: "card" };
    const graph: Graph = { nodes: [card, node("a", 400, 0), node("b", 800, 0)], edges: [{ id: "inner", source: { node: "card", port: "p" }, target: { node: "row" } }, edge("far", "a", "b")] };
    const last = corners.route(graph);
    expect(last.routes.map((route) => route.edge)).toEqual(["far"]);
    const after = { ...graph, nodes: [...graph.nodes, row] };
    const { result, routed } = reroute(corners, { before: graph, last, after });
    expect(routed).toEqual(["inner"]);
    expect(routeOf(result, "inner")).toEqual(routeOf(corners.route(after), "inner"));
    expect(routeOf(result, "inner")).toBeDefined();
  });

  it("does not space the plugs of a kept edge and a new one, and the mode full does (a limit that the docs name)", () => {
    const spaced = cornersRouter({ name: "spaced", plugGap: 8 });
    const graph: Graph = { nodes: [node("s", 0, 0), node("t", 300, 0)], edges: [edge("e1", "s", "t")] };
    const change: RerouteChange = { before: graph, last: spaced.route(graph), after: { ...graph, edges: [...graph.edges, edge("e2", "s", "t")] } };
    const gap = (result: Result): number => Math.abs(routeOf(result, "e1")!.points[0]!.y - routeOf(result, "e2")!.points[0]!.y);
    expect(gap(reroute(spaced, change).result)).toBe(0);
    expect(gap(reroute(spaced, { ...change, mode: "full" }).result)).toBe(8);
  });

  it("keeps each route that it does not name, and breaks no hard rule more than the full mode, on random boards and changes (property)", () => {
    const steps = fc.array(fc.record({ change: fc.constantFrom(...CHANGES), seed: fc.nat(1000) }), { minLength: 1, maxLength: 4 });
    for (const router of ROUTERS)
      fc.assert(
        fc.property(randomBoard, steps, (board, changes) => {
          let [graph, last] = [board, router.route(board)];
          for (const { change, seed } of changes) {
            const after = applyChange(graph, change, seed);
            const { result, routed } = reroute(router, { before: graph, last, after, key: byCollection });
            expect(result.routes.map((route) => route.edge)).toEqual(after.edges.map((e) => e.id));
            const again = new Set(routed);
            for (const route of result.routes) if (!again.has(route.edge)) expect(route).toBe(routeOf(last, route.edge));
            expect(checkProperties(after, result).length).toBeLessThanOrEqual(checkProperties(after, router.route(after)).length);
            [graph, last] = [after, result];
          }
        }),
        { seed: seedOf(`reroute/${router.name}`), numRuns: 40 },
      );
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

  it("breaks no hard rule more than the full mode, on a fixed sequence of changes (3 routers × 4 kinds × 8 steps)", () => {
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
