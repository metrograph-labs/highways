// The strategies that choose between routes, each with the count of the drawn crossings and with the count of the pairs of routes that cross.
// Start the whole step: `pnpm screen --step whole --strategy pipeline --module scripts/screens/chooser-count.ts --set screen-v1`.
// Start the router step: `pnpm screen --step router --strategy shared --module scripts/screens/chooser-count.ts --set screen-v1`.
// The highway strategy `search` runs as a router, with the crossing weight 0.3, because its default has no crossing term.
import type { CrossingCountKind } from "../../src/bench/choice.ts";
import { highwayRouterStrategy } from "../../src/highways/router.ts";
import type { SearchOptions } from "../../src/highways/search/index.ts";
import type { AdamOptions } from "../../src/routers/adam/index.ts";
import { adamStrategy } from "../../src/routers/index.ts";
import { STRATEGIES } from "../../src/strategies/builtins.ts";
import { defineStrategy, getStrategy, type Strategy } from "../../src/strategies/model.ts";
import type { CropOptions } from "../../src/whole/crops/index.ts";
import type { FireflyOptions } from "../../src/whole/fireflies/index.ts";
import type { BoardPortfolioOptions } from "../../src/whole/portfolio/index.ts";

/** The options that each chooser has in common. */
interface Counts {
  readonly crossingCount?: CrossingCountKind;
}

/** The weight of the crossing term of `search` in this screen. */
const SEARCH_WEIGHT = 0.3;

/** This function gives one chooser with each count, as the two arms `<name>-drawn` and `<name>-pairs`. */
function arms<K extends "whole" | "router", O extends Counts>(base: Strategy<K, O>, more: Partial<O> = {}): Strategy<K, O>[] {
  return (["drawn", "pairs"] as const).map((crossingCount) => {
    const options = { ...more, crossingCount };
    return defineStrategy({ ...base, name: `${base.name}-${crossingCount}`, describe: `${base.describe} This arm has ${JSON.stringify(options)}.`, defaults: { ...base.defaults, ...options } } as Strategy<K, O>);
  });
}

/** The strategies of the screen. */
export const strategies: readonly Strategy<"whole" | "router", never>[] = [
  ...arms(getStrategy(STRATEGIES, "whole", "board-portfolio") as Strategy<"whole", BoardPortfolioOptions>),
  ...arms(getStrategy(STRATEGIES, "whole", "crops") as Strategy<"whole", CropOptions>),
  ...arms(getStrategy(STRATEGIES, "whole", "fireflies") as Strategy<"whole", FireflyOptions>),
  ...arms(adamStrategy as Strategy<"router", AdamOptions>),
  ...arms(highwayRouterStrategy(getStrategy(STRATEGIES, "highway", "search") as Strategy<"highway", SearchOptions>), { crossingWeight: SEARCH_WEIGHT }),
] as unknown as readonly Strategy<"whole" | "router", never>[];
