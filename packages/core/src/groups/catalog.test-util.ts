import { describe, expect, it } from "vitest";
import { nestingFaults } from "../bench/measures/levels.ts";
import { checkLevels } from "../bench/properties.ts";
import { CASES, nestedGridBoard } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import type { Graph, Node } from "../model.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { allSections, checkSections } from "../sections.ts";
import { catalogOperators } from "../strategies/unscreened.ts";

/** This function gives a board of the fixtures by its name. */
export const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);
/** The boards that each grouping rule of the catalog runs on. */
export const boards: [string, Graph][] = [
  ["empty", { nodes: [], edges: [] }],
  ["tiny-uniform", fixture("tiny-uniform")],
  ["small-clustered", fixture("small-clustered")],
  ...CASES.map((c): [string, Graph] => [c.name, c.make()]),
  ["nested-grid", nestedGridBoard()],
];

/** This function adds the tests that each grouping rule of the catalog has. */
export function testGroupRule(name: "lines" | "foam" | "sorting" | "vote" | "corridors" | "cracks" | "spots" | "incumbent"): void {
  // The levels of a merge tree are cuts of the whole tree, so a group that does not split at a level gives one child.
  const merged = name === "vote" || name === "corridors";
  describe(`the grouping rule ${name}`, () => {
    const rule = catalogOperators[name];

    it("gives a valid tree on each board, and the same tree again", () => {
      for (const [board, graph] of boards) {
        const tree = rule.run(graph);
        expect(() => checkSections(tree, graph.nodes.length), board).not.toThrow();
        if (!merged) for (const s of allSections(tree)) expect(s.children.length, board).not.toBe(1);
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
}
