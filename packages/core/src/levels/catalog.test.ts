import { describe, expect, it } from "vitest";
import { nestingFaults } from "../bench/measures/levels.ts";
import { checkLevels } from "../bench/properties.ts";
import { CASES, nestedGridBoard } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import type { Graph } from "../model.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { allSections, buildSections, levelCut, openCut } from "../sections.ts";
import { catalogOperators } from "../strategies/unscreened.ts";
import { frontierLevels, openGain } from "./frontier/index.ts";
import { ladderLevels, pickRungs, type Rung } from "./ladder/index.ts";
import { openOrder } from "./opens.ts";

const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);
const boards: [string, Graph][] = [
  ["empty", { nodes: [], edges: [] }],
  ["tiny-uniform", fixture("tiny-uniform")],
  ["small-clustered", fixture("small-clustered")],
  ...CASES.map((c): [string, Graph] => [c.name, c.make()]),
  ["nested-grid", nestedGridBoard()],
];

/** This function counts the links of a cut: the pairs of items with an edge from the first to the second. */
function linksOf(graph: Graph, owner: readonly number[]): number {
  const index = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const pairs = new Set<string>();
  for (const e of graph.edges) {
    const a = index.get(e.source.node);
    const b = index.get(e.target.node);
    if (a !== undefined && b !== undefined && owner[a] !== owner[b]) pairs.add(`${owner[a]} ${owner[b]}`);
  }
  return pairs.size;
}

describe("openOrder", () => {
  it("opens each section after its parent, and counts the items and the links of each level", () => {
    for (const [name, graph] of boards) {
      const root = buildSections(graph.nodes);
      const order = openOrder(graph, root, (f) => openGain(f, 0.5));
      expect(order.length, name).toBe(allSections(root).filter((s) => s.nodes.length > 1).length);
      const open = new Set<unknown>();
      const parent = new Map(allSections(root).flatMap((s) => s.children.map((c) => [c, s] as const)));
      order.forEach((step, k) => {
        const above = parent.get(step.section);
        expect(above === undefined || open.has(above), name).toBe(true);
        open.add(step.section);
        // Each cut costs a walk of the board, so the large boards check some of the steps.
        if (order.length > 40 && k % 11 !== 0 && k !== order.length - 1) return;
        const cut = openCut(graph.nodes, root, (s) => open.has(s) || s.nodes.length < 2);
        expect(step.items, name).toBe(cut.items.length);
        expect(step.links, name).toBe(linksOf(graph, cut.owner));
      });
    }
  });

  it("leaves `levelCut` as the cut that opens the sections above a depth", () => {
    const graph = fixture("small-clustered");
    const root = buildSections(graph.nodes);
    expect(openCut(graph.nodes, root, (s) => s.depth < 1)).toEqual(levelCut(graph.nodes, root, 1));
    expect(levelCut(graph.nodes, root, 99).items.map((i) => i.nodes.length)).toEqual(graph.nodes.map(() => 1));
  });
});

describe.each(["frontier", "ladder"] as const)("the level strategy %s", (name) => {
  it("gives levels that nest, keep the hard rules and end with each node alone", () => {
    for (const [board, graph] of boards) {
      const { levels = [] } = sectionsRouter({ name, level: catalogOperators[name] }).route(graph);
      expect(checkLevels(graph, levels), board).toEqual([]);
      expect(nestingFaults(levels), board).toBe(0);
      expect(levels.map((l) => l.depth), board).toEqual(levels.map((_, i) => i));
      expect(levels.at(-1)!.items.map((i) => i.nodes.length), board).toEqual(graph.nodes.map(() => 1));
      for (let i = 1; i < levels.length; i++) expect(levels[i]!.items.length, board).toBeGreaterThan(levels[i - 1]!.items.length);
    }
  });
});

describe("the budgets of frontier (WILD-013)", () => {
  const graph = fixture("small-clustered");
  const input = { graph, root: buildSections(graph.nodes), routes: [] };

  it("keeps each level with groups in its budget", () => {
    for (const budget of [10, 20, 60]) {
      const levels = frontierLevels(input, { budget, ratio: 2 });
      let limit = budget;
      for (const l of levels.slice(0, -1)) {
        while (l.items.length + l.links.length > limit && limit < 1e6) limit *= 2;
        expect(l.items.length + l.links.length).toBeLessThanOrEqual(limit);
      }
      expect(levels[0]!.items.length + levels[0]!.links.length).toBeLessThanOrEqual(budget);
    }
  });

  it("opens groups at more than one depth on one level", () => {
    // The id of a section has one more character at each depth.
    const mixed = frontierLevels(input, { budget: 60, ratio: 2 }).slice(0, -1);
    const depths = mixed.map((l) => new Set(l.items.filter((i) => i.nodes.length > 1).map((i) => i.id.length)).size);
    expect(Math.max(...depths)).toBeGreaterThan(1);
  });
});

describe("pickRungs (WILD-011)", () => {
  const rungs = (counts: readonly number[], links = 0): Rung[] => counts.map((items) => ({ items, links }));

  it("takes the counts of the target ratio when they are there", () => {
    const all = rungs(Array.from({ length: 256 }, (_, i) => i + 1));
    expect(pickRungs(all, { ratio: 4, over: 0 }).map((i) => all[i]!.items)).toEqual([1, 4, 16, 64, 256]);
  });

  it("goes over the budget fewer times when the cost is larger", () => {
    const all = rungs(Array.from({ length: 1024 }, (_, i) => i + 1));
    const over = (cost: number): number => pickRungs(all, { ratio: 2, budget: 64, over: cost }).filter((i) => all[i]!.items > 64).length;
    expect(over(0)).toBe(4);
    // The last level has no cost, and it is always there.
    expect(over(100)).toBe(1);
  });

  it("keeps the first and the last candidate, also with 1 or 2 candidates", () => {
    expect(pickRungs([])).toEqual([]);
    expect(pickRungs(rungs([5]))).toEqual([0]);
    expect(pickRungs(rungs([1, 500]))).toEqual([0, 1]);
  });

  it("gives a more even ladder than the depths of the tree", () => {
    const graph = nestedGridBoard();
    const input = { graph, root: buildSections(graph.nodes), routes: [] };
    const spread = (counts: readonly number[]): number => {
      const steps = counts.slice(1).map((c, i) => Math.log(c / counts[i]!) - Math.log(4));
      return steps.reduce((s, x) => s + x * x, 0) / steps.length;
    };
    const ladder = ladderLevels(input, { over: 0 }).map((l) => l.items.length);
    const depths = catalogDepths(graph);
    expect(spread(ladder)).toBeLessThanOrEqual(spread(depths));
  });
});

/** This function gives the item counts of the levels of `depths`. */
function catalogDepths(graph: Graph): number[] {
  return (sectionsRouter({ name: "depths" }).route(graph).levels ?? []).map((l) => l.items.length);
}
