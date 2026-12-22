import { dist, pointSegmentDistance, type Point } from "../../geom.ts";
import { fitPieces } from "../fit.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import { cubicAt, sampleCurve } from "../sample.ts";
import type { CurveSpace } from "../space.ts";

/** The options of `bsplineCurve`. */
export interface BsplineOptions {
  /** The degree of the spline: 2 or 3. The degree 3 has no jump of the curvature. The default is 3. */
  readonly degree?: number;
  /**
   * The distance from a vertex to the two control points that the function adds on its legs. A smaller distance keeps the curve nearer to the vertex.
   * With the value 0, the function adds no control point, so the size of a corner grows with its legs. The default is 12.
   */
  readonly corner?: number;
  /** The weight of each vertex, from 0.25 to 4. A larger weight pulls the curve to the vertex. The default is 1. */
  readonly weight?: number;
  /** The boxes that the curve must not go through. Without it, each corner gets its full size. */
  readonly space?: CurveSpace;
}

/** The options of the curve strategy `bspline`: the options of `bsplineCurve` without the context of the route. */
export type BsplineStrategyOptions = Required<Pick<BsplineOptions, "degree" | "corner" | "weight">>;

/** The defaults of `bsplineCurve`. */
export const BSPLINE_DEFAULTS: Readonly<BsplineStrategyOptions> = Object.freeze({ degree: 3, corner: 12, weight: 1 });

/** The largest distance from the cubic pieces of a span with weights to the true span. */
export const BSPLINE_TOLERANCE = 0.25;
/** The largest number of cubic pieces of one span with weights. */
const MAX_PIECES = 8;
/** The number of times that a corner halves its size before it stays sharp. */
const STEPS = 8;
/** A turn smaller than this angle, in radians, is no corner. A turn nearer to a half turn than this angle stays sharp. */
const FLAT = 1e-6;
/** The size of a corner that gets no added control points. */
const FREE = Infinity;

/** A control point with its weight, in homogeneous coordinates: `(x·w, y·w, w)`. */
type Weighted = readonly [number, number, number];

/**
 * This function gives the Bezier control points of each span of a B-spline with a clamped uniform knot vector.
 * Each inner knot has the multiplicity 1, so a spline of the degree `k` has `k - 1` continuous derivatives.
 * The control points of a span are the values of its polar form at the two knots of the span (Ramshaw, 1989).
 */
export function bsplineSpans(control: readonly Weighted[], degree: number): Weighted[][] {
  const k = Math.min(degree, control.length - 1);
  const spans = control.length - k;
  const knot = (i: number): number => Math.max(0, Math.min(spans, i - k));
  const out: Weighted[][] = [];
  for (let s = 0; s < spans; s++) {
    const piece: Weighted[] = [];
    for (let j = 0; j <= k; j++) {
      // The arguments of the polar form: `k - j` times the start of the span, then `j` times its end.
      let row = control.slice(s, s + k + 1);
      for (let r = 1; r <= k; r++) {
        const u = r <= k - j ? s : s + 1;
        row = row.slice(1).map((q, i): Weighted => {
          const lo = knot(s + r + i);
          const hi = knot(s + k + 1 + i);
          const t = (u - lo) / (hi - lo);
          const o = row[i]!;
          return [o[0] + (q[0] - o[0]) * t, o[1] + (q[1] - o[1]) * t, o[2] + (q[2] - o[2]) * t];
        });
      }
      piece.push(row[0]!);
    }
    out.push(piece);
  }
  return out;
}

const flat = (q: Weighted): Point => ({ x: q[0] / q[2], y: q[1] / q[2] });

/** This function gives the same Bezier curve with one more control point. */
function elevate(b: readonly Weighted[]): Weighted[] {
  const n = b.length;
  return Array.from({ length: n + 1 }, (_, i): Weighted => {
    if (i === 0) return b[0]!;
    if (i === n) return b[n - 1]!;
    const t = i / n;
    const p = b[i - 1]!;
    const q = b[i]!;
    return [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t, q[2] + (p[2] - q[2]) * t];
  });
}

