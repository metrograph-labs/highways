/**
 * The curve `elastic` (NAT-026, the same idea as RULE-001): an elastic band (Quinlan and Khatib, 1993) on the polyline of a route.
 * Springs between samples of the route pull it taut, and the boxes near the route push it away.
 * The curve keeps its ends and a lead along each plug normal. It goes through no box that the polyline avoids.
 */
import type { Box, Point } from "../../geom.ts";
import { bandCurve, pushOf } from "../band.ts";
import type { CurveSegment } from "../model.ts";
import type { CurveSpace } from "../space.ts";

/** The options of `elasticCurve`. */
export interface ElasticOptions {
  /** The distance between two samples of the band. The default is 8. */
  readonly step?: number;
  /** The number of steps of the relaxation. 0 gives no band: the curve is the fallback of `elasticCurve`. The default is 40. */
  readonly rounds?: number;
  /** The distance from a box at which the push of the box starts. 0 gives a band with springs only. The default is 12. */
  readonly clearance?: number;
  /** The length of the lead at each end, where the band stays on the polyline. The default is 12. */
  readonly lead?: number;
  /** The outward normal of the plug at the first point. With it, the spline through the band leaves along this normal. */
  readonly startNormal?: Point;
  /** The outward normal of the plug at the last point. With it, the spline through the band comes in against this normal. */
  readonly endNormal?: Point;
  /** The boxes that push the band away, and that the curve must not go through. */
  readonly space?: CurveSpace;
}

/** The options of the curve strategy `elastic`: the options of `elasticCurve` without the context of the route. */
export type ElasticStrategyOptions = Pick<ElasticOptions, "step" | "rounds" | "clearance" | "lead">;

/** The defaults of `elasticCurve`. */
export const ELASTIC_DEFAULTS: Readonly<Required<ElasticStrategyOptions>> = Object.freeze({ step: 8, rounds: 40, clearance: 12, lead: 12 });

/** The weight of the springs in each step. A Jacobi step of the springs is stable below 0.5. */
const PULL = 0.25;
/** The weight of the push of the boxes in each step. */
const PUSH = 0.5;
/**
 * This function relaxes the inner samples of a band. Sample 0 and the last sample do not move.
 * Each step moves a sample by `PULL` times the spring force to its two neighbors, and `PUSH` times the push of the boxes.
 */
export function relaxBand(band: readonly Point[], boxes: readonly Box[], rounds: number, clearance: number): Point[] {
  let x = band.map((q) => ({ x: q.x, y: q.y }));
  for (let r = 0; r < rounds; r++) {
    x = x.map((q, i) => {
      if (i === 0 || i === x.length - 1) return q;
      const a = x[i - 1]!;
      const b = x[i + 1]!;
      const f = clearance > 0 ? pushOf(q, boxes, clearance) : { x: 0, y: 0 };
      return { x: q.x + PULL * (a.x + b.x - 2 * q.x) + PUSH * f.x, y: q.y + PULL * (a.y + b.y - 2 * q.y) + PUSH * f.y };
    });
  }
  return x;
}

/**
 * This function draws the curve `elastic`. The samples of the polyline between its two leads relax as an elastic band.
 * Then a centripetal spline goes through the band.
 * With `space`, the boxes near the band push it away. If the spline goes through a box that the polyline avoids, the band moves back toward the polyline.
 * `bandCurve` gives the fallback for a route with no band and for a band that is not clear.
 */
export function elasticCurve(points: readonly Point[], options: ElasticOptions = {}): CurveSegment[] {
  const rounds = Math.max(0, Math.floor(options.rounds ?? ELASTIC_DEFAULTS.rounds));
  const clearance = Math.max(0, options.clearance ?? ELASTIC_DEFAULTS.clearance);
  return bandCurve(
    points,
    {
      step: rounds === 0 ? Infinity : Math.max(1, options.step ?? ELASTIC_DEFAULTS.step),
      lead: Math.max(0, options.lead ?? ELASTIC_DEFAULTS.lead),
      clearance,
      startNormal: options.startNormal,
      endNormal: options.endNormal,
      space: options.space,
    },
    (band, boxes) => relaxBand(band, boxes, rounds, clearance),
  );
}
