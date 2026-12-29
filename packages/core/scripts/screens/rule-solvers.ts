// The routers of the screen of the solvers of the rule files: the guard `moves` (RULE-011), the projection (RULE-022), the barrier (RULE-023), the step that spreads along the route (RULE-026) and the least gap with no compliance (RULE-009).
// Start: `pnpm screen --step router --strategy shared --module scripts/screens/rule-solvers.ts`. The baseline is `shared`. The module `rules.ts` has the rows `rules-elastic` and `rules-repulsion`, which the keep rules of RULE-011 and RULE-022 read.
import { ENERGY_SETTINGS } from "../image-read.ts";
import type { Graph, Result } from "../../src/model.ts";
import { ELASTIC_RULES, REPULSION_RULES, rulesRouter, type RuleSet } from "../../src/routers/rules/index.ts";
import { byCollection } from "../../src/routers/trunks.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";
import { catalogOperators } from "../../src/strategies/unscreened.ts";

/** This function makes a router strategy with the name `name` from the rule file `rules`, with the guard `moves`. */
function limited(name: string, describe: string, rules: RuleSet): Strategy<"router", object> {
  const run = (graph: Graph): Result => rulesRouter({ name, rule: byCollection, rules: { ...rules, guard: "moves" } }).route(graph);
  return defineStrategy({ step: "router", name, describe, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

/** This function makes a router strategy with the name `name` from the strategy `base` and some options. */
function option<O extends object>(base: Strategy<"router", O>, name: string, options: Partial<O>): Strategy<"router", object> {
  const run = (graph: Graph): Result => base.run(graph, { ...base.defaults, ...options });
  return defineStrategy({ step: "router", name, describe: `The router \`${base.name}\` with ${JSON.stringify(options)}.`, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

// The elastic band with a limit on each step, so no route goes back (RULE-011). The keep rule compares it with `rules-elastic`.
export const rulesMoves = limited("rules-moves", "The rule file of the elastic band with the guard `moves`: no step takes a point over a leg or into a box.", { ...ELASTIC_RULES, variable: "points" });

// The repulsion with the same guard (RULE-011). The keep rule compares it with `rules-repulsion`, which moves legs too.
export const rulesMovesRepulsion = limited("rules-moves-repulsion", "The rule file of the repulsion with the guard `moves`, on legs.", REPULSION_RULES);

// The energy with a barrier at the boxes (RULE-023), and the same energy with a step that spreads along the route (RULE-026).
export const energy = catalogOperators.energy;
export const energySpread = option(energy, "energy-spread", { spread: 4 });

// The energy with the losses of the drawn image: the ink (RULE-027), the direction clutter (RULE-029) and the ink over three zoom levels (RULE-031). The keep rules read them beside the rows of `image.ts`.
export const energyInk = option(energy, "energy-ink", ENERGY_SETTINGS["energy-ink"]!.options);
export const energyClutter = option(energy, "energy-clutter", ENERGY_SETTINGS["energy-clutter"]!.options);
export const energyZoom = option(energy, "energy-zoom", ENERGY_SETTINGS["energy-zoom"]!.options);

// The projection of the rules (RULE-022), and the same with a least gap between two routes that has no compliance (RULE-009).
export const xpbd = catalogOperators.xpbd;
export const xpbdLeast = option(xpbd, "xpbd-least", { least: 4 });
