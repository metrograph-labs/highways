import { OPT_IN_STRATEGIES, register, STRATEGIES, type AnyStrategy, type Registry } from "@mark1russell7/highways";
import { OPT_IN_NOTES } from "./opt-in.ts";

/** This function gives the router with the limit of its note, so the page gives a skipped panel past that limit. */
function limited(router: AnyStrategy): AnyStrategy {
  const limit = OPT_IN_NOTES[router.name]?.limit;
  return limit === undefined ? router : { ...router, maxNodes: limit };
}

/**
 * The registry of the demo and of the compare page: `STRATEGIES`, then the opt-in routers with the limits of their notes.
 * The built-in strategies come first and the picks of the demo stay the same, so its first drawing does not change.
 *
 * Only a worker runs a strategy. The build of the pages puts the texts of this registry in place of this module (`page-registry.ts`).
 * So a page loads the names, the descriptions and the options, and the code of the strategies stays in the workers.
 */
export const COMPARE_STRATEGIES: Registry = register(STRATEGIES, ...OPT_IN_STRATEGIES.map(limited));
