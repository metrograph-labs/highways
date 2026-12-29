import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { randomBoard } from "../../bench/random-boards.test-util.ts";
import type { Graph, Node, Port } from "../../model.ts";
import { elbowRouter, elbowStrategy } from "./index.ts";
import { elbowRoutes } from "./routes.ts";

const node = (id: string, x: number, y: number, ports: readonly Port[] = []): Node => ({ id, box: { x, y, w: 40, h: 40 }, ports });

/** This function gives the points of the one edge from `a` to `b`. The ends use the plug `p` when the node has one. */
function wayOf(a: Node, b: Node, ...others: Node[]) {
  const end = (n: Node) => ({ node: n.id, ...(n.ports?.length ? { port: "p" } : {}) });
  const graph: Graph = { nodes: [a, b, ...others], edges: [{ id: "e", source: end(a), target: end(b) }] };
  return elbowRouter.route(graph).routes[0]!;
}

describe("the router elbow", () => {
  it("turns at the middle of the gap along the longer distance", () => {
    expect(wayOf(node("a", 0, 0), node("b", 60, 200)).points).toEqual([
      { x: 20, y: 40 },
      { x: 20, y: 120 },
      { x: 80, y: 120 },
      { x: 80, y: 200 },
    ]);
    expect(wayOf(node("a", 0, 0), node("b", 200, 0)).points).toEqual([
      { x: 40, y: 20 },
      { x: 200, y: 20 },
    ]);
  });

  it("keeps the side of a plug, and drops a side with no gap", () => {
    expect(wayOf(node("a", 0, 0, [{ id: "p", side: "east" }]), node("b", 60, 200)).points[0]).toEqual({ x: 40, y: 20 });
    expect(wayOf(node("a", 0, 0, [{ id: "p", side: "west" }]), node("b", 60, 200)).points[0]).toEqual({ x: 20, y: 40 });
  });

  it("keeps a fixed plug at its point, and puts a plug with a range at the point of the range nearest to the middle", () => {
    expect(wayOf(node("a", 0, 0, [{ id: "p", side: "south", at: { x: 5, y: 40 } }]), node("b", 60, 200)).points[0]).toEqual({ x: 5, y: 40 });
    const ranged = wayOf(node("a", 0, 0, [{ id: "p", side: "south", range: [0, 0.25] }]), node("b", 60, 200)).points[0]!;
    expect(ranged.y).toBe(40);
    expect(ranged.x).toBeLessThan(20);
  });

  it("goes through a box in the way, and marks it", () => {
    expect(wayOf(node("a", 0, 0), node("b", 0, 200), node("wall", 0, 100)).through).toEqual(["wall"]);
  });

  it("gives horizontal and vertical segments with at most two bends, or one straight line, on each random board", () => {
    fc.assert(
      fc.property(randomBoard, (board) => {
        for (const { points } of elbowRouter.route(board).routes) {
          expect(points.length).toBeLessThanOrEqual(4);
          if (points.length === 2) continue;
          points.slice(1).forEach((q, i) => expect(Math.min(Math.abs(q.x - points[i]!.x), Math.abs(q.y - points[i]!.y))).toBe(0));
        }
      }),
      { seed: seedOf("elbow/bends"), numRuns: 200 },
    );
  });

  it("gives the points of elbowRoutes, and the strategy gives the routes of the router", () => {
    fc.assert(
      fc.property(randomBoard, (board) => {
        const routes = elbowRouter.route(board);
        expect(routes.routes.map((r) => r.points)).toEqual(elbowRoutes(board).routes.map((r) => r.points));
        expect(elbowStrategy.run(board, {})).toEqual(routes);
      }),
      { seed: seedOf("elbow/simple"), numRuns: 100 },
    );
  });
});
