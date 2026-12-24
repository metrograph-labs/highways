// The count of the crossings of a set of segments: a full count, or a seeded sample where the full count costs too much.
import { bootstrap } from "@mark1russell7/rigor-statistics";
import { rng } from "../fixtures.ts";
import { dist, segmentsCross, type Point } from "../geom.ts";
import { Grid } from "../grid.ts";
import { EXACT_CROSSINGS } from "./measures/sample.ts";
import { paintedCrossings } from "./quality.ts";

/** The number of segments of a sample. */
const SAMPLE = 2_000;
/** The bootstrap runs of the interval of a sample. */
const RUNS = 1_000;

/**
 * The default stop of a full count, in crossings. The 11 estimates of the record `crossings-sample/2` have 15 471 129 crossings or fewer, so each of them gets a full count.
 * A crossing is the unit because the time follows it. On a CI runner, 15 million crossings take approximately 13 s, and 617 million take 410 s.
 */
export const CROSSING_BUDGET = 20_000_000;

/** The options of `countCrossings` and `readCrossings`. The defaults give the count of `route.crossings`. */
export interface CountCrossingsOptions {
  /**
   * The largest number of segments for a full count. Above it, a sample of 2 000 segments gives an estimate, and `budget` has no effect.
   * With no limit, `budget` selects the method.
   */
  readonly limit?: number;
  /**
   * The largest number of crossings of a full count above 20 000 segments. The default is `CROSSING_BUDGET`.
   * The count stops when it goes past this number, and a sample of 2 000 segments gives an estimate.
   */
  readonly budget?: number;
  /** The seed of the draw of the sample. The default is the number of segments. */
  readonly seed?: number;
  /**
   * The routes that draw the segments. With them, a count of 20 000 segments or fewer reads an end that lies on another segment by the rule of `paintedCrossings`.
   * Without them, the float sign of that end decides, and the sign can come from rounding. A count above that size always uses the sign.
   */
  readonly routes?: readonly { readonly points: readonly Point[] }[];
}

/** The crossings of a set of segments, with the method of the count. */
export interface CrossingCount {
  /** The number of crossings. */
  readonly crossings: number;
  /** The value `full` tells that the count reads each crossing. The value `sample` tells that `crossings` is an estimate. */
  readonly method: "full" | "sample";
  /** The low end of the 95% interval of an estimate, from a bootstrap over the drawn segments. It equals `crossings` for a full count. */
  readonly low: number;
  /** The high end of the 95% interval. It equals `crossings` for a full count. */
  readonly high: number;
  /** The value is `true` when a count with `routes` has more pairs of routes than `RUN_PAIRS`. The float signs then decide each contact. */
  readonly signs?: true;
}

/** The test of two segments, and a reader of each crossing. A count can start again with a sample, and `begin` tells the reader to drop its values. */
export interface CrossingReader {
  readonly cross: (a: Point, b: Point, c: Point, d: Point) => boolean;
  readonly begin?: () => void;
  readonly read?: (a: Point, b: Point, c: Point, d: Point) => void;
}

/**
 * This function counts the crossings of a set of segments with a grid of buckets.
 *
 * - Up to 20 000 segments, it counts each crossing.
 * - Above that size, it draws a seeded sample of 2 000 segments first. When the low end of the interval of the sample is past `budget`, the estimate is the result.
 * - Otherwise it counts each crossing. When this count goes past `budget`, it stops, and the estimate is the result.
 *
 * Thus the method depends only on the segments and the options, and not on the time of the machine.
 */
export function readCrossings(segs: readonly (readonly [Point, Point])[], options: CountCrossingsOptions = {}, reader: CrossingReader = { cross: segmentsCross }): CrossingCount {
  reader.begin?.();
  if (segs.length < 2) return { crossings: 0, method: "full", low: 0, high: 0 };
  if (options.routes !== undefined && segs.length <= (options.limit ?? EXACT_CROSSINGS)) {
    let crossings = 0;
    const visit = (a: Point, b: Point, c: Point, d: Point): void => {
      crossings++;
      reader.read?.(a, b, c, d);
    };
    const read = paintedCrossings(segs, options.routes, visit, reader.cross);
    return { crossings, method: "full", low: crossings, high: crossings, ...(read ? {} : { signs: true as const }) };
  }
  const len = segs.reduce((s, [a, b]) => s + dist(a, b), 0) / segs.length;
  const grid = new Grid<number>(Math.max(20, len));
  segs.forEach(([a, b], i) => grid.addSegment(i, a, b));
  // This function gives the crossings of the segment `i`, with each other segment or with each later one.
  const crossingsOf = (i: number, later: boolean): number => {
    const [a, b] = segs[i]!;
    let n = 0;
    grid.querySegment(a, b, 0, (j) => {
      if (j === i || (later && j < i)) return;
      const [c, d] = segs[j]!;
      if (!reader.cross(a, b, c, d)) return;
      n++;
      reader.read?.(a, b, c, d);
    });
    return n;
  };
  const full = (budget: number): CrossingCount | undefined => {
    let crossings = 0;
    for (let i = 0; i < segs.length; i++) {
      crossings += crossingsOf(i, true);
      if (crossings > budget) return undefined;
    }
    return { crossings, method: "full", low: crossings, high: crossings };
  };
  if (segs.length <= (options.limit ?? EXACT_CROSSINGS)) return full(Infinity)!;
  const seed = options.seed ?? segs.length;
  const sample = (): CrossingCount => {
    reader.begin?.();
    const R = rng(seed);
    const drawn = Array.from({ length: SAMPLE }, () => crossingsOf(Math.floor(R() * segs.length), false));
    // Each crossing has two segments, so the sum over all segments is two times the count.
    const scaled = (counts: readonly number[]): number => (counts.reduce((s, n) => s + n, 0) * segs.length) / (2 * counts.length);
    const interval = bootstrap(drawn, scaled, { runs: RUNS, seed });
    return { crossings: Math.round(scaled(drawn)), method: "sample", low: Math.floor(interval.low), high: Math.ceil(interval.high) };
  };
  const estimate = sample();
  const budget = options.budget ?? CROSSING_BUDGET;
  if (options.limit !== undefined || estimate.low > budget) return estimate;
  reader.begin?.();
  // A sample again after a stop gives the reader the crossings of the sample.
  return full(budget) ?? (reader.read === undefined ? estimate : sample());
}

/** This function gives the count of `readCrossings`, and a flag. The flag is true for an estimate from a sample or for a count from the signs. */
export function countCrossings(segs: readonly (readonly [Point, Point])[], options: CountCrossingsOptions = {}): [number, boolean] {
  const { crossings, method, signs } = readCrossings(segs, options);
  return [crossings, method === "sample" || signs === true];
}
