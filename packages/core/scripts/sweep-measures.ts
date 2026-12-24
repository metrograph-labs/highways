// The measures of a sweep record (EXPLORER-1): the id of each measure in a record of `sweep.ts`, and its name in a screen record.
// The sweep writes the records, and `space-fits.ts` reads them. So both import this one table.

/** One measure of a sweep record: the id in the record, the name in a screen record, the label and the unit. Lower is better, but not for a measure with the direction `none`. */
export interface SweepMeasure {
  readonly id: string;
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  /** The value `none` tells that no side is better by itself: an objective compares the value with a target. Without it, lower is better. */
  readonly direction?: "none";
}

/**
 * The measures of the routes. Each new record has them. A record from before 2026-12-22 has only `crossings`, `bends`, `length` and `ms`.
 * The objectives of `tune-rows.ts` read `clearance`, `gap` and `through`.
 */
export const ROUTE_MEASURES: readonly SweepMeasure[] = Object.freeze([
  { id: "crossings", key: "route.crossings", label: "Crossings", unit: "count" },
  { id: "bends", key: "route.bends", label: "Bends for each route", unit: "count" },
  { id: "length", key: "route.ink", label: "Ink length", unit: "units" },
  { id: "clearance", key: "route.clearance.tight", label: "Share of the ink that is too near to a box", unit: "share" },
  { id: "gap", key: "route.balance.gap", label: "Median gap between parallel routes", unit: "units", direction: "none" },
  { id: "through", key: "route.through", label: "Routes through a box", unit: "count" },
  { id: "ms", key: "ms", label: "Time in one process", unit: "ms" },
]);

/** The measures of the board that the screen of the step `whole` gives (M2, M3 and M5). A room record also has them. */
export const BOARD_MEASURES: readonly SweepMeasure[] = Object.freeze([
  { id: "order", key: "route.room.order", label: "Pairs of boxes with a changed order", unit: "count" },
  { id: "displacement", key: "route.room.displacement", label: "Mean move of a box, over the unit of the board", unit: "no unit" },
  { id: "distortion", key: "route.room.distortion", label: "Stress of the distances to the 4 nearest boxes", unit: "share" },
]);

/** The suffix of the id of a ratio measure. A ratio divides a value by the value of its strategy at the defaults on the same input. */
export const RATIO_SUFFIX = ".ratio";

/**
 * This function gives the name in a screen record of a measure id of a sweep record, or `undefined` for an unknown id.
 * The field `name` of `MEASURES` has the same names. The ratio `crossings.ratio` has the name of `crossings`.
 */
export function measureNameOf(id: string): string | undefined {
  const base = id.endsWith(RATIO_SUFFIX) ? id.slice(0, -RATIO_SUFFIX.length) : id;
  return [...ROUTE_MEASURES, ...BOARD_MEASURES].find((m) => m.id === base)?.key;
}
