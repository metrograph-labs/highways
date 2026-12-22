import { dist, pointSegmentDistance, type Point } from "../../geom.ts";
import { fitPieces, type CubicPiece } from "../fit.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import { cubicAt } from "../sample.ts";
import { fitCorner, type CurveSpace } from "../space.ts";

/** The options of `superellipseCurve`. */
export interface SuperellipseOptions {
  /** The distance from the vertex to each end of a corner. At a right angle with the exponent 2, it is the radius of the arc. The default is 12. */
  readonly radius?: number;
  /** The exponent of the superellipse, from 2 to 8. The value 2 gives an arc of an ellipse, and 4 gives a squircle. The default is 4. */
  readonly exponent?: number;
  /** The boxes that the curve must not go through. Without it, each corner gets the largest size that fits on its legs. */
  readonly space?: CurveSpace;
}

/** The options of the curve strategy `superellipse`: the options of `superellipseCurve` without the context of the route. */
export type SuperellipseStrategyOptions = Required<Pick<SuperellipseOptions, "radius" | "exponent">>;

/** The defaults of `superellipseCurve`. */
export const SUPERELLIPSE_DEFAULTS: Readonly<SuperellipseStrategyOptions> = Object.freeze({ radius: 12, exponent: 4 });

/** The smallest and the largest exponent. Below 2, the curvature at an end of a corner has no limit. */
const EXPONENT_RANGE = [2, 8] as const;
/** The largest distance from the cubic pieces to the true superellipse. */
export const SUPERELLIPSE_TOLERANCE = 0.25;
/** The largest number of cubic pieces of one half of a corner. */
const MAX_PIECES = 8;
/** The number of samples of each piece that measure the error of a fit. */
const SAMPLES = 8;
/** A turn smaller than this angle, in radians, is no corner. A turn nearer to a half turn than this angle stays sharp. */
const FLAT = 1e-6;

/**
 * This function gives `x` to the power `e` for a positive `x`. It uses `exp` and `log`, not `Math.pow`.
 * In Node.js, `Math.pow` gives different last bits on Linux and on Windows.
 */
const power = (x: number, e: number): number => (x <= 0 ? (e === 0 ? 1 : 0) : Math.exp(e * Math.log(x)));

/**
 * This function gives one half of a superellipse corner as a function of `t`, from the end `a` on a leg to the diagonal.
 * The corner is `|x|^n + |y|^n = 1` in the frame with the center `a + b - v`. An affine map puts it on the two legs.
 */
function halfCorner(a: Point, v: Point, b: Point, n: number): (t: number) => { p: Point; d: Point; dd: Point } {
  // The axes of the frame: from the center to `a`, and from the center to `b`.
  const ax = { x: v.x - b.x, y: v.y - b.y };
  const bx = { x: v.x - a.x, y: v.y - a.y };
  const o = { x: a.x + b.x - v.x, y: a.y + b.y - v.y };
  const top = power(2, -1 / n);
  return (t) => {
    const y = t * top;
    const x = power(1 - power(y, n), 1 / n);
    const d1 = -power(y, n - 1) * power(x, 1 - n);
    const d2 = -(n - 1) * power(y, n - 2) * power(x, 1 - 2 * n);
    return {
      p: { x: o.x + ax.x * x + bx.x * y, y: o.y + ax.y * x + bx.y * y },
      d: { x: (ax.x * d1 + bx.x) * top, y: (ax.y * d1 + bx.y) * top },
      dd: { x: ax.x * d2 * top * top, y: ax.y * d2 * top * top },
    };
  };
}

/** This function gives the fewest cubic pieces that stay within `tolerance` of one half of a corner. The first piece starts at `from`. */
function halfPieces(at: (t: number) => { p: Point; d: Point; dd: Point }, from: Point, tolerance: number): readonly CubicPiece[] {
  let dense: Point[] | undefined;
  for (let n = 1; ; n *= 2) {
    const pieces = fitPieces(at, n);
    if (n >= MAX_PIECES) return pieces;
    const line = (dense ??= Array.from({ length: 65 }, (_, i) => at(i / 64).p));
    let start = from;
    const good = pieces.every((q) => {
      for (let k = 1; k < SAMPLES; k++) {
        const c = cubicAt(start, q.c1, q.c2, q.to, k / SAMPLES);
        if (!line.some((r, i) => i > 0 && pointSegmentDistance(c, line[i - 1]!, r) <= tolerance)) return false;
      }
      start = q.to;
      return true;
    });
    if (good) return pieces;
  }
}

