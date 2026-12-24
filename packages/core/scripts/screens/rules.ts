// The routers of the screen of the rule files (RULE-036): the crossing torque (RULE-049), the image loss as a term (RULE-027), the energy with the image, the repulsion (RULE-003) and the magnetic field (RULE-004).
// Start: `pnpm screen --step router --strategy shared --module scripts/screens/rules.ts`. The baseline is `shared`.
import type { Graph, Result } from "../../src/model.ts";
import { ENERGY_RULES, IMAGE_RULES, MAGNETIC_RULES, REPULSION_RULES, rulesRouter, TORQUE_RULES, type RuleSet } from "../../src/routers/rules/index.ts";
import { byCollection } from "../../src/routers/trunks.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";

/** This function makes a router strategy with the name `name` from the rule file `rules`. */
function ruleFile(name: string, describe: string, rules: RuleSet): Strategy<"router", object> {
  const run = (graph: Graph): Result => rulesRouter({ name, rule: byCollection, rules }).route(graph);
  return defineStrategy({ step: "router", name, describe, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

// Each crossing turns the free points next to it toward a right angle (RULE-049).
export const rulesTorque = ruleFile("rules-torque", "The rule file of the crossing torque: a hold, the gap to the boxes and the angle at each crossing.", TORQUE_RULES);

// The loss of the drawn image as a term of the solver (RULE-027).
export const rulesImage = ruleFile("rules-image", "The rule file of the image: a hold and the ink over a cap and over the boxes.", IMAGE_RULES);

// The push between the legs of different routes, with a cutoff (RULE-003).
export const rulesRepulsion = ruleFile("rules-repulsion", "The rule file of the repulsion: a hold and the gap between the legs of two routes.", REPULSION_RULES);

// Each leg turns toward the nearest of eight directions (RULE-004).
export const rulesMagnetic = ruleFile("rules-magnetic", "The rule file of the magnetic field: a hold, the gap to the boxes and the turn of each leg to one of eight directions.", MAGNETIC_RULES);

// The energy of RULE-019 with the image as one more term. It tells what a mix of the two gives.
export const rulesEnergyImage = ruleFile("rules-energy-image", "The rule file of the energy with the loss of the image as one more term.", { ...ENERGY_RULES, variable: "points", guard: "routes", rules: [...ENERGY_RULES.rules, { select: "free-image", term: "image", weight: 1 }] });
