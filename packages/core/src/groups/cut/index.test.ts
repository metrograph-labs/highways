import { describe, expect, it } from "vitest";
import { sweepSections } from "../../bench/sections.ts";
import { checkLevels } from "../../bench/properties.ts";
import { nestingFaults } from "../../bench/measures/levels.ts";
import { center } from "../../geom.ts";
import { CASES, nestedGridBoard } from "../../cases.ts";
import { FIXTURES, makeFixture } from "../../fixtures.ts";
import type { Edge, Graph, Node } from "../../model.ts";
import { sectionsRouter } from "../../routers/sections.ts";
import { allSections, buildSections, checkSections, type Section } from "../../sections.ts";
import { groupStrategies } from "../../strategies/builtins.ts";
import type { Strategy } from "../../strategies/model.ts";
import { CUT_DEFAULTS, cutGroups, type CutOptions } from "./index.ts";

const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);
const boards: [string, Graph][] = [
  ["tiny-uniform", fixture("tiny-uniform")],
  ["small-clustered", fixture("small-clustered")],
  ...CASES.map((c): [string, Graph] => [c.name, c.make()]),
  ["nested-grid", nestedGridBoard()],
];

/** This function counts the edges with their ends in two different children of the root. */
function rootCut(graph: Graph, root: Section): number {
  const owner = new Map<string, number>();
  root.children.forEach((c, k) => {
    for (const i of c.nodes) owner.set(graph.nodes[i]!.id, k);
  });
  return graph.edges.filter((e) => owner.get(e.source.node) !== owner.get(e.target.node)).length;
}

/** A made-up board: two clusters of `n` boxes each, with a wide gap between them. Each cluster is a chain of links. */
function twoClusters(n: number): Graph {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  for (const [side, x0] of [
    ["a", 0],
    ["b", 600],
  ] as const) {
    for (let i = 0; i < n; i++) {
      nodes.push({ id: `${side}${i}`, box: { x: x0 + (i % 4) * 30, y: Math.floor(i / 4) * 30, w: 20, h: 20 } });
      if (i > 0) edges.push({ id: `${side}${i - 1}-${side}${i}`, source: { node: `${side}${i - 1}` }, target: { node: `${side}${i}` } });
    }
  }
  return { nodes, edges };
}

