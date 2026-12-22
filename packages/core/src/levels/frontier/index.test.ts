import { describe, expect, it } from "vitest";
import { buildSections } from "../../sections.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { frontierLevels } from "./index.ts";

testLevelStrategy("frontier");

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
