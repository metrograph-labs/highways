import { describe, expect, it } from "vitest";
import { checkLevels } from "../bench/properties.ts";
import { nestingFaults } from "../bench/measures/levels.ts";
import { CASES, nestedGridBoard } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import type { Graph, Node } from "../model.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { checkSections, levelCut } from "../sections.ts";
import { groupStrategies } from "../strategies/builtins.ts";
import type { Strategy } from "../strategies/model.ts";
import { listBounds, mergedSections } from "./merge.ts";

const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);
const boards: [string, Graph][] = [
  ["tiny-uniform", fixture("tiny-uniform")],
  ["small-clustered", fixture("small-clustered")],
  ...CASES.map((c): [string, Graph] => [c.name, c.make()]),
  ["nested-grid", nestedGridBoard()],
];

/** This function gives a made-up board of `n` boxes in one row. */
const row = (n: number, step = 20): Node[] => Array.from({ length: n }, (_, i) => ({ id: `b${i}`, box: { x: i * step, y: 0, w: 10, h: 10 } }));

/** The rules that merge groups, with the settings that this file examines. */
const RULES: readonly { readonly rule: Strategy<"group">; readonly settings: readonly object[] }[] = [
  { rule: groupStrategies.agglomerative as Strategy<"group">, settings: [{}, { linkage: "average" }, { linkage: "single", ratio: 2 }, { linkage: "complete", neighbours: 6 }, { alpha: 0.5 }] },
  { rule: groupStrategies.leiden as Strategy<"group">, settings: [{}, { spatial: 0 }, { spatial: 1, neighbours: 0 }, { resolution: 4, contiguous: false }, { runs: 4, seed: 7 }] },
  { rule: groupStrategies.pack as Strategy<"group">, settings: [{}, { order: "hilbert" }, { leaf: 4, fanout: 2 }, { leaf: 16, fanout: 16, fill: 0.5 }] },
];

describe("the tree of merged groups", () => {
  it("gives each partition one depth, and each group the box of its nodes", () => {
    const nodes = row(6);
    const tree = mergedSections(nodes, [
      [0, 0, 0, 0, 1, 1],
      [0, 0, 2, 2, 1, 1],
    ]);
    expect(() => checkSections(tree, 6)).not.toThrow();
    expect(tree.children.map((c) => [c.id, c.nodes])).toEqual([
      ["s.0", [0, 1, 2, 3]],
      ["s.1", [4, 5]],
    ]);
    // The second group does not split, so it has one child. Thus the level 2 holds the three groups of the second partition.
    expect(tree.children[1]!.children.map((c) => c.id)).toEqual(["s.1.0"]);
    expect(levelCut(nodes, tree, 2).items.map((i) => i.nodes.length)).toEqual([2, 2, 2]);
    expect(tree.children[1]!.cell).toEqual({ x: 80, y: 0, w: 30, h: 10 });
  });

  it("gives different ids to more than 10 children, and makes a node alone a leaf", () => {
    const tree = mergedSections(row(121), [Array.from({ length: 121 }, (_, i) => Math.floor(i / 11)), Array.from({ length: 121 }, (_, i) => i)]);
    expect(() => checkSections(tree, 121)).not.toThrow();
    expect(tree.children).toHaveLength(11);
    const alone = mergedSections(row(2), [
      [0, 1],
      [0, 1],
    ]);
    expect(alone.children.map((c) => c.children)).toEqual([[], []]);
    expect(listBounds([], [])).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});

describe.each(RULES.map((r) => [r.rule.name, r] as const))("the hard rules of the grouping rule %s", (name, { rule, settings }) => {
  it("gives a valid tree on each board and for each setting", () => {
    for (const [board, graph] of boards) for (const o of settings) expect(() => checkSections(rule.run(graph, o), graph.nodes.length), `${board} ${JSON.stringify(o)}`).not.toThrow();
  });

  it("gives levels that nest and pass the hard rules of the levels in the router sections", () => {
    for (const [board, graph] of boards) {
      const levels = sectionsRouter({ name, group: rule }).route(graph).levels ?? [];
      expect(checkLevels(graph, levels), board).toEqual([]);
      expect(nestingFaults(levels), board).toBe(0);
    }
  });

  it("works with no nodes, one node and boxes with one center, and gives the same tree twice", () => {
    for (const o of settings) {
      expect(rule.run({ nodes: [], edges: [] }, o)).toMatchObject({ nodes: [], children: [] });
      expect(rule.run({ nodes: row(1), edges: [] }, o)).toMatchObject({ nodes: [0], children: [] });
      expect(() => checkSections(rule.run({ nodes: row(40, 0), edges: [] }, o), 40)).not.toThrow();
      expect(rule.run(boards[1]![1], o)).toEqual(rule.run(boards[1]![1], o));
    }
  });
});
