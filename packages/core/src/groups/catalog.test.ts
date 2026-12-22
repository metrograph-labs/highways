import { describe, expect, it } from "vitest";
import { nestingFaults } from "../bench/measures/levels.ts";
import { checkLevels } from "../bench/properties.ts";
import { CASES, nestedGridBoard } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import type { Point } from "../geom.ts";
import type { Edge, Graph, Node } from "../model.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { allSections, checkSections } from "../sections.ts";
import { catalogOperators } from "../strategies/unscreened.ts";
import { equalRuns, foamEnergy, foamGroups, foamLabels } from "./foam/index.ts";
import { breakLines, curveOrder, lineGroups } from "./lines/index.ts";
import { sortingEnergy, sortLabels } from "./sorting/index.ts";

const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);
const boards: [string, Graph][] = [
  ["empty", { nodes: [], edges: [] }],
  ["tiny-uniform", fixture("tiny-uniform")],
  ["small-clustered", fixture("small-clustered")],
  ...CASES.map((c): [string, Graph] => [c.name, c.make()]),
  ["nested-grid", nestedGridBoard()],
];

/** A row of 32 boxes. Each block of `size` boxes is a chain of links. */
function chains(size: number): Graph {
  const nodes: Node[] = Array.from({ length: 32 }, (_, i) => ({ id: `n${i}`, box: { x: i * 30, y: 0, w: 20, h: 20 } }));
  const edges: Edge[] = nodes.flatMap((_, i) => (i % size === 0 ? [] : [{ id: `e${i}`, source: { node: `n${i - 1}` }, target: { node: `n${i}` } }]));
  return { nodes, edges };
}

/** This function gives the least cost of `breakLines` from each way to break the row. */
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

describe.each(["lines", "foam", "sorting"] as const)("the grouping rule %s", (name) => {
  const rule = catalogOperators[name];

  it("gives a valid tree on each board, and each split has 2 children or more", () => {
    for (const [board, graph] of boards) {
      const tree = rule.run(graph);
      expect(() => checkSections(tree, graph.nodes.length), board).not.toThrow();
      for (const s of allSections(tree)) expect(s.children.length, board).not.toBe(1);
      expect(rule.run(graph), board).toEqual(tree);
    }
  });

  it("gives levels that nest and keep the hard rules of the levels", () => {
    for (const [board, graph] of boards) {
      const { levels = [] } = sectionsRouter({ name, group: rule }).route(graph);
      expect(checkLevels(graph, levels), board).toEqual([]);
      expect(nestingFaults(levels), board).toBe(0);
    }
  });

  it("splits a pile of boxes at one point too", () => {
    const nodes: Node[] = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, box: { x: 0, y: 0, w: 10, h: 10 } }));
    const tree = rule.run({ nodes, edges: [] });
    expect(() => checkSections(tree, 40)).not.toThrow();
    for (const s of allSections(tree)) if (s.children.length === 0) expect(s.nodes.length).toBeLessThanOrEqual(16);
  });
});

describe("breakLines (WILD-008)", () => {
  it("has the cost of the best way to break the row", () => {
    const rows: [number, [number, number][]][] = [
      [9, []],
      [12, [[0, 1], [1, 2], [2, 3], [3, 4], [6, 7], [7, 8], [10, 11]]],
      [13, [[0, 12], [2, 3], [3, 4], [4, 5], [5, 6], [8, 9]]],
    ];
    for (const [count, edges] of rows)
      for (const target of [2, 4])
        for (const badness of [0.1, 1, 10]) {
          const starts = breakLines(count, edges, target, badness);
          expect(costOf(starts, count, edges, target, badness)).toBeCloseTo(bruteCost(count, edges, target, badness), 9);
        }
  });

  it("breaks between the chains, and not at the target size", () => {
    const { edges } = chains(6);
    const pairs = edges.map((e): [number, number] => [Number(e.source.node.slice(1)), Number(e.target.node.slice(1))]);
    for (const s of breakLines(32, pairs, 8, 0.1)) expect(s % 6).toBe(0);
  });

  it("gives one group to a row that is too short", () => {
    expect(breakLines(0, [], 8, 1)).toEqual([]);
    expect(breakLines(3, [], 8, 1)).toEqual([0]);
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

describe("foamLabels (NAT-033)", () => {
  const graph = fixture("small-clustered");
  const points = graph.nodes.map((n) => ({ x: n.box.x + n.box.w / 2, y: n.box.y + n.box.h / 2 }));

  it("keeps the counts equal and lowers the energy with each round", () => {
    for (const k of [2, 4, 8]) {
      let last = foamEnergy(points, equalRuns(points, k), k);
      const first = last;
      for (let rounds = 1; rounds <= 10; rounds++) {
        const label = foamLabels(points, k, rounds);
        const sizes = Array.from({ length: k }, (_, g) => label.filter((l) => l === g).length);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        const energy = foamEnergy(points, label, k);
        expect(energy).toBeLessThanOrEqual(last + 1e-6);
        last = energy;
      }
      if (k === 4) expect(last).toBeLessThan(first);
    }
  });

  it("splits a section into groups of equal counts", () => {
    const tree = foamGroups(graph, { k: 5 });
    const sizes = tree.children.map((c) => c.nodes.length);
    expect(sizes).toHaveLength(5);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
});

describe("sortLabels (NAT-039)", () => {
  const near = Array.from({ length: 11 }, (_, i): [number, number] => [i, i + 1]);
  const w = { adhesion: 1, edge: 1, size: 0.1 };

  it("sorts two mixed groups into two whole groups", () => {
    const start = [0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1];
    const label = sortLabels(start, near, [], 2, w, 20);
    expect(label).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
  });

  it("never makes the energy larger, and never makes a group empty", () => {
    const edges: [number, number][] = [[0, 11], [1, 10], [2, 9], [3, 8]];
    for (let seed = 0; seed < 50; seed++) {
      const start = Array.from({ length: 12 }, (_, i) => (i < 3 ? i : ((seed + 1) * (i + 7) * 31) % 3));
      let last = sortingEnergy(start, near, edges, 3, w);
      for (let sweeps = 1; sweeps <= 6; sweeps++) {
        const label = sortLabels(start, near, edges, 3, w, sweeps);
        expect(new Set(label).size).toBe(3);
        const energy = sortingEnergy(label, near, edges, 3, w);
        expect(energy).toBeLessThanOrEqual(last + 1e-9);
        last = energy;
      }
    }
  });

  it("keeps more edges inside the groups with a larger edge weight", () => {
    const graph = fixture("small-clustered");
    const cut = (edge: number): number => {
      const tree = catalogOperators.sorting.run(graph, { edge });
      const owner = new Map<string, number>();
      tree.children.forEach((c, k) => c.nodes.forEach((i) => owner.set(graph.nodes[i]!.id, k)));
      return graph.edges.filter((e) => owner.get(e.source.node) !== owner.get(e.target.node)).length;
    };
    expect(cut(2)).toBeLessThanOrEqual(cut(0));
  });
});
