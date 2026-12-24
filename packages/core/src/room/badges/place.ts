/**
 * The places of the count badges (EDA-042). A host shows the count of a shared segment as a small square badge.
 * A badge slides along its line, as the label of a line on a map does. It stops where it covers no box, no crossing and no other badge.
 */
import { crossingPoint, polylineLength, type Box, type Point } from "../../geom.ts";
import { Grid } from "../../grid.ts";

/** A line that can have a badge. A segment of `segmentsOf` is such a line. */
export interface BadgeLine {
  readonly id: string;
  readonly points: readonly Point[];
  /** The number of edges in the line. */
  readonly count: number;
}

/** The options of `placeBadges`. */
export interface BadgeOptions {
  /** The side of a badge, in units of the board. The default is 16. */
  readonly badgeSize?: number;
  /** The least count of a line with a badge. The default is 2. */
  readonly minCount?: number;
}

/** One badge at its place. */
export interface Badge {
  /** The id of its line. */
  readonly line: string;
  readonly box: Box;
  /** The distance of the center of the badge from its line, as a share of its side. The value 0 is a badge on the middle of the line. */
  readonly shift: number;
}

/** The badges with a free place, and the ids of the lines with no free place. */
export interface BadgePlan {
  readonly badges: readonly Badge[];
  readonly missing: readonly string[];
}

/** The default options of the badges. */
export const BADGE_DEFAULTS: Readonly<Required<BadgeOptions>> = Object.freeze({ badgeSize: 16, minCount: 2 });

/** The distances that the center of a badge can have from its line, as shares of its side. The line stays below the badge at each one. */
export const BADGE_SHIFTS: readonly number[] = [0, 0.25, -0.25, 0.375, -0.375];

const EPS = 1e-6;
/** Two blocked parts that meet within this distance leave one free point between them. */
const TOUCH = 1e-9;

/** This function gives the square with the center `p` and the half side `half`. */
const square = (p: Point, half: number): Box => ({ x: p.x - half, y: p.y - half, w: 2 * half, h: 2 * half });

/**
 * This function gives the part of a straight line that is inside a box, as distances from `a` in the direction (`ux`, `uy`).
 * The part can start before `a` and end after `length`. A line with no part between the two gives `undefined`.
 */
function inside(a: Point, ux: number, uy: number, length: number, b: Box): [number, number] | undefined {
  let from = -Infinity;
  let to = Infinity;
  for (const [p, u, lo, hi] of [
    [a.x, ux, b.x, b.x + b.w],
    [a.y, uy, b.y, b.y + b.h],
  ] as const) {
    if (Math.abs(u) < 1e-12) {
      if (p <= lo + EPS || p >= hi - EPS) return undefined;
      continue;
    }
    const s = (lo - p) / u;
    const t = (hi - p) / u;
    from = Math.max(from, Math.min(s, t));
    to = Math.min(to, Math.max(s, t));
  }
  return to - from > EPS && to > EPS && from < length - EPS ? [from, to] : undefined;
}

/** A free place on a line: its distance along the line from the middle of the line, and its point. */
interface Place {
  readonly off: number;
  readonly point: Point;
}

/**
 * This function gives the free place nearest to the middle of a line, and the length of all free parts of the line.
 * The function `near` gives the boxes that the center of a badge must stay out of.
 */
