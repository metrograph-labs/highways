/**
 * The router strategy `energy` (RULE-023): the bends of `shared` move down one energy. No step can take a route into a box or over another route.
 */
import type { Graph, Result } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { ADAM_DEFAULTS } from "../adam/index.ts";
import type { Rule, RuleSet } from "../rules/language.ts";
import { solveRules } from "../rules/solver.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";

/** The options of the router `energy`. */
export interface EnergyOptions {
  /** The number of steps. The value 0 keeps the routes of `shared`. The default is 30. */
  readonly steps: number;
  /** The first step size, in units of `clearance`. It falls to a tenth of it at the last step. The default is 0.5. */
  readonly eta: number;
  /** The distance in units of the board below which a box or a leg of another route pushes. The default is 8. */
  readonly clearance: number;
  /** The weight of the length: each leg pulls its two bends together. The value 0 turns the term off. The default is 1. */
  readonly pull: number;
  /** The weight of the push between the legs of two routes. The value 0 turns the term off. The default is 1. */
  readonly apart: number;
  /** The weight of the barrier at the sides of the boxes. The value 0 turns the term off. The default is 1. */
  readonly barrier: number;
  /** The weight of the turn of each crossing toward a right angle. The value 0 turns the term off. The default is 1. */
  readonly angle: number;
  /** The spread of a step along its route (RULE-026), as in the motion planner CHOMP. The value 0 moves each bend alone. The default is 0. */
  readonly spread: number;
  /** The weight of the ink of the drawn image: the ink over a cap, and the ink over the boxes (RULE-027). The value 0 turns the term off. The default is 0. */
  readonly ink: number;
  /** The weight of the direction clutter of the drawn image (RULE-029): near legs then turn parallel. The value 0 turns the term off. The default is 0. */
  readonly clutter: number;
  /** The number of zoom levels of the drawn image (RULE-031). The options `ink` and `clutter` read it. The default is 1. */
  readonly levels: number;
}

/** The default options of the router `energy`. On `screen-v1`, 60 steps with the step size 0.3 give only 1% less turn. */
export const ENERGY_DEFAULTS: Readonly<EnergyOptions> = Object.freeze({ steps: 30, eta: 0.5, clearance: 8, pull: 1, apart: 1, barrier: 1, angle: 1, spread: 0, ink: 0, clutter: 0, levels: 1 });

/** The declarations of the options of the router `energy` (RULE-023). */
export const ENERGY_SCHEMA: OptionSchema<EnergyOptions> = {
  steps: { type: "integer", min: 0, max: 400, step: 10, marks: [15, 30, 100], default: 30, describe: "The number of steps." },
  eta: { type: "number", min: 0.01, max: 1, step: 0.01, marks: [0.1, 0.5, 1], default: 0.5, describe: "The first step size, in units of the clearance." },
  clearance: { type: "number", min: 4, max: 32, step: 1, marks: [4, 8, 16], default: 8, describe: "The distance below which a box or a leg of another route pushes." },
  pull: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the length." },
  apart: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the push between two routes." },
  barrier: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the barrier at the sides of the boxes." },
  angle: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the turn of each crossing toward a right angle." },
  spread: { type: "number", min: 0, max: 32, step: 1, marks: [0, 4, 16], default: 0, describe: "The spread of a step along its route (RULE-026). The value 0 moves each bend alone." },
  ink: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 0, describe: "The weight of the ink of the drawn image, over a cap and over the boxes (RULE-027)." },
  clutter: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 0.5, 2], default: 0, describe: "The weight of the direction clutter of the drawn image (RULE-029)." },
  levels: { type: "integer", min: 1, max: 4, step: 1, marks: [1, 2, 3], default: 1, describe: "The number of zoom levels of the drawn image (RULE-031). Only `ink` and `clutter` read it." },
};

/** This function gives the rule file of the router `energy`. A term with the weight 0 is not in the file. */
export function energyRules({ pull, apart, barrier, angle, ink = 0, clutter = 0, levels = 1 }: Pick<EnergyOptions, "pull" | "apart" | "barrier" | "angle"> & Partial<Pick<EnergyOptions, "ink" | "clutter" | "levels">>): RuleSet {
  const rules: readonly Rule[] = [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free", term: "spring", weight: pull },
    { select: "free-pairs", term: "gap", weight: apart },
    { select: "free-boxes", term: "barrier", weight: barrier },
    { select: "free-crossings", term: "angle", weight: angle },
    { select: "free-image", term: "image", weight: ink + clutter > 0 ? 1 : 0, image: { density: ink, boxInk: ink, clutter, levels } },
  ];
  return { variable: "bends", guard: "moves", rules: rules.filter((r) => r.weight > 0) };
}

/**
 * This function moves the bends of the routes of `result` down the energy of `energyRules`. The ends of the routes and the trunks stay, and a shared way stays shared.
 * The barrier grows fast near the side of a box, and its slope has a limit there. The guard `moves` keeps the bends out of the boxes: it makes each step so short that no bend meets a leg or a box.
 * So the output has the crossings of the input at each step, and no route goes back.
 */
export function energyRoutes(input: Graph, result: Result, options: Partial<EnergyOptions> = {}): Result {
  const o = { ...ENERGY_DEFAULTS, ...options };
  if (o.steps === 0) return result;
  const method = o.spread > 0 ? ({ descent: "covariant", smooth: o.spread } as const) : ({ descent: "gradient" } as const);
  return solveRules(input, result, energyRules(o), { ...ADAM_DEFAULTS, steps: o.steps, eta: o.eta, clearance: o.clearance, ...method });
}

const base = sharedRouter({ name: "energy", rule: byCollection });

/** The router strategy `energy` (RULE-023), with the rule `byCollection` of `shared`. It is not a built-in router, so no default changes. */
export const energyStrategy: Strategy<"router", EnergyOptions> = defineStrategy({
  step: "router",
  name: "energy",
  describe: "An energy with a barrier at the boxes (RULE-023). The bends of `shared` move down it together, and each step keeps each crossing and each side of a box.",
  defaults: { ...ENERGY_DEFAULTS },
  schema: ENERGY_SCHEMA,
  maxNodes: 10_000,
  run: (graph: Graph, o: Readonly<EnergyOptions>): Result => energyRoutes(graph, base.route(graph), o),
});