/** This function gives the point and the two derivatives of a rational cubic Bezier curve at `t`. */
function rationalAt(b: readonly Weighted[], t: number): { p: Point; d: Point; dd: Point } {
  const u = 1 - t;
  const at = (c: 0 | 1 | 2): [number, number, number] => {
    const [p, q, r, s] = [b[0]![c], b[1]![c], b[2]![c], b[3]![c]];
    return [
      u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s,
      3 * (u * u * (q - p) + 2 * u * t * (r - q) + t * t * (s - r)),
      6 * (u * (r - 2 * q + p) + t * (s - 2 * r + q)),
    ];
  };
  const [w, w1, w2] = at(2);
  const axis = (c: 0 | 1): [number, number, number] => {
    const [a, a1, a2] = at(c);
    const p = a / w;
    const d = (a1 - w1 * p) / w;
    return [p, d, (a2 - 2 * w1 * d - w2 * p) / w];
  };
  const x = axis(0);
  const y = axis(1);
  return { p: { x: x[0], y: y[0] }, d: { x: x[1], y: y[1] }, dd: { x: x[2], y: y[2] } };
}

/** This function gives the segments of one span. A span on one line is a line, and a span with equal weights is one exact cubic piece. */
function spanSegments(span: readonly Weighted[]): CurveSegment[] {
  let b = [...span];
  while (b.length < 4) b = elevate(b);
  const [p0, p1, p2, p3] = b.map(flat) as [Point, Point, Point, Point];
  if (Math.max(pointSegmentDistance(p1, p0, p3), pointSegmentDistance(p2, p0, p3)) < 1e-9) return [{ kind: "line", to: p3 }];
  if (b.every((q) => Math.abs(q[2] - b[0]![2]) < 1e-12)) return [{ kind: "cubic", c1: p1, c2: p2, to: p3 }];
  const at = (t: number): { p: Point; d: Point; dd: Point } => rationalAt(b, t);
  const dense = Array.from({ length: 65 }, (_, i) => at(i / 64).p);
  for (let n = 1; ; n *= 2) {
    const pieces = fitPieces(at, n);
    let from = p0;
    const good =
      n >= MAX_PIECES ||
      pieces.every((q) => {
        for (let i = 1; i < 8; i++) {
          const c = cubicAt(from, q.c1, q.c2, q.to, i / 8);
          if (!dense.some((r, m) => m > 0 && pointSegmentDistance(c, dense[m - 1]!, r) <= BSPLINE_TOLERANCE)) return false;
        }
        from = q.to;
        return true;
      });
    if (good) return pieces.map((q) => ({ kind: "cubic", ...q }));
  }
}

/** This function gives the polyline without the inner points that make no turn. Such a point changes the knots, and not the shape of the route. */
function corners(p: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const [i, q] of p.entries()) {
    const a = out[out.length - 1];
    const b = p[i + 1];
    if (a && b && Math.abs(turnAt(a, q, b)) < FLAT) continue;
    out.push(q);
  }
  return out;
}

/** This function gives the turn of the polyline `(a, v, b)` at `v`, in radians. */
function turnAt(a: Point, v: Point, b: Point): number {
  const u = { x: v.x - a.x, y: v.y - a.y };
  const w = { x: b.x - v.x, y: b.y - v.y };
  return Math.atan2(u.x * w.y - u.y * w.x, u.x * w.x + u.y * w.y);
}

/**
 * This function draws a B-spline with the polyline as its control polygon (F11 of the note CURVES). The curve cuts each corner, and it does not go through a vertex.
 * The knots are clamped. So the curve starts at the first point along the first leg, and it ends at the last point along the last leg.
 * With the degree 3 and the weight 1, the curve is C2, so it has no jump of the curvature.
 *
 * Each vertex gets two more control points on its legs, `corner` from the vertex and at most at the middle of a leg. They hold the size of the corner.
 * With a `weight` other than 1, the spline is a NURBS, and cubic pieces draw it within `BSPLINE_TOLERANCE`.
 *
 * With `space`, the function makes the size of a corner smaller while the curve near it goes through a box that the polyline avoids.
 * A corner with no clear size keeps its vertex, and the two sides of it are straight there.
 */
