/**
 * The router strategy `xpbd` (RULE-022): the bends of `shared` go to the place where each rule holds, one rule at a time.
 */
import type { Graph, Result } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { ADAM_DEFAULTS } from "../adam/index.ts";
import type { Rule, RuleSet } from "../rules/language.ts";
import { solveRules } from "../rules/solver.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";

/** The options of the router `xpbd`. */
export interface XpbdOptions {
  /** The number of passes over the rules. The value 0 keeps the routes of `shared`. The default is 15. */
  readonly steps: number;
  /** The distance in units of the board that each leg keeps from a box, if the other rules let it. The rule is hard: it has no compliance. The default is 8. */
  readonly clearance: number;
  /** The weight of the length: each leg pulls its two bends together. The value 0 turns the rule off. The default is 1. */
  readonly pull: number;
  /** The weight of the gap `clearance` between the legs of two routes. The value 0 turns the rule off. The default is 1. */
  readonly apart: number;
  /** The least gap in units of the board between the legs of two routes, with no compliance (RULE-009). The limits of a step win over it, so a smaller gap can stay. The value 0 turns the rule off. The default is 0. */
  readonly least: number;
}

/** The default options of the router `xpbd`. On `screen-v1`, 30 passes give the same turn, more detours and more time. */
export const XPBD_DEFAULTS: Readonly<XpbdOptions> = Object.freeze({ steps: 15, clearance: 8, pull: 1, apart: 1, least: 0 });

/** The declarations of the options of the router `xpbd` (RULE-022). */
export const XPBD_SCHEMA: OptionSchema<XpbdOptions> = {
  steps: { type: "integer", min: 0, max: 200, step: 5, marks: [5, 15, 50], default: 15, describe: "The number of passes over the rules." },
  clearance: { type: "number", min: 4, max: 32, step: 1, marks: [4, 8, 16], default: 8, describe: "The distance that each leg keeps from a box." },
  pull: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the length." },
  apart: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the gap between two routes." },
  least: { type: "number", min: 0, max: 16, step: 1, marks: [0, 4, 8], default: 0, describe: "The least gap between two routes, with no compliance (RULE-009). A smaller gap can stay." },
};

/** This function gives the rule file of the router `xpbd`. The hard rules are last, so each pass ends with them. */
export function xpbdRules({ clearance, pull, apart, least }: Pick<XpbdOptions, "clearance" | "pull" | "apart" | "least">): RuleSet {
  const soft: readonly Rule[] = [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free", term: "spring", weight: pull },
    { select: "free-pairs", term: "gap", weight: apart },
  ];
  const hard: readonly Rule[] = [
    ...(least > 0 ? [{ select: "free-pairs", term: "gap", weight: 1, distance: least, hard: true } as const] : []),
    { select: "free-boxes", term: "gap", weight: 4, distance: clearance, hard: true },
  ];
  return { variable: "bends", guard: "moves", rules: [...soft.filter((r) => r.weight > 0), ...hard] };
}

/**
 * This function moves the bends of the routes of `result` by the projection of the rules of `xpbdRules`. The ends of the routes and the trunks stay, and a shared way stays shared.
 * The method has no step size, so a few passes are sufficient. The guard `moves` shortens each pass, so the output has the crossings of the input.
 */
export function xpbdRoutes(input: Graph, result: Result, options: Partial<XpbdOptions> = {}): Result {
  const o = { ...XPBD_DEFAULTS, ...options };
  if (o.steps === 0) return result;
  return solveRules(input, result, xpbdRules(o), { ...ADAM_DEFAULTS, steps: o.steps, clearance: o.clearance, descent: "projection" });
}

const base = sharedRouter({ name: "xpbd", rule: byCollection });

/** The router strategy `xpbd` (RULE-022), with the rule `byCollection` of `shared`. It is not a built-in router, so no default changes. */
export const xpbdStrategy: Strategy<"router", XpbdOptions> = defineStrategy({
  step: "router",
  name: "xpbd",
  describe: "Position-based dynamics (RULE-022). The bends of `shared` go to the place where each rule holds, one rule at a time, and the gap to the boxes is a hard rule.",
  defaults: { ...XPBD_DEFAULTS },
  schema: XPBD_SCHEMA,
  maxNodes: 10_000,
  run: (graph: Graph, o: Readonly<XpbdOptions>): Result => xpbdRoutes(graph, base.route(graph), o),
});
