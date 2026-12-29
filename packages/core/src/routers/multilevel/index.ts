/**
 * The router strategy `multilevel` (RULE-058): the forces of `repel`, first on few long legs and then on more short legs.
 */
import { outerGraph, type Graph, type Result, type Route } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { keepRules, legsOf, relaxRoutes, simplify, type RelaxOptions } from "../physics.ts";
import { REPEL_SCHEMA } from "../repel/index.ts";
import { straightRouter } from "../straight.ts";

/** The options of the router `multilevel`. The forces are those of `repel`. */
export interface MultilevelOptions extends Omit<RelaxOptions, "iterations"> {
  /** The number of the levels of legs. Each level before the last has legs of the double length. With 1, the legs have one length. The default is 3. */
  readonly levels: number;
  /** The largest number of the steps of the forces at each level. The default is 15. */
  readonly rounds: number;
  /** The work limit: the largest number of moves of a point, over all steps and levels. The default is 4,000,000. */
  readonly moves: number;
}

/** The default options of the router `multilevel`. */
export const MULTILEVEL_DEFAULTS: Readonly<MultilevelOptions> = Object.freeze({
  levels: 3,
  rounds: 15,
  leg: 6,
  clearance: 8,
  boxPush: 1,
  gap: 6,
  edgePush: 0.5,
  spring: 0.5,
  moves: 4_000_000,
});

const { iterations: _, ...FORCES } = REPEL_SCHEMA;

/** The declarations of the options of the router `multilevel` (RULE-058). */
export const MULTILEVEL_SCHEMA: OptionSchema<MultilevelOptions> = {
  levels: { type: "integer", min: 1, max: 6, step: 1, marks: [1, 3, 5], default: 3, describe: "The number of the levels of legs." },
  rounds: { type: "integer", min: 0, max: 100, step: 5, marks: [5, 15, 30], default: 15, describe: "The largest number of the steps of the forces at each level." },
  ...FORCES,
  moves: { type: "integer", min: 0, max: 100_000_000, step: 10_000, marks: [1_000_000, 4_000_000], default: 4_000_000, describe: "The largest number of moves of a point, over all steps and levels." },
};

/** The largest distance in units of the board between a point of a route and the polyline of the forces. */
const SIMPLIFY = 0.25;

/** The result of `multilevelRoutes`: the routes, and the number of the moves of a point. */
export interface MultilevelResult {
  readonly routes: readonly Route[];
  readonly moves: number;
}

/**
 * This function relaxes the routes `start` with the forces of `relaxRoutes`, from coarse legs to fine legs (RULE-058). The ends of the routes stay.
 * The level `k` before the last has legs of the length `leg * 2^k`. Each level starts from the routes of the level before it.
 * A level takes fewer steps when `rounds` steps go over the limit `moves`. The limit counts points, so the result does not depend on the computer.
 * The forces of a point are a sum of floats, so the routes first get the order of their edge ids. Thus the order of the edges does not change one bit of the result.
 */
export function multilevelRoutes(graph: Graph, start: readonly Route[], options: Partial<MultilevelOptions> = {}): MultilevelResult {
  const { levels, rounds, moves, leg, ...forces } = { ...MULTILEVEL_DEFAULTS, ...options };
  let routes: readonly Route[] = [...start].sort((a, b) => (a.edge < b.edge ? -1 : a.edge > b.edge ? 1 : 0));
  let used = 0;
  for (let k = Math.max(1, Math.round(levels)) - 1; k >= 0; k--) {
    const length = leg * 2 ** k;
    const points = routes.reduce((n, r) => n + Math.max(0, legsOf(r.points, length) - 1), 0);
    const iterations = Math.min(Math.max(0, Math.round(rounds)), points > 0 ? Math.floor((moves - used) / points) : 0);
    // With no step, the coarse legs only lose the shape of the routes.
    if (iterations <= 0) continue;
    routes = relaxRoutes(graph, routes, { ...forces, leg: length, iterations }, "chord");
    used += iterations * points;
  }
  const byEdge = new Map(routes.map((r) => [r.edge, r] as const));
  return { routes: start.map((r) => byEdge.get(r.edge)!), moves: used };
}

/**
 * The router strategy `multilevel` (RULE-058). It is not a built-in router, so the benchmark and the default routes stay the same.
 * Each edge starts as the straight line of `straight`. A route that goes through a box gets the route of `corners` (`keepRules`).
 */
export const multilevelStrategy: Strategy<"router", MultilevelOptions> = defineStrategy({
  step: "router",
  name: "multilevel",
  describe: "The forces of `repel` move few long legs first, and then more short legs (RULE-058). A far part of a route moves in few steps, so the router does less work.",
  defaults: { ...MULTILEVEL_DEFAULTS },
  schema: MULTILEVEL_SCHEMA,
  maxNodes: 10_000,
  run: (input: Graph, o: Readonly<MultilevelOptions>): Result => {
    const graph = outerGraph(input);
    const relaxed = multilevelRoutes(graph, straightRouter.route(graph).routes, o).routes;
    const simple = relaxed.map((r) => ({ edge: r.edge, points: simplify(r.points, SIMPLIFY) }));
    return { routes: keepRules(graph, simple, relaxed).routes };
  },
});