describe("the grouping rule cut", () => {
  const settings: CutOptions[] = [];
  for (const objective of ["ratio", "normalized", "sparsest"] as const) for (const fanout of [2, 4]) for (const guard of [true, false]) settings.push({ objective, fanout, guard });
  settings.push({ boxCost: 2 }, { refine: 3 }, { refine: 3, band: 4, guard: false }, { refine: 8, band: 2, boxCost: 1, fanout: 2, objective: "normalized" });

  it("gives a valid tree on each board, for each objective, fan-out and guard", () => {
    for (const [name, graph] of boards)
      for (const o of settings) {
        const tree = cutGroups(graph, o);
        expect(() => checkSections(tree, graph.nodes.length), `${name} ${JSON.stringify(o)}`).not.toThrow();
        for (const s of allSections(tree)) {
          expect(s.children.length === 0 || s.children.length >= 2).toBe(true);
          expect(s.children.length).toBeLessThanOrEqual(o.fanout ?? 4);
        }
      }
  });

  it("gives levels that nest and pass the hard rules of the levels in the router sections", () => {
    for (const [name, graph] of boards) {
      const result = sectionsRouter({ name: "cut", group: groupStrategies.cut }).route(graph);
      expect(checkLevels(graph, result.levels ?? []), name).toEqual([]);
      expect(nestingFaults(result.levels ?? []), name).toBe(0);
    }
  });

  it("cuts no more edges at the root than the quadtree when the guard is on", () => {
    for (const [name, graph] of boards) {
      const quad = rootCut(graph, buildSections(graph.nodes));
      expect(rootCut(graph, cutGroups(graph)), name).toBeLessThanOrEqual(quad);
    }
  });

  it("puts the line through the gap between two clusters, and cuts no edge there", () => {
    const graph = twoClusters(20);
    const tree = cutGroups(graph, { fanout: 2, guard: false });
    expect(rootCut(graph, tree)).toBe(0);
    expect(tree.children.map((c) => c.nodes.length)).toEqual([20, 20]);
  });

  it("keeps at least the share `balance` of the nodes in each part of a split", () => {
    const graph = fixture("small-clustered");
    for (const balance of [0.1, 0.25, 0.4]) {
      const tree = cutGroups(graph, { fanout: 2, guard: false, balance });
      for (const s of allSections(tree)) for (const c of s.children) expect(c.nodes.length).toBeGreaterThanOrEqual(Math.min(Math.ceil(balance * s.nodes.length), Math.floor(s.nodes.length / 2)));
    }
  });

  it("puts the line near the middle of the cell with a large pull", () => {
    // A row of evenly spaced boxes without links: each line cuts no edge, so the pull alone picks the line.
    const nodes: Node[] = Array.from({ length: 21 }, (_, i) => ({ id: `r${i}`, box: { x: i * 20, y: 0, w: 10, h: 10 } }));
    const tree = cutGroups({ nodes, edges: [] }, { fanout: 2, guard: false, pull: 4, cap: 1, maxDepth: 1 });
    const [a, b] = tree.children.map((c) => c.nodes.length);
    expect(Math.abs(a! - b!)).toBeLessThanOrEqual(1);
  });

  it("takes the line with the lowest cost of its edges and its boxes", () => {
    for (const name of ["tiny-uniform", "small-clustered"])
      for (const boxCost of [0, 0.5, 3]) {
        const graph = fixture(name);
        const n = graph.nodes.length;
        const costs = (["x", "y"] as const).flatMap((axis) => {
          const at = graph.nodes.map((v) => center(v.box)[axis]);
          const lines = [...new Set(at)].sort((a, b) => a - b);
          return lines.slice(1).map((v, k) => {
            const line = (lines[k]! + v) / 2;
            const low = new Set(graph.nodes.filter((_, i) => at[i]! < line).map((node) => node.id));
            const cut = graph.edges.filter((e) => low.has(e.source.node) !== low.has(e.target.node)).length;
            const boxes = graph.nodes.filter(({ box }) => box[axis] < line && line < box[axis] + (axis === "x" ? box.w : box.h)).length;
            const small = Math.min(low.size, n - low.size);
            return { cost: small >= Math.ceil(n / 4) ? (cut + boxCost * boxes) / small : Infinity, low };
          });
        });
        const lowest = Math.min(...costs.map((c) => c.cost));
        const children = cutGroups(graph, { fanout: 2, guard: false, pull: 0, maxDepth: 1, boxCost }).children;
        const low = children[0]!.nodes.map((i) => graph.nodes[i]!.id).sort();
        const found = costs.find((c) => c.low.size === low.length && low.every((id) => c.low.has(id)));
        expect(found!.cost, `${name} ${boxCost}`).toBeCloseTo(lowest, 9);
      }
  });

  it("puts no route of a level through an item when `boxCost` keeps the lines off the boxes", () => {
    // A line of the default goes through the boxes of one column of the grid: the centers of the column differ by the rounding alone.
    for (const [name, graph] of [
      ["grid-400", fixture("grid-400")],
      ["case-dense-groups", CASES.find((c) => c.name === "case-dense-groups")!.make()],
    ] as const) {
      const at = (groupOptions: CutOptions): { through: number; overlaps: number } => {
        const row = sweepSections(name, graph, [{ name: "cut", options: { group: groupStrategies.cut as Strategy<"group">, groupOptions } }]).at(-1)!;
        return { through: row.levelFaults.through, overlaps: row.overlaps };
      };
      const [plain, off] = [at({}), at({ boxCost: 1 })];
      expect(plain.through, name).toBeGreaterThan(0);
      expect(off.through, name).toBe(0);
      expect(off.overlaps, name).toBeLessThan(plain.overlaps);
    }
  });

  it("never cuts more edges with `refine`, keeps the balance and moves only the nodes near the line", () => {
    let saved = 0;
    for (const [name, graph] of boards)
      for (const objective of ["ratio", "normalized", "sparsest"] as const) {
        const o: CutOptions = { objective, fanout: 2, guard: false, maxDepth: 1 };
        const plain = cutGroups(graph, o);
        const n = graph.nodes.length;
        if (plain.children.length < 2) continue;
        let last = rootCut(graph, plain);
        for (const refine of [1, 2, 8]) {
          const tree = cutGroups(graph, { ...o, refine, band: 4 });
          const cut = rootCut(graph, tree);
          expect(cut, `${name} ${objective} ${refine}`).toBeLessThanOrEqual(rootCut(graph, plain));
          for (const c of tree.children) expect(c.nodes.length, name).toBeGreaterThanOrEqual(Math.ceil(n / 4));
          saved += last - cut;
          last = cut;
        }
        // No center is on the line, so a band of 0 holds no node.
        expect(cutGroups(graph, { ...o, refine: 8, band: 0 })).toEqual(plain);
      }
    expect(saved).toBeGreaterThan(0);
  });

  it("moves a node with `refine` that is on the wrong side of the line", () => {
    // Two cliques on the sides of a line. The last node of the left clique stands on the right side, next to the line.
    const at = [0, 20, 40, 60, 130, 110, 160, 180, 200, 220, 240];
    const nodes: Node[] = at.map((x, i) => ({ id: `n${i}`, box: { x, y: (i % 2) * 20, w: 10, h: 10 } }));
    const edges: Edge[] = [];
    for (const [from, to] of [
      [0, 5],
      [5, 11],
    ] as const)
      for (let a = from; a < to; a++) for (let b = a + 1; b < to; b++) edges.push({ id: `${a}-${b}`, source: { node: `n${a}` }, target: { node: `n${b}` } });
    const graph: Graph = { nodes, edges };
    const o: CutOptions = { fanout: 2, guard: false, maxDepth: 1 };
    expect(rootCut(graph, cutGroups(graph, o))).toBeGreaterThan(0);
    const tree = cutGroups(graph, { ...o, refine: 1, band: 4 });
    expect(rootCut(graph, tree)).toBe(0);
    expect(tree.children.map((c) => [...c.nodes].sort((a, b) => a - b))).toEqual([
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9, 10],
    ]);
  });

  it("works with no nodes, one node and boxes with one center, and gives the same tree twice", () => {
    expect(cutGroups({ nodes: [], edges: [] }).nodes).toEqual([]);
    const one = cutGroups({ nodes: [{ id: "a", box: { x: 0, y: 0, w: 10, h: 10 } }], edges: [] });
    expect(one.nodes).toEqual([0]);
    expect(one.children).toEqual([]);
    const same: Node[] = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, box: { x: 5, y: 5, w: 10, h: 10 } }));
    for (const o of settings) {
      const tree = cutGroups({ nodes: same, edges: [] }, o);
      expect(() => checkSections(tree, 12)).not.toThrow();
      expect(tree.children).toEqual([]);
    }
    const graph = fixture("small-clustered");
    expect(cutGroups(graph)).toEqual(cutGroups(graph));
  });

  it("is the strategy cut of the step group, with the declared defaults", () => {
    const graph = fixture("small-clustered");
    expect(groupStrategies.cut.defaults).toEqual(CUT_DEFAULTS);
    expect(groupStrategies.cut.run(graph)).toEqual(cutGroups(graph));
    expect(groupStrategies.cut.run(graph, { objective: "sparsest", fanout: 2 })).toEqual(cutGroups(graph, { objective: "sparsest", fanout: 2 }));
  });
});
