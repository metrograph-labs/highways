/**
 * The walls of the plug strategies `spread`, `leaders` and `assign`: one side of one node, its room, and the order of its far ends.
 */
import { center, type Box, type Point } from "../geom.ts";
import type { Side } from "../model.ts";
import { SIDE_NORMAL } from "../plugs.ts";

/** This function gives the axis along a side. */
export function alongOf(side: Side): "x" | "y" {
  return side === "east" || side === "west" ? "y" : "x";
}

/** This function gives the room of a wall: the segment of the axis along the side, without the corner insets. */
export function roomOf(box: Box, side: Side, inset: number): [number, number] {
  const along = alongOf(side);
  const start = along === "y" ? box.y : box.x;
  const len = along === "y" ? box.h : box.w;
  const m = Math.min(inset, len / 4);
  return [start + m, start + len - m];
}

/** The room of a wall and its least gap, with the rows of the wall. */
export interface RowedWall {
  /** The first and the last place of a plug, on the axis along the wall. */
  readonly room: readonly [number, number];
  /** The least gap between two plugs. */
  readonly gap: number;
}

/**
 * This function gives the room and the gap of a wall for a rule with one gap for the whole wall. `row` is the height of the tallest row of the wall, or 0.
 * The gap is the greater of `gap` and `row`, so no two rows overlap. The room keeps half a row free at each corner, so each row stays on the wall.
 * The room keeps only the inset when the `count` plugs need more room, or when a range of `ranges` has no place left.
 */
export function rowedWall(box: Box, side: Side, inset: number, gap: number, row: number, count: number, ranges: readonly (readonly [number, number])[]): RowedWall {
  const room = roomOf(box, side, inset);
  if (row <= 0) return { room, gap };
  const most = Math.max(gap, row);
  const [start, end] = roomOf(box, side, 0);
  const lo = Math.max(room[0], start + row / 2);
  const hi = Math.min(room[1], end - row / 2);
  const fits = hi - lo >= (count - 1) * most && ranges.every((r) => Math.max(lo, r[0]) <= Math.min(hi, r[1]));
  return { room: fits ? [lo, hi] : room, gap: most };
}

/** This function gives the point of a side at `v` on the axis along the side. */
export function pointAt(box: Box, side: Side, v: number): Point {
  if (side === "east") return { x: box.x + box.w, y: v };
  if (side === "west") return { x: box.x, y: v };
  if (side === "south") return { x: v, y: box.y + box.h };
  return { x: v, y: box.y };
}

/**
 * This function gives the sort key of a far point on a wall. The key has the order of the angle from the normal of the wall, from the center of the box.
 * The key grows in the direction of the axis along the wall. Thus the plugs in the order of the keys do not cross at the wall.
 */
export function keyOf(box: Box, side: Side, far: Point): number {
  const c = center(box);
  const n = SIDE_NORMAL[side];
  const dx = far.x - c.x;
  const dy = far.y - c.y;
  const out = dx * n.x + dy * n.y;
  const along = alongOf(side) === "y" ? dy : dx;
  // A pseudo-angle with the order of the angle: a sum and one division, with no transcendental call. It goes from -2 to 2.
  const size = Math.abs(out) + Math.abs(along);
  if (size === 0) return 0;
  const p = along / size;
  if (out >= 0) return p;
  return along >= 0 ? 2 - p : -2 - p;
}
