// The invariants of six operators of the catalog, on random boards and with random options.
// Each operator gives a route for each edge, goes through no box, keeps its input and gives the same bytes for the same input.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { termiteGroups, TERMITE_DEFAULTS } from "../groups/termites/index.ts";
import { checkPlan } from "../highways/model.ts";
import { highwayRouterStrategy } from "../highways/router.ts";
import type { Graph, Result } from "../model.ts";
import { angleCrossStrategy } from "../routers/index.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { allSections } from "../sections.ts";
import { checkOptions, groupStrategies, highwayStrategies, type Strategy, wholeStrategies } from "../strategies/index.ts";
import { checkProperties } from "./properties.ts";
import { randomBoard, randomOptions } from "./random-boards.test-util.ts";

/** The routes of a run, with the board that they are on. A strategy of the step `whole` gives its own board. */
interface Run {
  readonly graph: Graph;
  readonly result: Result;
}

/** One operator: its strategy, the options that stay fixed in the test, and its run. */
interface Operator {
  readonly strategy: Strategy;
  readonly fixed?: object;
  readonly run: (graph: Graph, options: object) => Run;
}

/** This function gives the operator of a highway strategy: its plan, a check of the plan, and then the routes of `follow`. */
function highway(name: "savings" | "current-corridors" | "grassfire"): Operator {
  const strategy = highwayStrategies[name] as unknown as Strategy<"highway">;
  return {
    strategy: strategy as unknown as Strategy,
    run: (graph, options) => {
      expect(checkPlan(graph, strategy.run({ graph }, options))).toEqual([]);
      return { graph, result: highwayRouterStrategy(strategy).run(graph, options) };
    },
  };
}

const angleCross = angleCrossStrategy as unknown as Strategy<"router">;
const layers = wholeStrategies.layers as unknown as Strategy<"whole">;

const OPERATORS: Readonly<Record<string, Operator>> = {
  savings: highway("savings"),
  "current-corridors": highway("current-corridors"),
  grassfire: highway("grassfire"),
  termites: {
    strategy: groupStrategies.termites as unknown as Strategy,
    run: (graph, options) => ({
      graph,
      result: sectionsRouter({ name: "sections-termites", group: groupStrategies.termites, groupOptions: { ...TERMITE_DEFAULTS, ...options } }).route(graph),
    }),
  },
  "angle-cross": { strategy: angleCross as unknown as Strategy, run: (graph, options) => ({ graph, result: angleCross.run(graph, options) }) },
  // The smallest number of settings keeps a run short.
  layers: { strategy: layers as unknown as Strategy, fixed: { settings: 3 }, run: (graph, options) => layers.run(graph, options) as Run },
};

describe.each(Object.entries(OPERATORS))("the invariants of %s", (name, { strategy, fixed, run }) => {
  const seed = seedOf(`wave-six/${name}`);
  const options = randomOptions(strategy.schema, fixed);

  it("gives each edge one route from box to box, and no route goes through a box", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(randomBoard, options, (graph, o) => {
        expect(checkOptions(strategy, o)).toEqual([]);
        const out = run(graph, o);
        expect(out.result.routes.map((r) => r.edge).sort()).toEqual(graph.edges.map((e) => e.id).sort());
        expect(out.result.routes.flatMap((r) => r.points).filter((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))).toEqual([]);
        expect(checkProperties(out.graph, out.result)).toEqual([]);
      }),
      { seed, numRuns: 25 },
    );
  });

  it("gives the same bytes for the same input, and does not change the input", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(randomBoard, options, (graph, o) => {
        const before = JSON.stringify(graph);
        const first = JSON.stringify(run(graph, o));
        expect(JSON.stringify(graph)).toBe(before);
        expect(JSON.stringify(run(JSON.parse(before) as Graph, { ...o }))).toBe(first);
      }),
      { seed: seed + 1, numRuns: 10 },
    );
  });
});

describe("the hubs of termites on random boards", () => {
  it("are in the cells of their sections, and the root holds each box one time", { timeout: 60_000 }, () => {
    let hubs = 0;
    fc.assert(
      fc.property(randomBoard, randomOptions(groupStrategies.termites.schema), (graph, o) => {
        const root = termiteGroups(graph, o);
        for (const { cell, hub } of allSections(root))
          if (hub) {
            hubs++;
            expect(hub.x >= cell.x && hub.x < cell.x + cell.w && hub.y >= cell.y && hub.y < cell.y + cell.h).toBe(true);
          }
        expect(root.nodes).toHaveLength(graph.nodes.length);
      }),
      { seed: seedOf("wave-six/hubs"), numRuns: 25 },
    );
    // With no hub on a board, the check above examines nothing.
    expect(hubs).toBeGreaterThan(0);
  });
});
