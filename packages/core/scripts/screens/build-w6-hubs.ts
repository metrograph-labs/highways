// The hub settings of the screen of BUILD-W6: the termite hubs of NAT-010 in the router `sections`.
// The strategy `termites` keeps the tree of `quadtree` and moves only the hubs. In the step `group`, only the link agreement (Z9) reads a hub, so the routes give the verdict.
// Start: `pnpm screen --step router --strategy shared --module scripts/screens/build-w6-hubs.ts`. The baseline is `sections`.
import { TERMITE_DEFAULTS, type TermiteOptions } from "../../src/groups/termites/index.ts";
import type { Graph, Result } from "../../src/model.ts";
import { sectionsRouter } from "../../src/routers/sections.ts";
import { groupStrategies } from "../../src/strategies/builtins.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";

/** This function makes the router `sections` with the hubs of `termites`, with the name `name` and the options `options`. */
function hubs(name: string, options: Partial<TermiteOptions>): Strategy<"router", object> {
  const groupOptions = { ...TERMITE_DEFAULTS, ...options };
  const run = (graph: Graph): Result => sectionsRouter({ name, group: groupStrategies.termites, groupOptions }).route(graph);
  return defineStrategy({ step: "router", name, describe: `The router \`sections\` with the hubs of \`termites\` and ${JSON.stringify(groupOptions)}.`, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

// NAT-010: the defaults, peaks farther apart, and more growth steps.
export const termiteHubs = hubs("sections-termites", {});
export const termiteHubsR8 = hubs("sections-termites-r8", { radius: 8 });
export const termiteHubsS100 = hubs("sections-termites-s100", { steps: 100 });