export function bsplineCurve(points: readonly Point[], options: BsplineOptions = {}): CurveSegment[] {
  const p = corners(distinctPoints(points));
  if (p.length === 0) return [];
  const start: CurveSegment = { kind: "move", to: p[0]! };
  if (p.length === 1) return [start];
  if (p.length === 2) return [start, { kind: "line", to: p[1]! }];
  const degree = Math.max(2, Math.min(3, Math.round(options.degree ?? BSPLINE_DEFAULTS.degree)));
  const corner = Math.max(0, options.corner ?? BSPLINE_DEFAULTS.corner);
  const weight = Math.max(1e-3, options.weight ?? BSPLINE_DEFAULTS.weight);
  const half = p.map((v, i) => (i === 0 || i === p.length - 1 ? 0 : Math.min(dist(p[i - 1]!, v), dist(v, p[i + 1]!)) / 2));
  // The size of each corner: 0 keeps the vertex, and FREE adds no control point.
  const size = p.map((v, i) => {
    if (i === 0 || i === p.length - 1) return 0;
    if (Math.PI - Math.abs(turnAt(p[i - 1]!, v, p[i + 1]!)) < FLAT) return 0;
    return corner === 0 ? FREE : Math.min(corner, half[i]!);
  });

  /** The function `draw` gives the spans of the curve, each with the first and the last polyline vertex that its control points use. */
  const draw = (): { readonly segments: CurveSegment[]; readonly from: number; readonly to: number }[] => {
    const control: Weighted[] = [];
    const owner: number[] = [];
    const add = (q: Point, i: number, w: number): void => {
      const last = control[control.length - 1];
      // Two corners that meet in the middle of a leg share one control point.
      if (w === 1 && last && last[2] === 1 && dist({ x: last[0], y: last[1] }, q) < 1e-9 && owner[owner.length - 1] !== i) return;
      control.push([q.x * w, q.y * w, w]);
      owner.push(i);
    };
    p.forEach((v, i) => {
      if (i === 0 || i === p.length - 1) return add(v, i, 1);
      const s = size[i]!;
      if (s === FREE) return add(v, i, weight);
      if (s === 0) {
        // A control point of the multiplicity of the degree puts the curve on the vertex.
        for (let k = 0; k < degree; k++) add(v, i, 1);
        return;
      }
      const a = p[i - 1]!;
      const b = p[i + 1]!;
      const la = dist(a, v);
      const lb = dist(v, b);
      add({ x: v.x + ((a.x - v.x) * s) / la, y: v.y + ((a.y - v.y) * s) / la }, i, 1);
      add(v, i, weight);
      add({ x: v.x + ((b.x - v.x) * s) / lb, y: v.y + ((b.y - v.y) * s) / lb }, i, 1);
    });
    const k = Math.min(degree, control.length - 1);
    return bsplineSpans(control, degree).map((span, s) => ({ segments: spanSegments(span), from: owner[s]!, to: owner[s + k]! }));
  };

  let spans = draw();
  const { space } = options;
  // Each round only makes corners smaller. After the last round, a corner near a hit keeps its vertex, so the loop ends.
  for (let round = 0; space && round <= STEPS + p.length; round++) {
    let at = p[0]!;
    const shrink = new Set<number>();
    for (const span of spans) {
      const drawn = sampleCurve([{ kind: "move", to: at }, ...span.segments], space.tolerance);
      if (space.addsHit(drawn, p)) for (let i = span.from; i <= span.to; i++) if (size[i]! > 0) shrink.add(i);
      at = span.segments[span.segments.length - 1]!.to;
    }
    if (shrink.size === 0) break;
    for (const i of shrink) size[i] = round >= STEPS ? 0 : Math.min(size[i]!, 2 * half[i]!) / 2;
    spans = draw();
  }
  return [start, ...spans.flatMap((s) => s.segments).filter((s, i, all) => i === 0 || s.kind !== "line" || dist(s.to, all[i - 1]!.to) > 1e-9)];
}
