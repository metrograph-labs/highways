/**
 * The curve `rod` (RULE-007): a route is a discrete elastic rod (Bergou and others, 2008). The bending energy spreads each sharp turn over the samples near it.
 * A projection keeps the clearance to the boxes, so the rod does not cut into a box when it bends.
 */
import type { Box, Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { bandCurve, pushOf } from "../band.ts";
import type { CurveSegment } from "../model.ts";
import type { CurveSpace } from "../space.ts";

/** The options of the curve strategy `rod`. */
export interface RodStrategyOptions {
  /** The distance between two samples of the rod. The default is 6. */
  readonly step?: number;
  /** The number of steps of the descent. 0 gives the fallback of `bandCurve`. The default is 80. */
  readonly rounds?: number;
  /** The stiffness of the rod in each step, from 0 to 1. 1 is the largest stable step. The default is 0.8. */
  readonly bend?: number;
  /** The least distance from a sample to a box, where the polyline has that distance. The default is 4. */
  readonly clearance?: number;
  /** The length of the lead at each end, where the rod stays on the polyline. The default is 12. */
  readonly lead?: number;
}

/** The options of `rodCurve`: the options of the strategy and the context of the route. */
export interface RodOptions extends RodStrategyOptions {
  /** The outward normal of the plug at the first point. */
  readonly startNormal?: Point;
  /** The outward normal of the plug at the last point. */
  readonly endNormal?: Point;
  /** The boxes that the curve must not go through. */
  readonly space?: CurveSpace;
}

/** The defaults of `rodCurve`. */
export const ROD_DEFAULTS: Readonly<Required<RodStrategyOptions>> = Object.freeze({ step: 6, rounds: 80, bend: 0.8, clearance: 4, lead: 12 });

/** The declarations of the options of the curve strategy `rod` (RULE-007). */
export const ROD_SCHEMA: OptionSchema<Required<RodStrategyOptions>> = {
  step: { type: "number", min: 2, max: 16, step: 1, marks: [2, 4, 8], default: 6, describe: "The distance between two samples of the rod." },
  rounds: { type: "integer", min: 0, max: 200, step: 10, marks: [20, 80, 200], default: 80, describe: "The number of steps of the descent." },
  bend: { type: "number", min: 0.1, max: 1, step: 0.1, default: 0.8, describe: "The stiffness of the rod in each step. The value 1 is the largest stable step." },
  clearance: { type: "number", min: 0, max: 16, step: 1, marks: [0, 4, 8], default: 4, describe: "The least distance from a sample to a box, where the polyline has that distance." },
  lead: { type: "number", min: 0, max: 24, step: 2, marks: [0, 12], default: 12, describe: "The length of the lead at each end, where the rod stays on the polyline." },
};

/** The largest stable weight of one step of the bending force. The largest eigenvalue of the fourth difference is 16, and a stable step is below `2 / 16`. */
const STABLE = 0.12;

/**
 * This function bends the inner samples of a rod. The first two and the last two samples do not move, so the rod keeps its tangents there.
 * The energy is the sum of the squared second differences. For even samples and small turns, it is the bending energy of a discrete rod.
 * Each step goes down its gradient, the fourth difference. Then the projection puts each sample out of the clearance of the boxes.
 */
export function bendRod(rod: readonly Point[], boxes: readonly Box[], rounds: number, bend: number, clearance: number): Point[] {
  let x = rod.map((q) => ({ x: q.x, y: q.y }));
  const k = STABLE * Math.min(1, Math.max(0, bend));
  const last = x.length - 1;
  for (let r = 0; r < rounds && last >= 4; r++) {
    x = x.map((q, i) => {
      if (i < 2 || i > last - 2) return q;
      const force = (a: "x" | "y"): number => x[i - 2]![a] - 4 * x[i - 1]![a] + 6 * q[a] - 4 * x[i + 1]![a] + x[i + 2]![a];
      const to = { x: q.x - k * force("x"), y: q.y - k * force("y") };
      const out = clearance > 0 ? pushOf(to, boxes, clearance) : { x: 0, y: 0 };
      return { x: to.x + out.x, y: to.y + out.y };
    });
  }
  return x;
}

/**
 * This function draws the curve `rod`. The samples of the polyline between its two leads bend as an elastic rod (`bendRod`).
 * Then a centripetal spline goes through the samples. `bandCurve` moves the rod back toward the polyline when the spline goes through a new box.
 */
export function rodCurve(points: readonly Point[], options: RodOptions = {}): CurveSegment[] {
  const { step, rounds, bend, clearance, lead } = { ...ROD_DEFAULTS, ...options };
  const count = Math.max(0, Math.floor(rounds));
  const { startNormal, endNormal, space } = options;
  return bandCurve(points, { step: count === 0 ? Infinity : Math.max(1, step), lead: Math.max(0, lead), clearance, startNormal, endNormal, space }, (band, boxes) => bendRod(band, boxes, count, bend, clearance));
}
