import { boundsOf, convexCorners, pointInRings, pointSegmentDistance, ringCentroid, segmentsCross, type Region, type Ring } from "@mark1russell7/layout-contract";
import { roundCorners, tangentCorner } from "./discs.ts";
import type { Box, Point } from "./geom.ts";
import type { Node } from "./model.ts";

/** The outline of a node whose true shape is a polygon, an ellipse or a part of its box, in the coordinates of the plane. */
export interface Outline {
  /** The rings that the sight tests read, by the even-odd rule. The first ring is the outer ring, and each other ring is a hole. */
  readonly rings: readonly Ring[];
  /** The rings that give the corners of the corner graph. They hold the shape inside. For a polygon they are `rings`. */
  readonly frame: readonly Ring[];
  /** This flag is true when the shape is convex and has no hole. */
  readonly convex: boolean;
  /** The exact ellipse, when the shape is an ellipse. */
  readonly ellipse?: { readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number };
}

/** The number of sides of the polygon around an ellipse that the sight tests read. The polygon is at most 0.5 % larger than the ellipse on each axis. */
export const ELLIPSE_SIDES = 32;
/** The number of corners that an ellipse gives to the corner graph, as a disc does. It divides `ELLIPSE_SIDES`, so the frame holds the sight polygon. */
export const ELLIPSE_CORNERS = 8;

/** The part of a shape that can lie outside its box, as a fraction of the box. It covers the rounding of the coordinates. */
const FIT = 1e-9;
/** The length of a segment inside an outline that the sight test forgives with no pad. This is the default `eps` of `segmentHitsRect`. */
const SIGHT_EPS = 1e-6;
/** The steps of the search of `boxInOutline`. */
const HALVINGS = 24;

/** The polygon that the sight tests read and the polygon of the corner graph, around the unit circle. */
const ROUND_SIDES = roundCorners(ELLIPSE_SIDES);
const ROUND_FRAME = roundCorners(ELLIPSE_CORNERS);

/** This function gives the polygon around an ellipse from a polygon around the unit circle. Each side touches the ellipse. The sides at the top, the right, the bottom and the left are on its bounding box. */
function aroundEllipse(cx: number, cy: number, rx: number, ry: number, round: readonly Point[]): Ring {
  return round.map((c) => [cx + rx * c.x, cy + ry * c.y] as const);
}

