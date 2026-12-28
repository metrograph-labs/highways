import { describe, expect, it } from "vitest";
import type { Graph, Level } from "../../model.ts";
import { cornersRouter } from "../../routers/corners.ts";
import { buildSections } from "../../sections.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { LINK_NUDGE_DEFAULTS, LINK_NUDGE_SCHEMA, nudgeLevels } from "./index.ts";

testLevelStrategy("nudge");

const levelInput = (graph: Graph) => ({ graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes });
const input = levelInput(fixture("small-clustered"));
const base = depthLevels(input);

describe("the level strategy nudge (RULE-061)", () => {
  it("keeps the items, the ends of the links and the last level", () => {
    const levels = nudgeLevels(input);
    const ends = (list: readonly Level[]): unknown[] => list.map((l) => l.links.map((k) => [k.source, k.target, k.count, k.points[0], k.points.at(-1)]));
    expect(levels.map((l) => l.items)).toEqual(base.map((l) => l.items));
    expect(ends(levels)).toEqual(ends(base));
    expect(levels.at(-1)).toEqual(base.at(-1));
    expect(levels).not.toEqual(base);
  });

  it("gives the levels of depths over the work limit", () => {
    expect(nudgeLevels(input, { most: 0 })).toEqual(base);
  });

  it("is an operator of the catalog, and declares each option in its schema", () => {
    expect(catalogOperators.nudge.run(input)).toEqual(nudgeLevels(input));
    expect(checkOptions(catalogOperators.nudge, LINK_NUDGE_DEFAULTS)).toEqual([]);
    expect(Object.keys(LINK_NUDGE_SCHEMA).sort()).toEqual(Object.keys(LINK_NUDGE_DEFAULTS).sort());
  });
});
