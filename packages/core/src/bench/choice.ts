import type { Graph, Route } from "../model.ts";
import { measureQuality, routePairCrossings } from "./quality.ts";

/**
 * The count of crossings that a strategy reads when it chooses between routes.
 *
 * - `drawn`: the crossings of the drawn segments, as `crossings` of `measureQuality`. Two bundles that cross count one time.
 * - `pairs`: the pairs of routes that cross, as `pairs` of `routePairCrossings`. A bundle of 5 routes that crosses a bundle of 4 counts 20 times.
 *
 * Routes that share a line lower the drawn count, although the same pairs still cross. The ink saved (B1) also goes up with a shared line.
 * Thus a score with the drawn count and with B1 rewards one shared line two times. The count `pairs` does not change when two routes share a line.
 */
export type CrossingCountKind = "drawn" | "pairs";

/** The values of `CrossingCountKind`. */
export const CROSSING_COUNT_KINDS: readonly CrossingCountKind[] = Object.freeze(["drawn", "pairs"]);

/** This function gives the crossings that a chooser reads for the routes of one result. The default is `drawn`. */
export function choiceCrossings(graph: Graph, routes: readonly Route[], kind: CrossingCountKind = "drawn"): number {
  return kind === "pairs" ? routePairCrossings(routes).pairs : measureQuality(graph, { routes }).crossings;
}