/** This function gives the length of a vector. A square root gives the same bits on each platform, and `Math.hypot` does not. */
function lengthOf(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

/** This function gives two times the signed area of a ring. The sign tells the direction of its corners. */
function turnArea(ring: Ring): number {
  let twice = 0;
  ring.forEach(([x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length]!;
    twice += x * v - u * y;
  });
  return twice;
}

/** This function gives the ring at the place of the box, with no corner two times in a row. */
function placeRing(ring: Ring, x: number, y: number): Ring {
  const last = ring[ring.length - 1];
  return ring.filter((p, i) => {
    const before = i === 0 ? last! : ring[i - 1]!;
    return p[0] !== before[0] || p[1] !== before[1];
  }).map(([u, v]) => [x + u, y + v] as const);
}

/** This function tells if each number of a region is finite. */
function isFiniteRegion(r: Region): boolean {
  if (r.kind === "polygon") return [r.points, ...(r.holes ?? [])].every((ring) => ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
  return Object.values(r).every((v) => typeof v !== "number" || Number.isFinite(v));
}

/**
 * This function gives the outline of a node, or `undefined` when the node is its box or a circle. `discOf` reads a circle.
 * A shape that does not lie inside its box breaks the contract of `Node.shape`, and a shape with no area is no obstacle to read. The two give `undefined`, so the node stays a box.
 */
export function outlineOf(n: Node): Outline | undefined {
  const { shape } = n;
  if (shape === undefined || shape.kind === "circle" || !isFiniteRegion(shape)) return undefined;
  const { x, y, w, h } = n.box;
  const slack = FIT * Math.max(w, h);
  const b = boundsOf(shape);
  if (!(b.w > 0 && b.h > 0 && b.x >= -slack && b.y >= -slack && b.x + b.w <= w + slack && b.y + b.h <= h + slack)) return undefined;
  if (shape.kind === "ellipse") {
    const { rx, ry } = shape;
    const [cx, cy] = [x + shape.cx, y + shape.cy];
    return { rings: [aroundEllipse(cx, cy, rx, ry, ROUND_SIDES)], frame: [aroundEllipse(cx, cy, rx, ry, ROUND_FRAME)], convex: true, ellipse: { cx, cy, rx, ry } };
  }
  const convex = convexCorners(shape);
  if (shape.kind === "rect") {
    // A rectangle that is the whole box has nothing to add to the box.
    if (b.x <= slack && b.y <= slack && b.w >= w - 2 * slack && b.h >= h - 2 * slack) return undefined;
    const rings = [placeRing(convex!, x, y)];
    return { rings, frame: rings, convex: true };
  }
  const outer = placeRing(shape.points, x, y);
  if (outer.length < 3 || turnArea(outer) === 0) return undefined;
  const holes = (shape.holes ?? []).map((ring) => placeRing(ring, x, y)).filter((ring) => ring.length > 2 && turnArea(ring) !== 0);
  const rings = [outer, ...holes];
  return { rings, frame: rings, convex: convex !== undefined };
}

/** This function gives each side of the rings to `visit`, until `visit` gives `true`. It tells if a call gave `true`. */
function someSide(rings: readonly Ring[], visit: (c: Point, d: Point) => boolean): boolean {
  for (const ring of rings) {
    let c = { x: ring[ring.length - 1]![0], y: ring[ring.length - 1]![1] };
    for (const [x, y] of ring) {
      const d = { x, y };
      if (visit(c, d)) return true;
      c = d;
    }
  }
  return false;
}

/** This function tells if the segments `ab` and `cd` are nearer than `pad`. */
function nearer(a: Point, b: Point, c: Point, d: Point, pad: number): boolean {
  return (
    pointSegmentDistance(a, c, d) < pad || pointSegmentDistance(b, c, d) < pad || pointSegmentDistance(c, a, b) < pad || pointSegmentDistance(d, a, b) < pad || segmentsCross(a, b, c, d)
  );
}

/** This function tells if the point is inside the outline, made larger by `pad`. A point in a hole is outside. */
export function pointInOutline(p: Point, o: Outline, pad: number): boolean {
  return pointInRings(p.x, p.y, o.rings) || (pad > 0 && someSide(o.rings, (c, d) => pointSegmentDistance(p, c, d) < pad));
}

/** This function tells if the point is inside the outline or on one of its sides. */
export function outlineHolds(p: Point, o: Outline): boolean {
  return pointInRings(p.x, p.y, o.rings) || someSide(o.rings, (c, d) => pointSegmentDistance(p, c, d) === 0);
}

/** This function tells if the segment `ab` goes into the outline, made larger by `pad`. A touch does not count, as for a box. */
export function segmentHitsOutline(a: Point, b: Point, o: Outline, pad: number): boolean {
  // A segment that crosses no side is inside with its first end or not at all.
  if (pad > 0) return pointInRings(a.x, a.y, o.rings) || someSide(o.rings, (c, d) => nearer(a, b, c, d, pad));
  return longestInside(a, b, o.rings, SIGHT_EPS) > SIGHT_EPS;
}

/**
 * This function tells if the segment `ab` goes through the outline, by the rule of the measure `through`.
 * A part of the segment longer than `tolerance` is inside the shape made `tolerance` smaller. An ellipse is exact here.
 */
export function segmentThroughOutline(a: Point, b: Point, o: Outline, tolerance: number): boolean {
  const e = o.ellipse;
  if (e === undefined) return longestInside(a, b, o.rings, tolerance) > tolerance;
  const [rx, ry] = [e.rx - tolerance, e.ry - tolerance];
  if (!(rx > 0 && ry > 0)) return false;
  // In units of the two radii, the ellipse is the circle of radius 1. The share of the segment in it is the same.
  const ux = (a.x - e.cx) / rx;
  const uy = (a.y - e.cy) / ry;
  const [t0, t1] = roots(ux, uy, (b.x - a.x) / rx, (b.y - a.y) / ry, 1);
  return (Math.min(1, t1) - Math.max(0, t0)) * lengthOf(b.x - a.x, b.y - a.y) > tolerance;
}

/** This function gives the two places where the line `u + t * v` crosses the circle of radius `r` around the origin. No crossing gives an empty range. */
function roots(ux: number, uy: number, vx: number, vy: number, r: number): readonly [number, number] {
  const vv = vx * vx + vy * vy;
  const uv = ux * vx + uy * vy;
  const root = uv * uv - vv * (ux * ux + uy * uy - r * r);
  if (!(vv > 0 && root > 0)) return [Infinity, -Infinity];
  const s = Math.sqrt(root);
  return [(-uv - s) / vv, (-uv + s) / vv];
}

/**
 * This function gives the length of the longest part of the segment `ab` in the rings made smaller by `inset`.
 * The state changes only where the segment crosses a side, a line at `inset` from a side, or a circle of `inset` around a corner.
 * So the middle of each part between two such places tells the state of the whole part.
 */
function longestInside(a: Point, b: Point, rings: readonly Ring[], inset: number): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = lengthOf(dx, dy);
  if (!(length > 0)) return 0;
  const cuts = [0, 1];
  const cut = (t: number): void => {
    if (t > 0 && t < 1) cuts.push(t);
  };
  someSide(rings, (c, d) => {
    const ex = d.x - c.x;
    const ey = d.y - c.y;
    const across = dx * ey - dy * ex;
    const off = (c.x - a.x) * ey - (c.y - a.y) * ex;
    const wide = inset * lengthOf(ex, ey);
    if (across !== 0) for (const w of [-wide, 0, wide]) cut((off + w) / across);
    for (const t of roots(a.x - d.x, a.y - d.y, dx, dy, inset)) cut(t);
    return false;
  });
  cuts.sort((s, t) => s - t);
  let longest = 0;
  let run = 0;
  for (let i = 1; i < cuts.length; i++) {
    const t = (cuts[i - 1]! + cuts[i]!) / 2;
    const p = { x: a.x + t * dx, y: a.y + t * dy };
    const inside = pointInRings(p.x, p.y, rings) && !someSide(rings, (c, d) => pointSegmentDistance(p, c, d) < inset);
    run = inside ? run + (cuts[i]! - cuts[i - 1]!) * length : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/**
 * This function gives the points of the corner graph around an outline, at `margin` from it.
 * Each corner that points out of the shape gives one point for each 90 degrees of its turn, or a part of them. So a right corner gives the corner of a box, and a sharp corner gives two points near it.
 * A way along these points keeps the whole margin. A corner that points into the shape gives no point, because no short way bends there.
 */
export function outlineCorners(o: Outline, margin: number): Point[] {
  const out: Point[] = [];
  o.frame.forEach((given, at) => {
    // The shape is on the left of each side: the outer ring turns left, and a hole turns right.
    const ring = turnArea(given) > 0 === (at === 0) ? given : [...given].reverse();
    ring.forEach(([x, y], i) => {
      const [px, py] = ring[(i + ring.length - 1) % ring.length]!;
      const [qx, qy] = ring[(i + 1) % ring.length]!;
      const [ax, ay, bx, by] = [x - px, y - py, qx - x, qy - y];
      // The directions out of the shape on the two sides of the corner, and the sine and the cosine of the turn between them.
      const [la, lb] = [lengthOf(ax, ay), lengthOf(bx, by)];
      const [u, v] = [{ x: ay / la, y: -ax / la }, { x: by / lb, y: -bx / lb }];
      const sine = u.x * v.y - u.y * v.x;
      const cosine = u.x * v.x + u.y * v.y;
      if (cosine > 0 ? !(sine > FIT) : !(sine >= 0)) return;
      const push = (from: Point, to: Point): void => {
        const c = tangentCorner(from, to);
        out.push({ x: x + margin * c.x, y: y + margin * c.y });
      };
      if (cosine >= -FIT) {
        push(u, v);
        return;
      }
      // The direction in the middle is a quarter turn back from the line between the two ends. That line is long here, also for a turn of 180 degrees.
      const [mx, my] = [v.y - u.y, u.x - v.x];
      const middle = { x: mx / lengthOf(mx, my), y: my / lengthOf(mx, my) };
      push(u, middle);
      push(middle, v);
    });
  });
  return out;
}

/**
 * This function gives a box that lies inside the outline when both get `pad`, or `undefined` when the search finds no such box.
 * The labels of the free regions and the shadows read boxes only. A smaller box, or none, costs more sight tests, and it changes no link.
 * The search makes the bounding box smaller around the centroid. It reads a convex shape only, because there the 4 corners tell the state of the whole box.
 */
export function boxInOutline(o: Outline, pad: number): Box | undefined {
  if (!o.convex) return undefined;
  const ring = o.rings[0]!;
  const c = ringCentroid(ring);
  const b = boundsOf({ kind: "polygon", points: ring });
  const boxAt = (s: number): Box => ({ x: c.x - (s * b.w) / 2, y: c.y - (s * b.h) / 2, w: s * b.w, h: s * b.h });
  const holds = (k: Box): boolean =>
    [k.x - pad, k.x + k.w + pad].every((x) => [k.y - pad, k.y + k.h + pad].every((y) => pointInOutline({ x, y }, o, pad)));
  let low = 0;
  let high = 1;
  for (let i = 0; i < HALVINGS; i++) {
    const s = (low + high) / 2;
    if (holds(boxAt(s))) low = s;
    else high = s;
  }
  return low > 0 ? boxAt(low) : undefined;
}
