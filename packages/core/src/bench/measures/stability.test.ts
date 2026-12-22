import { describe, expect, it } from "vitest";
import { makeFixture } from "../../fixtures.ts";
import type { Graph, Result, Route } from "../../model.ts";
import { straightRouter } from "../../routers/index.ts";
import { roomOrderFaults } from "./room.ts";
import { boardUnit } from "./routes.ts";
import { changeGraph, moveResponse, routeStability } from "./stability.ts";

describe("changeGraph and routeStability (Z10)", () => {
  const graph = makeFixture({ name: "t", kind: "uniform", nodes: 40, edgesPerNode: 2, seed: 5 });

  it("makes the same small change for the same seed", () => {
    const a = changeGraph(graph, 3);
    expect(changeGraph(graph, 3)).toEqual(a);
    expect(a.graph.nodes).toHaveLength(graph.nodes.length);
    expect(a.graph.edges).toHaveLength(graph.edges.length);
    expect(a.removed).toBeDefined();
    expect(a.added).toBe(`${a.removed}~`);
    const moved = graph.nodes.filter((n, i) => n.box !== a.graph.nodes[i]!.box);
    expect(moved.map((n) => n.id)).toEqual(a.moved ? [a.moved] : []);
  });

  it("gives 0 for the same routes, and a move for a moved node", () => {
    const before = straightRouter.route(graph);
    expect(routeStability(graph, before, before)).toEqual({ mean: 0, max: 0, moved: 0 });
    const change = changeGraph(graph, 3);
    const after = routeStability(graph, before, straightRouter.route(change.graph));
    expect(after.max).toBeGreaterThan(0);
  });
});

describe("roomOrderFaults (M2, room-order)", () => {
  const box = (id: string, x: number, y = 0) => ({ id, box: { x, y, w: 10, h: 10 } });
  const before = [box("a", 0), box("b", 10), box("c", 20)];

  it("gives 0 when the gaps open and the order stays", () => {
    expect(roomOrderFaults(before, [box("a", 0), box("b", 18), box("c", 36)])).toBe(0);
  });

  it("counts each pair whose order changes", () => {
    expect(roomOrderFaults(before, [box("a", 0), box("b", 30), box("c", 15)])).toBe(1);
    // A box that moves down out of its row changes its relation with each other box on y.
    expect(roomOrderFaults(before, [box("a", 0), box("b", 10, 30), box("c", 20)])).toBe(2);
  });
});

describe("changeGraph with edges: false and moveResponse (Z11)", () => {
  const graph = makeFixture({ name: "t", kind: "uniform", nodes: 40, edgesPerNode: 2, seed: 5 });

  it("moves the node of the full change, and keeps the edges", () => {
    const full = changeGraph(graph, 3);
    const move = changeGraph(graph, 3, { edges: false });
    expect(move.moved).toBe(full.moved);
    expect(move.graph.edges).toEqual(graph.edges);
    expect(move.added).toBeUndefined();
    expect(move.removed).toBeUndefined();
  });

  it("gives a local response for straight routes: only the edges of the moved node move", () => {
    const move = changeGraph(graph, 3, { edges: false });
    const router = straightRouter;
    const z = moveResponse(graph, move, router.route(graph), router.route(move.graph));
    expect(z).toBeDefined();
    expect(z!.spill).toBe(0);
    // An end of each edge of the moved node moves by one unit, so the gain is at most 1.
    expect(z!.gain).toBeGreaterThan(0);
    expect(z!.gain).toBeLessThanOrEqual(1 + 1e-9);
  });

  /** A board with the box `a` that moves by `step` units, one route of `a` and two routes of other boxes. */
  const small = (step: number): { graph: Graph; change: { graph: Graph; moved: string } } => {
    const node = (id: string, x: number, y: number) => ({ id, box: { x, y, w: 40, h: 20 } });
    const edge = (id: string, source: string, target: string) => ({ id, source: { node: source }, target: { node: target } });
    const others = [node("b", 200, 0), node("c", 0, 100), node("d", 200, 100), node("e", 0, 200), node("f", 200, 200)];
    const edges = [edge("own", "a", "b"), edge("far-1", "c", "d"), edge("far-2", "e", "f")];
    return { graph: { nodes: [node("a", 0, 0), ...others], edges }, change: { graph: { nodes: [node("a", 0, step), ...others], edges }, moved: "a" } };
  };
  const line = (edge: string, y0: number, y1: number): Route => ({ edge, points: [{ x: 40, y: y0 }, { x: 200, y: y1 }] });
  const before: Result = { routes: [line("own", 10, 10), line("far-1", 110, 110), line("far-2", 210, 210)] };

  it("tells how far the other routes move, and judges the routes of the moved box against the move of the box (Z11b)", () => {
    const { graph: board, change } = small(8);
    const u = boardUnit(board);
    // The route of the box follows it, and one of the two other routes moves by 6 units.
    const after: Result = { routes: [line("own", 18, 10), line("far-1", 116, 116), line("far-2", 210, 210)] };
    const z = moveResponse(board, change, before, after)!;
    expect(z.own).toBeCloseTo(1, 9);
    expect(z.others).toBeCloseTo(6 / 2 / u, 9);
    expect(z.spill).toBe(0.5);
    // Z11 stays as it is: the sum of all the moves for each edge of the box.
    expect(z.gain).toBeCloseTo((8 + 6) / u, 9);
  });

  it("gives 0 for the other routes that stay, and more than 1 for a route that leaves its box behind (Z11b)", () => {
    const { graph: board, change } = small(8);
    const after: Result = { routes: [line("own", 50, 10), line("far-1", 110, 110), line("far-2", 210, 210)] };
    const z = moveResponse(board, change, before, after)!;
    expect(z.others).toBe(0);
    expect(z.own).toBeCloseTo(5, 9);
  });

  it("gives no value for the routes of a moved box without an edge (Z11b)", () => {
    const { graph: board, change } = small(8);
    const alone = { ...change, graph: { ...change.graph, edges: board.edges.slice(1) } };
    const z = moveResponse({ ...board, edges: board.edges.slice(1) }, alone, { routes: before.routes.slice(1) }, { routes: before.routes.slice(1) })!;
    expect(z).toEqual({ gain: 0, spill: 0, others: 0 });
    expect("own" in z).toBe(false);
  });

  it("gives undefined when no node moved", () => {
    const router = straightRouter;
    const r = router.route(graph);
    expect(moveResponse(graph, { graph }, r, r)).toBeUndefined();
  });
});
