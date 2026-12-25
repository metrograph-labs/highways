import { EPS, nearestOnSegment, pointSegmentDistance, segmentsCross as crossInside } from "@mark1russell7/layout-contract";
import { orient2dSign } from "@mark1russell7/predicates";
import { predicateSink } from "./predicate-sink.ts";

/** A point in the plane. */
export interface Point {
  /** The x coordinate. It grows to the right. */
  readonly x: number;
  /** The y coordinate. It grows downward. */
  readonly y: number;
}

/** The count of grid steps in one unit, for the grid of the tolerance `EPS` of the contract. The crossing counts read their points on this one grid. */
export const EPS_STEPS: number = Math.round(1 / EPS);

/** This function gives the place of the grid `EPS_STEPS` that is nearest to a point. */
export function snapToEps(p: Point): Point {
  return { x: Math.round(p.x * EPS_STEPS) / EPS_STEPS, y: Math.round(p.y * EPS_STEPS) / EPS_STEPS };
}

/** A box with its top-left corner at (`x`, `y`). */
export interface Box {
  /** The x coordinate of the left side. */
  readonly x: number;
  /** The y coordinate of the top side. */
  readonly y: number;
  /** The width. */
  readonly w: number;
  /** The height. */
  readonly h: number;
}

/** This function gives the distance between two points. */
export function dist(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** This function gives the center of a box. */
export function center(b: Box): Point {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** This function tells if the point is in the box. A point on an edge of the box is in it. */
export function inBox(p: Point, b: Box): boolean {
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

/** This function gives a box that is larger by `m` on each side. A negative `m` makes the box smaller. */
export function inflate(b: Box, m: number): Box {
  return { x: b.x - m, y: b.y - m, w: Math.max(0, b.w + 2 * m), h: Math.max(0, b.h + 2 * m) };
}

/** This function gives the sum of the lengths of the segments of a polyline. */
export function polylineLength(p: readonly Point[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += dist(p[i - 1]!, p[i]!);
  return s;
}

export { pointSegmentDistance };

/** This function gives the point of a polyline nearest to `p`. The first of two equal points wins. */
export function nearestOnLine(line: readonly Point[], p: Point): Point {
  let best = line[0]!;
  let bestD = dist(p, best);
  for (let i = 1; i < line.length; i++) {
    const q = nearestOnSegment(p, line[i - 1]!, line[i]!);
    const d = dist(p, q);
    if (d < bestD) [best, bestD] = [q, d];
  }
  return best;
}

/**
 * This function tells if the segments `ab` and `cd` cross at one point inside both of them.
 * Segments that only touch at an end, or that are collinear, do not cross.
 * The test is `segmentsCross` of `@mark1russell7/layout-contract`. This wrapper adds the predicate census.
 */
export function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const answer = crossInside(a, b, c, d);
  if (predicateSink !== null) predicateSink.cross("geom.segmentsCross", a, b, c, d, answer);
  return answer;
}

/**
 * This function gives the point where the segments `ab` and `cd` cross inside both, or `undefined`.
 * Segments that only touch at an end, or that are parallel, give `undefined`.
 */
export function crossingPoint(a: Point, b: Point, c: Point, d: Point): Point | undefined {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return undefined;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  const eps = 1e-9;
  return t > eps && t < 1 - eps && u > eps && u < 1 - eps ? { x: a.x + t * rx, y: a.y + t * ry } : undefined;
}

/**
 * This function tells if the segment `ab` goes through the inside of the box.
 * The function clips the segment to the box (Liang-Barsky) and asks for a part longer than `eps`.
 */
export function segmentHitsBox(a: Point, b: Point, box: Box, eps = 1e-6): boolean {
  const x1 = box.x + box.w;
  const y1 = box.y + box.h;
  const answer = hitsRect(a, b, box.x, box.y, x1, y1, eps);
  if (predicateSink !== null) predicateSink.box("geom.segmentHitsBox", a, b, box.x, box.y, x1, y1, eps, answer, box);
  return answer;
}

/** This function tells if the segment `ab` goes through the inside of the box from (`x0`, `y0`) to (`x1`, `y1`). */
export function segmentHitsRect(a: Point, b: Point, x0: number, y0: number, x1: number, y1: number, eps = 1e-6): boolean {
  const answer = hitsRect(a, b, x0, y0, x1, y1, eps);
  if (predicateSink !== null) predicateSink.box("geom.segmentHitsRect", a, b, x0, y0, x1, y1, eps, answer);
  return answer;
}

/**
 * The bound on the rounding of the clipped share of a segment: 16 times the unit roundoff `2^-53`.
 * Each share has a difference and a division, so its relative error is at most 4 unit roundoffs. The shares that decide are at most 1.
 * So the error of the difference of two shares is less than 9 unit roundoffs, and a larger share has the correct sign.
 */
const SHARE_BOUND = 2 ** -49;

/**
 * This function tells if the segment `ab` meets the inside of the box from (`x0`, `y0`) to (`x1`, `y1`), with no rounding.
 * The ranges of `x` and `y` of the segment must meet the inside. Its line must have opposite corners of the box on its two sides.
 * A touch of a side or a corner is not a hit. A segment with no length has no line, so it is not a hit.
 */
function meetsInside(a: Point, b: Point, x0: number, y0: number, x1: number, y1: number): boolean {
  if (Math.max(a.x, b.x) <= x0 || Math.min(a.x, b.x) >= x1 || Math.max(a.y, b.y) <= y0 || Math.min(a.y, b.y) >= y1) return false;
  // The two corners that are farthest from the line are on the diagonal across the direction of the segment.
  const rises = b.x > a.x === b.y > a.y;
  const left = orient2dSign(a.x, a.y, b.x, b.y, x0, rises ? y1 : y0);
  return left !== 0 && left === -orient2dSign(a.x, a.y, b.x, b.y, x1, rises ? y0 : y1);
}

/**
 * This function is the clip test of `segmentHitsRect`, without the hook of the predicate sink.
 * The float shares answer first. A share within `SHARE_BOUND` of 0 can have the wrong sign, so the exact sign of the orientation answers it.
 */
function hitsRect(a: Point, b: Point, x0: number, y0: number, x1: number, y1: number, eps: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  if (dx === 0) {
    if (a.x <= x0 || a.x >= x1) return false;
  } else {
    const ta = (x0 - a.x) / dx;
    const tb = (x1 - a.x) / dx;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 - t1 > SHARE_BOUND) return false;
  }
  if (dy === 0) {
    if (a.y <= y0 || a.y >= y1) return false;
  } else {
    const ta = (y0 - a.y) / dy;
    const tb = (y1 - a.y) / dy;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 - t1 > SHARE_BOUND) return false;
  }
  const share = t1 - t0;
  if (Math.abs(share) <= SHARE_BOUND) {
    if (!meetsInside(a, b, x0, y0, x1, y1)) return false;
    // With no tolerance, each part inside the box is a hit, also a part that the float share does not show.
    if (eps === 0) return true;
  }
  return share * Math.sqrt(dx * dx + dy * dy) > eps;
}

/** This function gives the distance from a point to a box. The distance is 0 when the point is in the box. */
export function pointBoxDistance(p: Point, b: Box): number {
  const qx = Math.max(b.x, Math.min(b.x + b.w, p.x));
  const qy = Math.max(b.y, Math.min(b.y + b.h, p.y));
  return Math.hypot(p.x - qx, p.y - qy);
}

/** This function gives the distance from the segment `ab` to a box. The distance is 0 when they touch. */
export function segmentBoxDistance(a: Point, b: Point, box: Box): number {
  if (segmentHitsBox(a, b, box, 0) || pointBoxDistance(a, box) === 0 || pointBoxDistance(b, box) === 0) return 0;
  const corners: Point[] = [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x, y: box.y + box.h },
    { x: box.x + box.w, y: box.y + box.h },
  ];
  let d = Math.min(pointBoxDistance(a, box), pointBoxDistance(b, box));
  for (const c of corners) d = Math.min(d, pointSegmentDistance(c, a, b));
  return d;
}

