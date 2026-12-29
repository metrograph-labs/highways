import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import type { Graph } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { legsOf, relaxRoutes } from "../physics.ts";
import { REPEL_DEFAULTS } from "../repel/index.ts";
import { straightRouter } from "../straight.ts";
import { MULTILEVEL_DEFAULTS, MULTILEVEL_SCHEMA, multilevelRoutes, multilevelStrategy } from "./index.ts";

/** Two far nodes with a third node on the straight line between them. */
const blocked: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 40, h: 20 } },
    { id: "m", box: { x: 380, y: -36, w: 40, h: 80 } },
    { id: "b", box: { x: 760, y: 0, w: 40, h: 20 } },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};
const start = straightRouter.route(blocked).routes;

describe("the router multilevel (RULE-058)", () => {
  it("gives the same routes each time, with no break of a hard rule", { timeout: 30_000 }, () => {
    for (const graph of [hub, clustered, blocked]) {
      const first = multilevelStrategy.run(graph, { ...MULTILEVEL_DEFAULTS });
      expect(multilevelStrategy.run(graph, { ...MULTILEVEL_DEFAULTS })).toEqual(first);
      expect(first.routes).toHaveLength(graph.edges.length);
      expect(checkProperties(graph, first, 1_000_000)).toEqual([]);
    }
  });

  it("gives the routes of one relaxation with one level", () => {
    const { iterations: _, ...forces } = REPEL_DEFAULTS;
    const one = multilevelRoutes(blocked, start, { ...forces, levels: 1, rounds: 20, moves: 1e9 });
    expect(one.routes).toEqual(relaxRoutes(blocked, start, { ...forces, iterations: 20 }, "chord"));
  });

  it("goes farther from the straight line with coarse legs first, for fewer moves of a point", () => {
    const far = (levels: number, rounds: number): { far: number; moves: number } => {
      const { routes, moves } = multilevelRoutes(blocked, start, { levels, rounds });
      const y0 = start[0]!.points[0]!.y;
      return { far: Math.max(...routes[0]!.points.map((p) => Math.abs(p.y - y0))), moves };
    };
    const fine = far(1, 30);
    const coarse = far(3, 15);
    expect(coarse.moves).toBeLessThan(fine.moves);
    expect(coarse.far).toBeGreaterThan(fine.far);
  });

  it("stops at the work limit, and gives the start with the limit 0", () => {
    const points = legsOf(start[0]!.points, MULTILEVEL_DEFAULTS.leg) - 1;
    const full = multilevelRoutes(blocked, start).moves;
    for (const moves of [points, 5 * points, full - 1]) {
      const used = multilevelRoutes(blocked, start, { moves }).moves;
      expect(used).toBeGreaterThan(0);
      expect(used).toBeLessThanOrEqual(moves);
    }
    expect(multilevelRoutes(blocked, start, { moves: 0 })).toEqual({ routes: start, moves: 0 });
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(multilevelStrategy, MULTILEVEL_DEFAULTS)).toEqual([]);
    expect(Object.keys(MULTILEVEL_SCHEMA).sort()).toEqual(Object.keys(MULTILEVEL_DEFAULTS).sort());
  });
});
