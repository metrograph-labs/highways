/**
 * This module holds the places of highways that need the nearest point of a segment (NEAREST-COPIES).
 * The home of the function is `@mark1russell7/layout-contract`: `nearestShare`, `nearestOnSegment` and `pointSegmentDistance`.
 * The test `nearest-places.test.ts` reads the source of the two packages, and it fails when a file has its own formula.
 */

/** The functions of the home that a place can use. */
export type NearestHome = "nearestShare" | "nearestOnSegment" | "pointSegmentDistance";

/**
 * The effect of the move on the numbers of a place.
 * `same`: the old formula and the home give the same bytes. `last-bits`: they differ by the rounding of the last bits.
 */
export type NearestMove = "same" | "last-bits";

/** One place whose copy moved to the home. */
export interface NearestPlace {
  /** The name of the function that has the call. */
  readonly name: string;
  /** The file, from the root of the repository. */
  readonly file: string;
  readonly uses: NearestHome;
  readonly move: NearestMove;
  /** The old formula, in one sentence. */
  readonly was: string;
}

const CORE = "packages/core/src";

/** The places whose copies moved to the home. */
export const NEAREST_PLACES: readonly NearestPlace[] = Object.freeze([
  { name: "nearestPlace", file: `${CORE}/highways/base.ts`, uses: "nearestShare", move: "same", was: "The divisor was the sum of two squares." },
  { name: "arcProjection", file: `${CORE}/highways/base.ts`, uses: "nearestShare", move: "last-bits", was: "The divisor was the square of the rounded length. The functions `arcPlace` and `project` of `select` each had the loop." },
  { name: "nearestLeg", file: `${CORE}/highways/meet/index.ts`, uses: "nearestShare", move: "last-bits", was: "The divisor was the square of the rounded length." },
  { name: "nearest", file: `${CORE}/bench/lane-bundles.ts`, uses: "nearestShare", move: "last-bits", was: "The divisor was the square of `Math.hypot`." },
  { name: "nearestOfSegments", file: `${CORE}/highways/interchanges/index.ts`, uses: "nearestShare", move: "same", was: "The divisor was the sum of two squares." },
  { name: "segmentGap", file: `${CORE}/whole/curriculum/index.ts`, uses: "nearestShare", move: "same", was: "The divisor was the sum of two squares." },
  { name: "vascularTree", file: `${CORE}/highways/vascular/index.ts`, uses: "nearestOnSegment", move: "same", was: "The function `toSegment` had the formula of the home." },
  { name: "nearestOnLine", file: `${CORE}/geom.ts`, uses: "nearestOnSegment", move: "same", was: "The function `nearestOn` of `anchor` was a second copy of the loop." },
  { name: "shapeSkeleton", file: `${CORE}/highways/sbeb/index.ts`, uses: "pointSegmentDistance", move: "last-bits", was: "The function `segDist` subtracted the start of the segment first." },
  { name: "legGap", file: "packages/site/src/outlines.ts", uses: "pointSegmentDistance", move: "same", was: "The function had the formula of the home." },
  { name: "gapOf", file: `${CORE}/routers/rules/moves.ts`, uses: "nearestShare", move: "same", was: "The divisor was the sum of two squares." },
  { name: "drawLeg", file: `${CORE}/routers/image/loss.ts`, uses: "nearestShare", move: "same", was: "The divisor was the sum of two squares. A leg shorter than 1e-9 had the share 0." },
  { name: "levelLoss", file: `${CORE}/routers/image/loss.ts`, uses: "nearestShare", move: "same", was: "The divisor was the sum of two squares. A leg shorter than 1e-9 had the share 0." },
]);

/** The share of the nearest point of a segment: a quotient that is held in the range 0 to 1. The two orders of `Math.min` and `Math.max` count. The quotient starts with a sum of two products, so a share of a length is another formula. */
const CLAMPED_SHARE = /Math\.(?:max\(0, ?Math\.min\(1|min\(1, ?Math\.max\(0), ?\(+[^;/]*\*[^;/]*\+[^;/]*\*[^;/]*\) ?\//g;

/** This function gives the number of the clamped shares in a source text. */
export const clampedShares = (source: string): number => source.match(CLAMPED_SHARE)?.length ?? 0;
