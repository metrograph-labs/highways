import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";
import { sharedWaysPlan } from "../shared-ways/index.ts";

/** The highway strategy `shared-ways-all`: the plan of the router `shared` without a rule. It is the baseline of the rule `all`. */
export const sharedWaysAll: Strategy<"highway", object> = defineStrategy({
  step: "highway",
  name: "shared-ways-all",
  describe: "The plan of the router `shared` without a rule.",
  defaults: {},
  schema: {},
  maxNodes: 10_000,
  run: (input: HighwayInput): HighwayPlan => sharedWaysPlan(input, {}),
});
