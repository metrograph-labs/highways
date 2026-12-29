import { describe, expect, it } from "vitest";
import { routeSeparation } from "../../bench/measures/lanes.ts";
import type { Level } from "../../model.ts";
import { cornersRouter } from "../../routers/corners.ts";
import { buildSections } from "../../sections.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { LINK_REPEL_DEFAULTS, LINK_REPEL_SCHEMA, repelLevels } from "./index.ts";

testLevelStrategy("repel");

const graph = fixture("small-clustered");
const input = { graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes };
const base = depthLevels(input);

/** This function gives the sum of R12 over the links of the levels but the last: the share of the ink that is too near a parallel link. */
const tight = (levels: readonly Level[]): number => levels.slice(0, -1).reduce((sum, l) => sum + routeSeparation(l.links.map((k, i) => ({ edge: String(i), points: k.points }))), 0);

describe("the level strategy repel (RULE-060)", () => {
  it("puts space between the parallel links, and less space with a weaker push", () => {
    const before = tight(base);
    const after = tight(repelLevels(input));
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(0.9 * before);
    expect(after).toBeLessThan(tight(repelLevels(input, { edgePush: 0 })));
  });

  it("keeps the items, the ends of the links and the last level", () => {
    const levels = repelLevels(input);
    const ends = (list: readonly Level[]): unknown[] => list.map((l) => l.links.map((k) => [k.source, k.target, k.count, k.points[0], k.points.at(-1)]));
    expect(levels.map((l) => l.items)).toEqual(base.map((l) => l.items));
    expect(ends(levels)).toEqual(ends(base));
    expect(levels.at(-1)).toEqual(base.at(-1));
    expect(levels).not.toEqual(base);
  });

  it("gives the levels of depths with no step, or with the work limit 0", () => {
    expect(repelLevels(input, { iterations: 0 })).toEqual(base);
    expect(repelLevels(input, { moves: 0 })).toEqual(base);
  });

  it("is an operator of the catalog, and declares each option in its schema", () => {
    expect(catalogOperators.repel.run(input)).toEqual(repelLevels(input));
    expect(checkOptions(catalogOperators.repel, LINK_REPEL_DEFAULTS)).toEqual([]);
    expect(Object.keys(LINK_REPEL_SCHEMA).sort()).toEqual(Object.keys(LINK_REPEL_DEFAULTS).sort());
  });
});