/**
 * This function gives the turn at each inner vertex of a polyline, in radians, from -π to π.
 * A positive turn is counterclockwise in a frame with the y axis up. The function skips segments shorter than `eps`.
 */
export function turns(p: readonly Point[], eps = 1e-9): number[] {
  const q: Point[] = [];
  for (const v of p) if (q.length === 0 || dist(q[q.length - 1]!, v) > eps) q.push(v);
  const out: number[] = [];
  for (let i = 1; i + 1 < q.length; i++) {
    const a = q[i - 1]!;
    const b = q[i]!;
    const c = q[i + 1]!;
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    const dt = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
    out.push(Math.atan2(cr, dt));
  }
  return out;
}

/** The options of `dropStraightStops`. */
export interface StraightStopOptions {
  /** With `drop`, a tip where the line turns back on itself goes too, so the drawn line gets shorter. The default is `keep`. */
  readonly turnsBack?: "keep" | "drop";
  /** Two points at this distance or less are one point. The default is 0. */
  readonly same?: number;
}

/** The largest sine of the angle between two legs that make one straight line. */
const STRAIGHT_SINE = 1e-9;

/**
 * This function removes each repeated point of a polyline, and each inner stop on a straight line between its two neighbours.
 * Such a stop is not a bend, so the drawn line does not change. The first and the last point stay.
 * A turn back stays too, unless the option `turnsBack` is `drop`.
 * The test of a straight line is relative to the lengths of the two legs, so it does not depend on the scale.
 * A polyline of two points or more keeps two points, so a route of zero length keeps an end on each node.
 */
