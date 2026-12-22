import { describe, expect, it } from "vitest";
import type { Point } from "../../geom.ts";
import type { Edge, Graph, Node } from "../../model.ts";
import { allSections } from "../../sections.ts";
import { boards, testGroupRule } from "../catalog.test-util.ts";
import { curveOrder, lineGroups, rowGroups } from "./index.ts";

/** A row of 32 boxes. Each block of `size` boxes is a chain of links. */
function chains(size: number): Graph {
  const nodes: Node[] = Array.from({ length: 32 }, (_, i) => ({ id: `n${i}`, box: { x: i * 30, y: 0, w: 20, h: 20 } }));
  const edges: Edge[] = nodes.flatMap((_, i) => (i % size === 0 ? [] : [{ id: `e${i}`, source: { node: `n${i - 1}` }, target: { node: `n${i}` } }]));
  return { nodes, edges };
}

/** This function gives the least cost of `rowGroups` from each way to break the row. */
function bruteCost(count: number, edges: readonly (readonly [number, number])[], target: number, badness: number): number {
  let best = Infinity;
  for (let mask = 0; mask < 1 << (count - 1); mask++) {
    const starts = [0];
    for (let i = 1; i < count; i++) if (mask & (1 << (i - 1))) starts.push(i);
    best = Math.min(best, costOf(starts, count, edges, target, badness));
  }
  return best;
}

/** This function gives the cost of the groups from their starts. A size out of the limits has no cost that counts. */
function costOf(starts: readonly number[], count: number, edges: readonly (readonly [number, number])[], target: number, badness: number): number {
  const group = Array.from({ length: count }, (_, i) => starts.filter((s) => s <= i).length);
  const sizes = starts.map((s, k) => (starts[k + 1] ?? count) - s);
  if (sizes.some((n) => n < Math.ceil(target / 2) || n > 2 * target)) return Infinity;
  return 2 * edges.filter(([a, b]) => group[a] !== group[b]).length + sizes.reduce((s, n) => s + badness * ((n - target) / target) ** 2, 0);
}

testGroupRule("lines");

describe("rowGroups (WILD-008)", () => {
  it("has the cost of the best way to break the row", () => {
    const rows: [number, [number, number][]][] = [
      [9, []],
      [12, [[0, 1], [1, 2], [2, 3], [3, 4], [6, 7], [7, 8], [10, 11]]],
      [13, [[0, 12], [2, 3], [3, 4], [4, 5], [5, 6], [8, 9]]],
    ];
    for (const [count, edges] of rows)
      for (const target of [2, 4])
        for (const badness of [0.1, 1, 10]) {
          const starts = rowGroups(count, edges, target, badness);
          expect(costOf(starts, count, edges, target, badness)).toBeCloseTo(bruteCost(count, edges, target, badness), 9);
        }
  });

  it("breaks between the chains, and not at the target size", () => {
    const { edges } = chains(6);
    const pairs = edges.map((e): [number, number] => [Number(e.source.node.slice(1)), Number(e.target.node.slice(1))]);
    for (const s of rowGroups(32, pairs, 8, 0.1)) expect(s % 6).toBe(0);
  });

  it("gives one group to a row that is too short", () => {
    expect(rowGroups(0, [], 8, 1)).toEqual([]);
    expect(rowGroups(3, [], 8, 1)).toEqual([0]);
  });

  it("keeps the count of each leaf from half of the size to two times the size", () => {
    for (const [board, graph] of boards) {
      if (graph.nodes.length <= 8) continue;
      for (const s of allSections(lineGroups(graph))) if (s.children.length === 0) expect(s.nodes.length >= 4 && s.nodes.length <= 16, board).toBe(true);
    }
  });

  it("has neighbours on a grid next to each other on the curve", () => {
    const points: Point[] = Array.from({ length: 64 }, (_, i) => ({ x: i % 8, y: Math.floor(i / 8) }));
    const order = curveOrder(points);
    const steps = order.slice(1).map((i, k) => Math.abs(points[i]!.x - points[order[k]!]!.x) + Math.abs(points[i]!.y - points[order[k]!]!.y));
    expect(new Set(order).size).toBe(64);
    expect(steps.reduce((a, b) => a + b, 0) / steps.length).toBeLessThan(1.5);
  });
});
