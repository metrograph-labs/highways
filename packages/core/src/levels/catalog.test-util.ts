import { describe, expect, it } from "vitest";
import { nestingFaults } from "../bench/measures/levels.ts";
import { checkLevels } from "../bench/properties.ts";
import { CASES, nestedGridBoard } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import type { Graph } from "../model.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { catalogOperators } from "../strategies/unscreened.ts";

/** This function gives a board of the fixtures by its name. */
export const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);
/** The boards that each level strategy of the catalog runs on. */
export const boards: [string, Graph][] = [
  ["empty", { nodes: [], edges: [] }],
  ["tiny-uniform", fixture("tiny-uniform")],
  ["small-clustered", fixture("small-clustered")],
  ...CASES.map((c): [string, Graph] => [c.name, c.make()]),
  ["nested-grid", nestedGridBoard()],
];

/** This function adds the tests that each level strategy of the catalog has. */
export function testLevelStrategy(name: "frontier" | "ladder" | "simplify" | "medoid" | "anchor" | "gate" | "follow" | "repel" | "nudge" | "dividedLinks"): void {
  describe(`the level strategy ${name}`, () => {
    it("gives levels that nest, keep the hard rules and end with each node alone", () => {
      for (const [board, graph] of boards) {
        const { levels = [] } = sectionsRouter({ name, level: catalogOperators[name] }).route(graph);
        expect(checkLevels(graph, levels), board).toEqual([]);
        expect(nestingFaults(levels), board).toBe(0);
        expect(levels.map((l) => l.depth), board).toEqual(levels.map((_, i) => i));
        expect(levels.at(-1)!.items.map((i) => i.nodes.length), board).toEqual(graph.nodes.map(() => 1));
        // The strategies that change the links only keep the levels of `depths`, and these have two equal levels on a board with no node.
        if (graph.nodes.length > 0) for (let i = 1; i < levels.length; i++) expect(levels[i]!.items.length, board).toBeGreaterThan(levels[i - 1]!.items.length);
      }
    });
  });
}
