/**
 * The guard `moves` of a rule file (RULE-011, RULE-023). It limits each step of the solver, so no point of a route can cross a leg or a side of a box.
 */
import type { Box, Point } from "../../geom.ts";
import { Grid, pointCell } from "../../grid.ts";

/** The share of a distance that each of its two sides can use in one step. Two shares are below 1, so the two sides do not touch. */
const SHARE = 0.45;

/** The least gap in units of the board that a step leaves between a point and a leg of two routes. Without it, a point can rest on a leg, and the drawing shows a touch. A pair that starts nearer keeps half of its first gap. */
const LEAST_GAP = 1;

/** A pair that starts nearer than this value keeps its whole gap. The drawing shows a touch there, and a step can turn it into a crossing by rounding. */
const NEAR = 0.1;

/** A point and a leg nearer than this distance touch. A point that touches an end of a leg can only turn about it. */
const TOUCH = 1e-6;

/** One point and one leg that can meet. The numbers are places in the list of all points. A corner or a side of a box has points that do not move. */
export interface MeetingPair {
  readonly point: number;
  readonly from: number;
  readonly to: number;
  /** The gap that the two keep. */
  readonly least: number;
}

/** The drawing of the routes: each point one time and each leg one time. */
export interface Drawing {
  readonly points: readonly Point[];
  /** This value tells for each point if the solver moves it. */
  readonly free: readonly boolean[];
  /** The two points of each leg, as places in `points`. */
  readonly legs: readonly (readonly [number, number])[];
}

/** The points of a board in one list, and the pairs of a point and a leg that can meet. */
export interface MoveField {
  /** The coordinates of the points: first the points of the drawing, then the corners of the boxes. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly pairs: readonly MeetingPair[];
}

/** This function gives the distance from the point `p` to the segment from `a` to `b`. The lists `x` and `y` hold the places of the points. */
function gapOf(x: Float64Array, y: Float64Array, { point, from, to }: Omit<MeetingPair, "least">): number {
  const ax = x[from]!;
  const ay = y[from]!;
  const dx = x[to]! - ax;
  const dy = y[to]! - ay;
  const px = x[point]! - ax;
  const py = y[point]! - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len));
  const ex = px - t * dx;
  const ey = py - t * dy;
  return Math.sqrt(ex * ex + ey * ey);
}

/**
 * This function gives the points of the drawing and the boxes, and the pairs that can meet. A pair can meet when no point moves farther than `span` from its first place.
 * A polyline changes its topology only when a point meets a leg. So the pairs of a point and a leg are sufficient, and no pair of two legs is necessary.
 * A pair of a route and a box keeps the gap `boxGap`, and a pair of two routes keeps 1 unit. A pair that starts nearer keeps half of its first gap, so it can still move.
 * A pair without a free point is not in the list. A point on an end of the leg is not in the list too, because the two can only turn about that point.
 */
export function moveField(drawing: Drawing, boxes: readonly Box[], span: number, boxGap: number): MoveField {
  const all: Point[] = [...drawing.points];
  const free: boolean[] = [...drawing.free];
  const legs: { readonly from: number; readonly to: number }[] = drawing.legs.map(([from, to]) => ({ from, to }));
  for (const b of boxes) {
    const at = all.length;
    all.push({ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h });
    free.push(false, false, false, false);
    for (let i = 0; i < 4; i++) legs.push({ from: at + i, to: at + ((i + 1) % 4) });
  }
  const corners = all.length - 4 * boxes.length;
  const reach = 2 * span + Math.max(LEAST_GAP, boxGap);
  const x = Float64Array.from(all, (p) => p.x);
  const y = Float64Array.from(all, (p) => p.y);
  const grid = new Grid<number>(pointCell(all, Math.max(1, 2 * span)));
  all.forEach((p, i) => grid.add(i, { x: p.x, y: p.y, w: 0, h: 0 }));
  const pairs: MeetingPair[] = [];
  for (const { from, to } of legs) {
    const turns = free[from]! || free[to]!;
    grid.querySegment(all[from]!, all[to]!, reach, (point) => {
      if (point === from || point === to || !(turns || free[point]!)) return;
      const pair = { point, from, to };
      const gap = gapOf(x, y, pair);
      if (gap >= reach) return;
      const onEnd = (end: number): boolean => Math.abs(x[point]! - x[end]!) <= TOUCH && Math.abs(y[point]! - y[end]!) <= TOUCH;
      if (onEnd(from) || onEnd(to)) return;
      const least = from >= corners || point >= corners ? boxGap + TOUCH : LEAST_GAP;
      pairs.push({ ...pair, least: gap > least ? least : gap > NEAR ? gap / 2 : gap });
    });
  }
  return { x, y, pairs };
}

/**
 * This function gives the longest safe move of each point at this step: less than half of the room of each pair of the point. The room is the gap of the pair less the gap that it keeps.
 * When each point keeps its limit, no point meets a leg, so each route keeps its crossings and its side of each box.
 */
export function moveLimits({ x, y, pairs }: MoveField): Float64Array {
  const limits = new Float64Array(x.length).fill(Infinity);
  for (const pair of pairs) {
    const limit = Math.max(0, SHARE * (gapOf(x, y, pair) - pair.least));
    if (limit < limits[pair.point]!) limits[pair.point] = limit;
    if (limit < limits[pair.from]!) limits[pair.from] = limit;
    if (limit < limits[pair.to]!) limits[pair.to] = limit;
  }
  return limits;
}