function freePlace(points: readonly Point[], shift: number, near: (area: Box) => readonly Box[]): { readonly place: Place | undefined; readonly free: number } {
  const middle = polylineLength(points) / 2;
  let place: Place | undefined;
  let free = 0;
  let start = 0;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1]!, points[i]!];
    const length = Math.sqrt((q.x - p.x) ** 2 + (q.y - p.y) ** 2);
    if (length < EPS) continue;
    const ux = (q.x - p.x) / length;
    const uy = (q.y - p.y) / length;
    const a = { x: p.x - uy * shift, y: p.y + ux * shift };
    const b = { x: a.x + ux * length, y: a.y + uy * length };
    const cuts = near({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) })
      .flatMap((box) => {
        const part = inside(a, ux, uy, length, box);
        return part ? [part] : [];
      })
      .sort((s, t) => s[0] - t[0]);
    let at = 0;
    const open = (to: number): void => {
      // One point between two boxes that touch the badge is a free place also. The end of a leg inside a box is not.
      if (to < at - TOUCH) return;
      free += Math.max(0, to - at);
      const best = Math.min(to, Math.max(at, middle - start));
      const off = start + best - middle;
      if (!place || Math.abs(off) < Math.abs(place.off) - EPS) place = { off, point: { x: a.x + ux * best, y: a.y + uy * best } };
    };
    for (const [from, to] of cuts) {
      open(from);
      at = Math.max(at, to);
    }
    open(length);
    start += length;
  }
  return { place, free };
}

/** This function gives the crossings between the lines. A line that ends on another line has no crossing there. */
export function lineCrossings(lines: readonly Pick<BadgeLine, "points">[]): Point[] {
  interface Leg {
    readonly line: number;
    readonly a: Point;
    readonly b: Point;
  }
  const legs = lines.flatMap(({ points }, line) => points.slice(1).map((b, i): Leg => ({ line, a: points[i]!, b })));
  const mean = legs.reduce((s, l) => s + polylineLength([l.a, l.b]), 0) / Math.max(1, legs.length);
  const grid = new Grid<Leg>(Math.max(1, mean));
  const out: Point[] = [];
  for (const leg of legs) {
    grid.querySegment(leg.a, leg.b, 0, (other) => {
      const p = other.line === leg.line ? undefined : crossingPoint(leg.a, leg.b, other.a, other.b);
      if (p) out.push(p);
    });
    grid.addSegment(leg, leg.a, leg.b);
  }
  return out;
}

/**
 * This function gives each line with `minCount` edges or more a place for its badge (EDA-042).
 * The place is the free point nearest to the middle of the line. A badge with no free place on its line moves a little to the side (`BADGE_SHIFTS`).
 * The line with the shortest free part goes first, because the other lines have more places to go to.
 * A badge covers no box, no crossing and no other badge. A line with no such place is in `missing`, and its host can show the count in a tooltip.
 */
export function placeBadges(lines: readonly BadgeLine[], boxes: readonly Box[], options: BadgeOptions = {}): BadgePlan {
  const { badgeSize = BADGE_DEFAULTS.badgeSize, minCount = BADGE_DEFAULTS.minCount } = options;
  const half = badgeSize / 2;
  const blocks = new Grid<Box>(Math.max(1, 4 * badgeSize));
  // The center of a badge stays out of each box made larger by half of the badge.
  const block = (b: Box): void => {
    const wide = { x: b.x - half, y: b.y - half, w: b.w + 2 * half, h: b.h + 2 * half };
    blocks.add(wide, wide);
  };
  boxes.forEach(block);
  lineCrossings(lines).forEach((p) => block({ ...p, w: 0, h: 0 }));
  const near = (area: Box): Box[] => {
    const out: Box[] = [];
    blocks.query(area, (b) => void out.push(b));
    return out;
  };
  const wide = lines.filter((l) => l.count >= minCount && polylineLength(l.points) > EPS).map((l) => ({ l, free: freePlace(l.points, 0, near).free }));
  wide.sort((u, v) => u.free - v.free || (u.l.id < v.l.id ? -1 : u.l.id > v.l.id ? 1 : 0));
  const badges: Badge[] = [];
  const missing: string[] = [];
  for (const { l } of wide) {
    let found: Badge | undefined;
    for (const shift of BADGE_SHIFTS) {
      const { place } = freePlace(l.points, shift * badgeSize, near);
      if (!place) continue;
      found = { line: l.id, box: square(place.point, half), shift };
      break;
    }
    if (!found) {
      missing.push(l.id);
      continue;
    }
    badges.push(found);
    block(found.box);
  }
  return { badges, missing };
}
