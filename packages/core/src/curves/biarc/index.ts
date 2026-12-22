import { dist, type Point } from "../../geom.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import { fitCorner, type CurveSpace } from "../space.ts";

/** The rule that selects the joint of a biarc. */
export type BiarcJoint = "equal" | "incenter";

/** The options of `biarcCurve`. */
export interface BiarcOptions {
  /** The radius of a corner where the two legs have room for it. The default is 12. */
  readonly radius?: number;
  /**
   * The joint of the two arcs of a corner. With `equal`, the two arcs have equal tangent lengths.
   * With `incenter`, the joint is the incenter of the corner triangle, so its tangent is parallel to the chord. The default is `equal`.
   */
  readonly joint?: BiarcJoint;
  /** The boxes that the curve must not go through. Without it, each corner gets the largest size that fits on its legs. */
  readonly space?: CurveSpace;
}

/** The options of the curve strategy `biarc`: the options of `biarcCurve` without the context of the route. */
export type BiarcStrategyOptions = Required<Pick<BiarcOptions, "radius" | "joint">>;

/** The defaults of `biarcCurve`. */
export const BIARC_DEFAULTS: Readonly<BiarcStrategyOptions> = Object.freeze({ radius: 12, joint: "equal" });

/** A turn smaller than this angle, in radians, is no corner. A turn nearer to a half turn than this angle stays sharp. */
const FLAT = 1e-6;

const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;

/** This function gives the arc from `from` to `to` that leaves `from` along the unit tangent `t`. An arc with no turn is a line. */
function arcAlong(from: Point, t: Point, to: Point): CurveSegment {
  const d = { x: to.x - from.x, y: to.y - from.y };
  // The angle from the tangent to the chord is half of the turn of the arc.
  const half = Math.atan2(cross(t, d), dot(t, d));
  if (Math.abs(half) < 1e-9) return { kind: "line", to };
  const signed = dist(from, to) / (2 * Math.sin(half));
  const center = { x: from.x - t.y * signed, y: from.y + t.x * signed };
  return { kind: "arc", center, radius: Math.abs(signed), start: Math.atan2(from.y - center.y, from.x - center.x), sweep: 2 * half, to };
}

/**
 * This function joins two points of a corner with two circular arcs that share one tangent at their joint (F8 of the note CURVES).
 * The curve leaves `a` along the unit tangent `t0` and comes into `b` along the unit tangent `t1`.
 * The two lines of the tangents must meet at the vertex of a corner between `a` and `b`.
 */
export function biarc(a: Point, t0: Point, b: Point, t1: Point, joint: BiarcJoint = "equal"): [CurveSegment, CurveSegment] {
  const v = { x: b.x - a.x, y: b.y - a.y };
  const chord = dist(a, b);
  let j: Point;
  if (joint === "incenter") {
    // The incenter of the triangle of the corner. The chord has the angles `p` and `q` to the two tangents.
    const p = Math.atan2(cross(t0, v), dot(t0, v));
    const q = Math.atan2(cross(v, t1), dot(v, t1));
    const s = (chord * Math.sin(q / 2)) / Math.sin((p + q) / 2);
    const u = { x: v.x / chord, y: v.y / chord };
    const c = Math.cos(-p / 2);
    const k = Math.sin(-p / 2);
    j = { x: a.x + (u.x * c - u.y * k) * s, y: a.y + (u.x * k + u.y * c) * s };
  } else {
    // With equal tangent lengths α, the two inner control points are 2α apart. This gives a quadratic equation with one positive root.
    const m = 2 * (1 - dot(t0, t1));
    const n = 2 * (dot(v, t0) + dot(v, t1));
    const c = chord * chord;
    const alpha = (2 * c) / (n + Math.sqrt(n * n + 4 * m * c));
    j = { x: (a.x + t0.x * alpha + b.x - t1.x * alpha) / 2, y: (a.y + t0.y * alpha + b.y - t1.y * alpha) / 2 };
  }
  // The second arc is the arc from `b` back to the joint, in the reverse direction.
  const back = arcAlong(b, { x: -t1.x, y: -t1.y }, j);
  const second: CurveSegment =
    back.kind === "arc" ? { ...back, start: Math.atan2(j.y - back.center.y, j.x - back.center.x), sweep: -back.sweep, to: b } : { kind: "line", to: b };
  return [arcAlong(a, t0, j), second];
}

/**
 * This function rounds each inner vertex of a polyline with a biarc: two circular arcs with one tangent at their joint.
 * Each end of the corner has its own tangent length. It is the tangent length of an arc of `radius`, or half of its leg when the leg is shorter.
 * So a short leg does not make the corner small on a long leg, as it does for `arcCurve`. With room on the two legs, the result is the arc of `arcCurve`.
 *
 * Each piece is a circular arc, so a parallel lane has an exact offset: the concentric arcs.
 * With `space`, the size of a corner shrinks until its corner triangle overlaps no box that the polyline avoids.
 */
export function biarcCurve(points: readonly Point[], options: BiarcOptions = {}): CurveSegment[] {
  const p = distinctPoints(points);
  if (p.length === 0) return [];
  const radius = Math.max(0, options.radius ?? BIARC_DEFAULTS.radius);
  const joint = options.joint ?? BIARC_DEFAULTS.joint;
  const out: CurveSegment[] = [{ kind: "move", to: p[0]! }];
  for (let i = 1; i + 1 < p.length; i++) {
    const a = p[i - 1]!;
    const v = p[i]!;
    const b = p[i + 1]!;
    const la = dist(a, v);
    const lb = dist(v, b);
    const u = { x: (v.x - a.x) / la, y: (v.y - a.y) / la };
    const w = { x: (b.x - v.x) / lb, y: (b.y - v.y) / lb };
    const turn = Math.abs(Math.atan2(cross(u, w), dot(u, w)));
    if (turn < FLAT || Math.PI - turn < FLAT) {
      out.push({ kind: "line", to: v });
      continue;
    }
    const k = Math.tan(turn / 2);
    const ends = (r: number): [Point, Point] => {
      const t0 = Math.min(r * k, la / 2);
      const t1 = Math.min(r * k, lb / 2);
      return [
        { x: v.x - u.x * t0, y: v.y - u.y * t0 },
        { x: v.x + w.x * t1, y: v.y + w.y * t1 },
      ];
    };
    const piece = (r: number): CurveSegment[] => biarc(ends(r)[0], u, ends(r)[1], w, joint);
    const r = fitCorner(
      options.space,
      Math.min(radius, Math.max(la, lb) / (2 * k)),
      (s) => [ends(s)[0], v, ends(s)[1]],
      (s) => [{ kind: "move", to: ends(s)[0] }, ...piece(s)],
    );
    if (r <= 0) {
      out.push({ kind: "line", to: v });
      continue;
    }
    const [p1] = ends(r);
    if (dist(p1, out[out.length - 1]!.to) > 1e-9) out.push({ kind: "line", to: p1 });
    out.push(...piece(r));
  }
  if (p.length > 1) {
    const last = p[p.length - 1]!;
    if (p.length === 2 || dist(last, out[out.length - 1]!.to) > 1e-9) out.push({ kind: "line", to: last });
  }
  return out;
}
