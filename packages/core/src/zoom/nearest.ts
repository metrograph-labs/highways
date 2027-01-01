import { dist, nearestOnLine, type Point } from "../geom.ts";

/** The place of a way that is nearest to a point. */
export interface NearestPlace<Way> {
  /** The way. */
  readonly way: Way;
  /** The nearest point of the way, in units of the plane. */
  readonly at: Point;
  /** The distance to that point, in units of the plane. */
  readonly distance: number;
}

/** This function gives the nearest place of many ways to a point. The first of two equal ways wins. With no way, it gives no place. */
export function nearestPlace<Way extends { readonly points: readonly Point[] }>(ways: Iterable<Way>, from: Point): NearestPlace<Way> | undefined {
  let best: NearestPlace<Way> | undefined;
  for (const way of ways) {
    if (way.points.length === 0) continue;
    const at = nearestOnLine(way.points, from);
    const distance = dist(from, at);
    if (best === undefined || distance < best.distance) best = { way, at, distance };
  }
  return best;
}
