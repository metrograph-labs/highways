// The screen of seven physical operators: the methods that were missing at a step of the grammar. The table of all steps is `scripts/physical-fits.ts`.
// Start: `pnpm screen --step router --module scripts/screens/physical-operators.ts --baselines shared,sections --set screen-v1`.
// The steps `plugs` (`--baselines facing,justify`), `levels` (`--baselines depths`), `group` (`--baselines quadtree`) and `whole` (`--baselines pipeline`) start the same way.
// The step `whole` gives the first verdict of the built-in room strategy `levels`, the multilevel method of the step `room`. No screen had its row.
// `node scripts/physical-verdicts.ts <folder>` makes the verdict files from the records of these screens.
//
// The predictions, from before the first run. The keep rule of each idea is the field `screen` of its record.
// - multilevel: the crossings (R1) and the detour (R5) are within 5% of `repel`, with a third of the point moves. The routes are as smooth.
// - skeleton: the mean clearance (R8) rises by 20% against `shared`. The length (R5) rises by 3% or less.
// - sections-springs: the mean detour (R5) falls by 3% against `sections`. The hubs change only which corner the sections use, so R1 moves by 5% or less.
// - divided: the plug spacing (R11) rises against `facing`. The crossings (R1) rise against `justify`, because a half of a side takes no part in the order of the far ends.
// - levels repel and nudge: the level links through a box (Z3) do not rise, and the link agreement (Z9) rises by 3% or less.
// - levels divided: 80% of the links that lie on the link of the other direction get their own line. The value comes from `scripts/link-gaps.ts`.
import { HUB_SPRING_DEFAULTS } from "../../src/groups/hub-springs/index.ts";
import type { Graph, Result } from "../../src/model.ts";
import { repelStrategy } from "../../src/routers/repel/index.ts";
import { sectionsRouter } from "../../src/routers/sections.ts";
import { STRATEGIES } from "../../src/strategies/builtins.ts";
import { defineStrategy, getStrategy, type Strategy } from "../../src/strategies/model.ts";
import { catalogOperators } from "../../src/strategies/unscreened.ts";
import { GROWTH, roomArm } from "../room-arm.ts";

// The step `router`. The router `repel` is here because `multilevel` must stay near it.
export const { multilevel, skeleton } = catalogOperators;
export const repel = repelStrategy;

/** The router `sections` with the hubs of `hub-springs`. In the step `group`, no guard reads a hub, so these routes give the verdict of RULE-056. */
export const sectionsSprings: Strategy<"router", object> = defineStrategy({
  step: "router",
  name: "sections-springs",
  describe: "The router `sections` with the hubs of `hub-springs`.",
  defaults: {},
  schema: {},
  maxNodes: 10_000,
  run: (graph: Graph): Result => sectionsRouter({ name: "sections-springs", group: catalogOperators.hubSprings, groupOptions: { ...HUB_SPRING_DEFAULTS } }).route(graph),
});

// The step `group`: the same sections as `quadtree`, with hubs.
export const { hubSprings } = catalogOperators;
// The step `plugs`.
export const { divided } = catalogOperators;
// The step `levels`. The names of the exports keep the two steps apart.
export const levelRepel = catalogOperators.repel;
export const levelNudge = catalogOperators.nudge;
export const levelDivided = catalogOperators.dividedLinks;
// The step `whole`: the pipeline with the room strategy `levels`, and the area limit of the other room arms.
export const roomLevels = roomArm("room-levels", getStrategy(STRATEGIES, "room", "levels") as unknown as Strategy<"room", never>, { maxGrowth: GROWTH });
