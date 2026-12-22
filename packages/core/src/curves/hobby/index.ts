import { dist, type Point } from "../../geom.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import { fitSize, type CurveSpace } from "../space.ts";

/** The options of `hobbyCurve`. */
export interface HobbyOptions {
  /** The tension of each piece, from 0.75 to 4. A larger tension pulls the curve toward the polyline. The default is 1. */
  readonly tension?: number;
  /** The curl at each end without a normal, from 0 to 4. The value 0 gives an end with no curvature. The value 1 gives an end near a circular arc. The default is 1. */
  readonly curl?: number;
  /** The outward normal of the plug at the first point. With it, the curve leaves the first point along this normal. */
  readonly startNormal?: Point;
  /** The outward normal of the plug at the last point. With it, the curve comes into the last point against this normal. */
  readonly endNormal?: Point;
  /** The boxes that the curve must not go through. Without it, each piece gets its full handles. */
  readonly space?: CurveSpace;
}

/** The options of the curve strategy `hobby`: the options of `hobbyCurve` without the context of the route. */
export type HobbyStrategyOptions = Required<Pick<HobbyOptions, "tension" | "curl">>;

/** The defaults of `hobbyCurve`. */
export const HOBBY_DEFAULTS: Readonly<HobbyStrategyOptions> = Object.freeze({ tension: 1, curl: 1 });

/** The smallest and the largest tension of MetaPost. Outside them, the handles are not useful. */
const TENSION_RANGE = [0.75, 4] as const;
/** The largest handle of a piece, as a share of its leg. A sharp turn asks for a longer handle, which makes a loop. */
const MAX_HANDLE = 1;

/** This function gives the angle from the direction `a` to the direction `b`, from -π to π. */
const angleOf = (a: Point, b: Point): number => Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);

/** This function turns the direction `q` by the angle `a`. */
const rotate = (q: Point, a: number): Point => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: q.x * c - q.y * s, y: q.x * s + q.y * c };
};

/**
 * This function gives the length of the first handle of a piece, as a share of its leg (Hobby, 1986).
 * The curve leaves the leg at the angle `theta` and comes in at the angle `phi`.
 */
export function hobbyVelocity(theta: number, phi: number): number {
  const st = Math.sin(theta);
  const sp = Math.sin(phi);
  const ct = Math.cos(theta);
  const cp = Math.cos(phi);
  const up = 2 + Math.SQRT2 * (st - sp / 16) * (sp - st / 16) * (ct - cp);
  const down = 3 * (1 + ((Math.sqrt(5) - 1) / 2) * ct + ((3 - Math.sqrt(5)) / 2) * cp);
  return Math.max(0, Math.min(MAX_HANDLE, up / down));
}

/**
 * This function gives the angle of the tangent out of each point, from the leg after that point.
 * At the last point, the angle is from the leg before it. The mock curvature is the same on the two sides of each inner point.
 * The unknowns make a tridiagonal system, so one pass solves it.
 */
function tangentAngles(legs: readonly Point[], len: readonly number[], tension: number, curl: number, options: HobbyOptions): number[] {
  const n = legs.length;
  const a = 1 / tension;
  const b = 3 - a;
  // The turn of the polyline at each point. The two ends have no turn.
  const psi = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? 0 : angleOf(legs[i - 1]!, legs[i]!)));
  // The rows: low·θ(i-1) + mid·θ(i) + high·θ(i+1) = right.
  const near = b + curl * a;
  const far = a + curl * b;
  const high: number[] = [];
  const right: number[] = [];
  const push = (low: number, mid: number, up: number, r: number): void => {
    const i = high.length;
    const m = i === 0 ? mid : mid - low * high[i - 1]!;
    high.push(up / m);
    right.push((i === 0 ? r : r - low * right[i - 1]!) / m);
  };
  if (options.startNormal) push(0, 1, 0, angleOf(legs[0]!, options.startNormal));
  else push(0, near, far, -far * psi[1]!);
  for (let i = 1; i < n; i++) {
    const p = 1 / len[i - 1]!;
    const q = 1 / len[i]!;
    push(a * p, b * (p + q), a * q, -b * psi[i]! * p - a * psi[i + 1]! * q);
  }
  if (options.endNormal) push(0, 1, 0, angleOf(legs[n - 1]!, { x: -options.endNormal.x, y: -options.endNormal.y }));
  else push(far, near, 0, 0);
  const theta = [...right];
  for (let i = n - 1; i >= 0; i--) theta[i] = right[i]! - high[i]! * theta[i + 1]!;
  return theta;
}

/**
 * This function draws a Hobby curve through the points of a polyline (F10 of the note CURVES), as METAFONT and MetaPost do.
 * It goes through each point, and its tangent has one direction on the two sides of a point.
 * The function selects the tangents so that the mock curvature is continuous. Thus the true curvature has only a small jump at a point.
 * Each piece between two points is one cubic Bezier curve.
 *
 * With `space`, the function makes the handles of a piece shorter until the piece goes through no box that its leg avoids.
 * A piece with no handle is the straight leg.
 */
export function hobbyCurve(points: readonly Point[], options: HobbyOptions = {}): CurveSegment[] {
  const p = distinctPoints(points);
  if (p.length === 0) return [];
  const out: CurveSegment[] = [{ kind: "move", to: p[0]! }];
  const n = p.length - 1;
  if (n === 0) return out;
  if (n === 1 && !options.startNormal && !options.endNormal) return [...out, { kind: "line", to: p[1]! }];
  const tension = Math.max(TENSION_RANGE[0], Math.min(TENSION_RANGE[1], options.tension ?? HOBBY_DEFAULTS.tension));
  const curl = Math.max(0, options.curl ?? HOBBY_DEFAULTS.curl);
  const legs = p.slice(1).map((q, i) => ({ x: q.x - p[i]!.x, y: q.y - p[i]!.y }));
  const theta = tangentAngles(legs, p.slice(1).map((q, i) => dist(p[i]!, q)), tension, curl, options);
  for (let i = 0; i < n; i++) {
    const a = p[i]!;
    const b = p[i + 1]!;
    const leg = legs[i]!;
    const out0 = theta[i]!;
    // The angle into the point i + 1. The angles of a point and the turn of the polyline there add up to 0.
    const in1 = i + 1 === n ? -theta[n]! : -angleOf(leg, legs[i + 1]!) - theta[i + 1]!;
    const u = rotate(leg, out0);
    const w = rotate(leg, -in1);
    const h0 = hobbyVelocity(out0, in1) / tension;
    const h1 = hobbyVelocity(in1, out0) / tension;
    const piece = (s: number): CurveSegment[] => [
      { kind: "move", to: a },
      { kind: "cubic", c1: { x: a.x + u.x * h0 * s, y: a.y + u.y * h0 * s }, c2: { x: b.x - w.x * h1 * s, y: b.y - w.y * h1 * s }, to: b },
    ];
    const s = fitSize(options.space, 1, () => [a, b], piece);
    out.push(s > 0 ? piece(s)[1]! : { kind: "line", to: b });
  }
  return out;
}
