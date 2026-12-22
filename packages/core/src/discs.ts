import { pointSegmentDistance } from "@mark1russell7/layout-contract";
import type { Box, Point } from "./geom.ts";
import type { Node } from "./model.ts";

/** The disc of a node with a circle as its true shape, in the coordinates of the plane. */
export interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** The number of corners that a disc gives to the corner graph. A box gives 4. */
export const DISC_CORNERS = 8;

/** The part of a disc that can lie outside its box, as a fraction of the box. It covers the rounding of a radius. */
const FIT = 1e-9;

/**
 * This function gives the disc of a node, or `undefined` when the true shape of the node is not a circle.
 * A circle that does not lie inside its box breaks the contract of `Node.shape`. Such a node also gives `undefined`, so it stays a box.
 */
export function discOf(n: Node): Disc | undefined {
  if (n.shape?.kind !== "circle") return undefined;
  const { cx, cy, r } = n.shape;
  const { x, y, w, h } = n.box;
  const slack = FIT * Math.max(w, h);
  if (!(r > 0 && cx - r >= -slack && cy - r >= -slack && cx + r <= w + slack && cy + r <= h + slack)) return undefined;
  return { x: x + cx, y: y + cy, r };
}

/** This function tells if the segment `ab` goes into the disc, made larger by `pad`. A touch does not count, as for a box. */
export function segmentHitsDisc(a: Point, b: Point, d: Disc, pad: number): boolean {
  return pointSegmentDistance(d, a, b) < d.r + pad;
}

/**
 * This function gives the corners of the regular octagon around the disc, made larger by `margin`. Each side touches the larger disc.
 * So a way along a side keeps the whole margin. The sides at the top, the right, the bottom and the left are parallel to the axes, as the sides of the box.
 */
export function discCorners(d: Disc, margin: number): Point[] {
  const far = d.r + margin;
  // The tangent of 22.5 degrees is the square root of 2, less 1. This constant has the same last bit on each platform, and a sine does not.
  const near = far * (Math.SQRT2 - 1);
  const half = [[far, near], [near, far], [-near, far], [-far, near]] as const;
  return [...half, ...half.map(([x, y]) => [-x, -y] as const)].map(([x, y]) => ({ x: d.x + x, y: d.y + y }));
}

/**
 * This function gives a box that lies inside the disc when both get `pad`, or `undefined` when no such box has a size.
 * The labels of the free regions read boxes only. A box inside the disc blocks no free point, so two points with different labels have no clear sight line.
 */
export function boxInDisc(d: Disc, pad: number): Box | undefined {
  const half = (d.r + pad) / Math.SQRT2 - pad;
  return half > 0 ? { x: d.x - half, y: d.y - half, w: 2 * half, h: 2 * half } : undefined;
}
