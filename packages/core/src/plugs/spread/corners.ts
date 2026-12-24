/**
 * The corners of a box with rows. A rule of one wall does not see the plugs of the next wall. So two rows near a corner can overlap.
 * The row of a plug is a square around the plug, with the row height as its side. Along one wall, this is the band of `placeRows`.
 */
import type { Point } from "../../geom.ts";
import type { Side } from "../../model.ts";

const EPS = 1e-6;

/** The two walls of each corner of a box. */
export const CORNERS: readonly (readonly [Side, Side])[] = Object.freeze([
  ["north", "east"],
  ["east", "south"],
  ["south", "west"],
  ["west", "north"],
] as const);

/** A plug with its row: its place on the board and the height of its row, or 0. */
export interface RowPlug {
  readonly point: Point;
  readonly row: number;
}

/**
 * This function gives the clearance that two plugs lack, or 0 when they do not overlap. The clearance is the mean of their row heights.
 * Two plugs overlap when the two distances, in x and in y, are each less than the clearance. Two plugs without a row do not overlap.
 */
export function rowClash(a: RowPlug, b: RowPlug): number {
  const need = (a.row + b.row) / 2;
  return Math.max(Math.abs(a.point.x - b.point.x), Math.abs(a.point.y - b.point.y)) < need - EPS ? need : 0;
}

/** This function counts the pairs of overlapping plugs, one plug on each of the two walls of a corner. `plugsOf` gives the plugs of one side of the box. */
export function cornerClashes(plugsOf: (side: Side) => readonly RowPlug[]): number {
  let n = 0;
  for (const [a, b] of CORNERS) for (const p of plugsOf(a)) for (const q of plugsOf(b)) if (rowClash(p, q) > 0) n++;
  return n;
}

/** One wall of a box for `clearCorners`. */
export interface CornerWall {
  /** This method gives the plugs of the wall at their places of the moment, the fixed plugs too. */
  plugs(): readonly RowPlug[];
  /**
   * This method places the free plugs of the wall again. They stay at least `start` from the first corner of the wall and `end` from its last corner.
   * The first corner is the one with the lower x or y. The value 0 sets no limit.
   */
  place(start: number, end: number): void;
  /** This method counts the free plugs with a row that leaves the wall, and the free plugs out of their range. */
  misfits(): number;
  /** This method gives the places of the free plugs, on the axis along the wall. */
  save(): readonly number[];
  /** This method puts the free plugs back to the places of `save`. */
  restore(places: readonly number[]): void;
}

/** This function counts the pairs of overlapping plugs of one wall. */
function wallClashes(plugs: readonly RowPlug[]): number {
  let n = 0;
  for (let i = 0; i < plugs.length; i++) for (let j = i + 1; j < plugs.length; j++) if (rowClash(plugs[i]!, plugs[j]!) > 0) n++;
  return n;
}

/**
 * This function clears the corners of one box. At a corner with an overlap, the free plugs of one of the two walls move away from the corner.
 * The rule tries each of the two walls, and takes the one that leaves the fewest overlaps in the box. In a tie, it takes the smaller move.
 * It keeps a move only when the count of the overlaps at the corners falls. The wall of the move must get no new overlap and no new misfit.
 * So a wall with no room stays as it is.
 */
export function clearCorners(walls: ReadonlyMap<Side, CornerWall>): void {
  const plugsOf = (side: Side): readonly RowPlug[] => walls.get(side)?.plugs() ?? [];
  const count = (): number => cornerClashes(plugsOf);
  const faults = (wall: CornerWall): number => wallClashes(wall.plugs()) + wall.misfits();
  // The limits of each wall at its two corners. A limit of an earlier corner stays.
  const limits = new Map<Side, [number, number]>([...walls.keys()].map((s) => [s, [0, 0]]));
  let now = count();
  for (const [a, b] of CORNERS) {
    let need = 0;
    for (const p of plugsOf(a)) for (const q of plugsOf(b)) need = Math.max(need, rowClash(p, q));
    if (need === 0) continue;
    let best: { side: Side; limit: [number, number]; count: number; move: number; places: readonly number[] } | undefined;
    for (const [side, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const wall = walls.get(side)!;
      const before = wall.save();
      const allowed = faults(wall);
      const limit: [number, number] = [...limits.get(side)!];
      // The corner is the first one of the wall when the other wall is at the lower x or y.
      const at = other === "north" || other === "west" ? 0 : 1;
      limit[at] = Math.max(limit[at], need);
      wall.place(...limit);
      const places = wall.save();
      const found = count();
      const move = places.reduce((s, v, i) => s + (v - before[i]!) ** 2, 0);
      if (found < now && faults(wall) <= allowed && (best === undefined || found < best.count || (found === best.count && move < best.move - EPS))) best = { side, limit, count: found, move, places };
      wall.restore(before);
    }
    if (best === undefined) continue;
    walls.get(best.side)!.restore(best.places);
    limits.set(best.side, best.limit);
    now = best.count;
  }
}
