/**
 * This module gives the width of a highway that one stroke draws, by the law of Murray (NAT-013).
 * In a vessel, the cube of the radius of a trunk is the sum of the cubes of its branches. So a trunk of `k` equal edges has `k^(1/3)` times the width of one edge.
 */
import type { Result } from "../model.ts";
import { segmentsOf } from "../segments.ts";
import { routeGaps, type Boxed, type Gap, type RoomOptions } from "./index.ts";

/** The exponent of the law of Murray. The cubes of the widths add up at a fork. */
export const MURRAY_EXPONENT = 3;

/**
 * This function gives the width of a highway of `count` edges, in widths of one edge: `count^(1 / exponent)`.
 * The exponent 1 gives one lane for each edge, and `Infinity` gives each highway the width of one edge. The default is `MURRAY_EXPONENT`.
 */
export function strokeLanes(count: number, exponent: number = MURRAY_EXPONENT): number {
  if (!(count > 0)) return 0;
  if (exponent === 1) return count;
  if (exponent === 3) return Math.cbrt(count);
  return count ** (1 / exponent);
}

/**
 * This function gives the need of each gap of a board when one stroke draws each shared segment of a result.
 * A segment of `k` edges takes `strokeLanes(k, exponent)` lanes of the width `spacing`. With the exponent 1, the need is the need of one lane for each edge.
 * The function routes nothing and moves nothing. `openGaps` moves the boxes.
 */
export function strokeGaps(items: readonly Boxed[], result: Result, options: Pick<RoomOptions, "gutter" | "spacing" | "snap"> & { readonly exponent?: number } = {}): Gap[] {
  const { exponent, ...room } = options;
  const { segments } = segmentsOf(result);
  return routeGaps(items, segments.map((s) => s.points), { ...room, weight: (i) => strokeLanes(segments[i]!.count, exponent) });
}