/**
 * This function gives the cubic pieces of a superellipse corner from `a` to `b`, with the vertex `v` (F5 of the note CURVES).
 * The curve leaves `a` along its leg and comes into `b` along the second leg. The two halves meet on the diagonal with one tangent and one curvature.
 */
export function superellipseCorner(a: Point, v: Point, b: Point, exponent: number): CurveSegment[] {
  const n = Math.max(EXPONENT_RANGE[0], Math.min(EXPONENT_RANGE[1], exponent));
  const first = halfPieces(halfCorner(a, v, b, n), a, SUPERELLIPSE_TOLERANCE);
  const second = halfPieces(halfCorner(b, v, a, n), b, SUPERELLIPSE_TOLERANCE);
  const out: CurveSegment[] = first.map((q) => ({ kind: "cubic", c1: q.c1, c2: q.c2, to: q.to }));
  // The second half starts at `b`, so its pieces go back in the reverse order.
  for (let k = second.length - 1; k >= 0; k--) out.push({ kind: "cubic", c1: second[k]!.c2, c2: second[k]!.c1, to: k === 0 ? b : second[k - 1]!.to });
  return out;
}

/**
 * This function rounds each inner vertex of a polyline with a quarter of a superellipse. With the exponent 4, the corner is a squircle.
 * With an exponent above 2, the curvature is 0 at each end of the corner, so the curve is G2 with its legs.
 * A larger exponent keeps the curve nearer to the vertex.
 *
 * The ends of each corner stay on the first half of each leg, so the ends of the polyline stay.
 * With `space`, the size of a corner shrinks until its corner triangle overlaps no box that the polyline avoids.
 */
export function superellipseCurve(points: readonly Point[], options: SuperellipseOptions = {}): CurveSegment[] {
  const p = distinctPoints(points);
  if (p.length === 0) return [];
  const radius = Math.max(0, options.radius ?? SUPERELLIPSE_DEFAULTS.radius);
  const exponent = options.exponent ?? SUPERELLIPSE_DEFAULTS.exponent;
  const out: CurveSegment[] = [{ kind: "move", to: p[0]! }];
  for (let i = 1; i + 1 < p.length; i++) {
    const a = p[i - 1]!;
    const v = p[i]!;
    const b = p[i + 1]!;
    const la = dist(a, v);
    const lb = dist(v, b);
    const u = { x: (v.x - a.x) / la, y: (v.y - a.y) / la };
    const w = { x: (b.x - v.x) / lb, y: (b.y - v.y) / lb };
    const turn = Math.abs(Math.atan2(u.x * w.y - u.y * w.x, u.x * w.x + u.y * w.y));
    if (turn < FLAT || Math.PI - turn < FLAT) {
      out.push({ kind: "line", to: v });
      continue;
    }
    const triangle = (s: number): [Point, Point, Point] => [
      { x: v.x - u.x * s, y: v.y - u.y * s },
      v,
      { x: v.x + w.x * s, y: v.y + w.y * s },
    ];
    const s = fitCorner(options.space, Math.min(radius, la / 2, lb / 2), triangle, (r) => [
      { kind: "move", to: triangle(r)[0] },
      ...superellipseCorner(...triangle(r), exponent),
    ]);
    if (s <= 0) {
      out.push({ kind: "line", to: v });
      continue;
    }
    const corner = triangle(s);
    if (dist(corner[0], out[out.length - 1]!.to) > 1e-9) out.push({ kind: "line", to: corner[0] });
    out.push(...superellipseCorner(...corner, exponent));
  }
  if (p.length > 1) out.push({ kind: "line", to: p[p.length - 1]! });
  return out;
}