export function dropStraightStops(points: readonly Point[], options: StraightStopOptions = {}): Point[] {
  const { turnsBack = "keep", same = 0 } = options;
  const isSame = (a: Point, b: Point): boolean => dist(a, b) <= same;
  const out: Point[] = [];
  for (const p of points) {
    if (out.length > 0 && isSame(p, out[out.length - 1]!)) continue;
    while (out.length >= 2) {
      const a = out[out.length - 2]!;
      const b = out[out.length - 1]!;
      const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, p.x - b.x, p.y - b.y];
      // The test |u × v| ≤ 1e-9·|u|·|v| with squares on both sides, so it needs no square root.
      const cross = ux * vy - uy * vx;
      const straight = cross * cross <= STRAIGHT_SINE * STRAIGHT_SINE * (ux * ux + uy * uy) * (vx * vx + vy * vy);
      if (predicateSink !== null) predicateSink.side("geom.dropStraightStops", b, a, p, straight);
      if (!straight || (turnsBack === "keep" && ux * vx + uy * vy <= 0)) break;
      out.pop();
    }
    // A dropped tip can put the point back on the stop before it.
    if (out.length > 0 && isSame(p, out[out.length - 1]!)) continue;
    out.push(p);
  }
  if (points.length < 2) return out;
  if (out.length === 1) return [points[0]!, points[points.length - 1]!];
  // The last stop can be a point near the end. The end itself stays.
  out[out.length - 1] = points[points.length - 1]!;
  return out;
}

/** This function counts the vertices of a polyline where the direction changes by more than `minTurn` radians. */
export function bendCount(p: readonly Point[], minTurn = 0.05): number {
  return turns(p).filter((t) => Math.abs(t) > minTurn).length;
}

/**
 * This function counts the inflections of a polyline: the changes of the sign of the turn.
 * A turn smaller than `minTurn` radians does not count. Thus a straight part between two turns keeps their signs.
 */
export function inflectionCount(p: readonly Point[], minTurn = 1e-3): number {
  let n = 0;
  let last = 0;
  for (const t of turns(p)) {
    if (Math.abs(t) <= minTurn) continue;
    const s = Math.sign(t);
    if (last !== 0 && s !== last) n++;
    last = s;
  }
  return n;
}

/**
 * This function gives the discrete Fréchet distance between two polylines (Eiter and Mannila, 1994).
 * The cost is O(|p|·|q|) in time and O(|q|) in memory.
 */
export function frechet(p: readonly Point[], q: readonly Point[]): number {
  if (p.length === 0 || q.length === 0) return p.length === q.length ? 0 : Infinity;
  let prev = new Float64Array(q.length);
  let cur = new Float64Array(q.length);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      const d = dist(p[i]!, q[j]!);
      if (i === 0 && j === 0) cur[j] = d;
      else if (i === 0) cur[j] = Math.max(cur[j - 1]!, d);
      else if (j === 0) cur[j] = Math.max(prev[j]!, d);
      else cur[j] = Math.max(Math.min(prev[j]!, prev[j - 1]!, cur[j - 1]!), d);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[q.length - 1]!;
}
