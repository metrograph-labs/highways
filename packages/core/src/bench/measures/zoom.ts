import { polylineLength, type Box, type Point } from "../../geom.ts";
import type { Level } from "../../model.ts";
import { itemSizes, PICK, type PickOptions } from "../../pick.ts";
import type { SegmentGraph } from "../../segments.ts";
import { countOverlaps } from "../links.ts";
import { MEASURE_LANE_WIDTH } from "./lanes.ts";

/** The side of the count badge of `badgeOverlaps`, in units of the board. The idea EDA-042 gives a range of 8 to 24. */
export const BADGE_SIZE = 16;

/** This function gives the point at half of the length of a polyline. */
function middle(points: readonly Point[]): Point {
  let left = polylineLength(points) / 2;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > 0 && left <= l) return { x: a.x + ((b.x - a.x) * left) / l, y: a.y + ((b.y - a.y) * left) / l };
    left -= l;
  }
  return points[points.length - 1]!;
}

/**
 * This function counts the pairs of count badges that overlap (P1, from EDA-042). A host shows the count of a shared segment as a small badge.
 * Each segment with two edges or more has a square badge with the side `size`, at half of its length. Lower is better, and 0 is correct.
 * It gives `undefined` for a result with fewer than two shared segments, because one badge cannot overlap.
 */
export function badgeOverlaps(graph: SegmentGraph, size: number = BADGE_SIZE): number | undefined {
  const shared = graph.segments.filter((s) => s.count > 1 && s.points.length >= 2);
  if (shared.length < 2) return undefined;
  return countOverlaps(
    shared.map((s): Box => {
      const m = middle(s.points);
      return { x: m.x - size / 2, y: m.y - size / 2, w: size, h: size };
    }),
  );
}

/** The options of `thinLanes`: the thresholds of `pickLevel`, the lane width in units of the board and the least visible width in pixels. */
export interface ThinLaneOptions extends Partial<PickOptions> {
  readonly width?: number;
  readonly pixels?: number;
}

/**
 * This function gives the share of the wide links whose lanes a reader cannot tell apart (W7, from WILD-060).
 *
 * A wide link of a level has two edges or more. A host draws it with one lane of the width `width` for each edge.
 * The scale of a level is the smallest scale at which `pickLevel` shows it. It is `itemAt` divided by the median size of its items.
 * The lanes of the level are too thin when `width · scale` is less than `pixels`.
 *
 * The first level shows at each smaller scale too, so it has no smallest scale, and it does not count. The last level holds the nodes, and it shows the routes.
 * The scale of the value is 0 to 1, and lower is better. It gives `undefined` for a result without a wide link on another level.
 */
export function thinLanes(levels: readonly Level[], options: ThinLaneOptions = {}): number | undefined {
  const width = options.width ?? MEASURE_LANE_WIDTH;
  const pixels = options.pixels ?? 1;
  const itemAt = options.itemAt ?? PICK.itemAt;
  const sizes = itemSizes(levels);
  let wide = 0;
  let thin = 0;
  for (let d = 1; d + 1 < levels.length; d++) {
    if (!(sizes[d]! > 0)) continue;
    const n = levels[d]!.links.filter((l) => l.count > 1).length;
    wide += n;
    if ((width * itemAt) / sizes[d]! < pixels) thin += n;
  }
  return wide > 0 ? thin / wide : undefined;
}

/**
 * This function gives the growth of the wide links with the zoom (P4): the mean of `log(links ratio) / log(items ratio)`. The mean is over each two levels in sequence.
 * A wide link has two edges or more. It ties the count of the highways to the zoom level.
 *
 * With a value of 1, the wide links grow as the items grow. With a value of 0, their count stays. Lower is a calmer zoom.
 * It gives `undefined` when no two levels in sequence have more items on the finer level and a wide link on each.
 */
export function wideLinkGrowth(levels: readonly Level[]): number | undefined {
  const wide = levels.map((l) => l.links.filter((k) => k.count > 1).length);
  let sum = 0;
  let n = 0;
  for (let d = 1; d < levels.length; d++) {
    const items = levels[d]!.items.length / Math.max(1, levels[d - 1]!.items.length);
    if (items <= 1 || wide[d]! === 0 || wide[d - 1]! === 0) continue;
    sum += Math.log(wide[d]! / wide[d - 1]!) / Math.log(items);
    n++;
  }
  return n > 0 ? sum / n : undefined;
}
