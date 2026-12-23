/**
 * The curve `pick` (WILD-044): each route tries four curves, and a score of the curve measures picks the best one for that route.
 */
import { bendingEnergy, curvatureVariation, curveDeviation } from "../../bench/measures/curves.ts";
import { polylineLength, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { arcCurve } from "../arc/index.ts";
import { clothoidCurve } from "../clothoid/index.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import { sampleCurve } from "../sample.ts";
import { smoothCurve } from "../smooth/index.ts";
import type { CurveSpace } from "../space.ts";
import { splineCurve } from "../spline/index.ts";

/** The options of the curve strategy `pick`. */
export interface PickStrategyOptions {
  /** The weight of the bending energy (C3). The default is 1. */
  readonly bend?: number;
  /** The weight of the variation of the curvature (C4). The default is 0.5. */
  readonly variation?: number;
  /** The weight of the distance from the route (C8). The default is 0.5. */
  readonly deviation?: number;
  /** The largest radius of the corners of the types `arc`, `smooth` and `clothoid`. The default is 12. */
  readonly radius?: number;
}

/** The options of `pickCurve`: the options of the strategy and the context of the route. */
export interface CurvePickOptions extends PickStrategyOptions {
  /** The outward normal of the plug at the first point. Only the type `spline` reads it. */
  readonly startNormal?: Point;
  /** The outward normal of the plug at the last point. Only the type `spline` reads it. */
  readonly endNormal?: Point;
  /** The boxes that the curve must not go through. */
  readonly space?: CurveSpace;
}

/** The defaults of `pickCurve`. */
export const PICK_DEFAULTS: Readonly<Required<PickStrategyOptions>> = Object.freeze({ bend: 1, variation: 0.5, deviation: 0.5, radius: 12 });

/** The declarations of the options of the curve strategy `pick` (WILD-044). */
export const PICK_SCHEMA: OptionSchema<Required<PickStrategyOptions>> = {
  bend: { type: "number", min: 0, max: 1, step: 0.1, marks: [0, 0.5, 1], default: 1, describe: "The weight of the bending energy." },
  variation: { type: "number", min: 0, max: 1, step: 0.1, marks: [0, 0.5, 1], default: 0.5, describe: "The weight of the variation of the curvature." },
  deviation: { type: "number", min: 0, max: 1, step: 0.1, marks: [0, 0.5, 1], default: 0.5, describe: "The weight of the distance from the route." },
  radius: { type: "number", min: 0, max: 48, step: 1, marks: [6, 12, 24], default: 12, describe: "The largest radius of the corners of the types arc, smooth and clothoid." },
};

/** The curve types that a route tries, from the cheapest to the most expensive. */
export const PICK_TYPES: readonly ["arc", "smooth", "clothoid", "spline"] = Object.freeze(["arc", "smooth", "clothoid", "spline"] as const);

/** The name of a curve type that a route tries. */
export type PickType = (typeof PICK_TYPES)[number];

/** The tolerance of the samples without a space. */
const TOLERANCE = 0.25;

/**
 * This function gives the best curve type of a route, and its curve. Each measure divides by its largest value over the four types, so its share is from 0 to 1.
 * The score is the weighted sum of these shares, and the lowest score wins. A tie goes to the cheaper type.
 */
export function pickCurveType(points: readonly Point[], options: CurvePickOptions = {}): { readonly type: PickType; readonly curve: CurveSegment[] } {
  const { bend, variation, deviation, radius } = { ...PICK_DEFAULTS, ...options };
  const space = options.space ? { space: options.space } : {};
  const normals = { ...(options.startNormal ? { startNormal: options.startNormal } : {}), ...(options.endNormal ? { endNormal: options.endNormal } : {}) };
  const p = distinctPoints(points);
  const make: Readonly<Record<PickType, () => CurveSegment[]>> = {
    arc: () => arcCurve(p, { radius, ...space }),
    smooth: () => smoothCurve(p, { radius, ...space }),
    clothoid: () => clothoidCurve(p, { radius, ...space }),
    spline: () => splineCurve(p, { ...normals, ...space }),
  };
  if (p.length < 3) return { type: "arc", curve: make.arc() };
  const tolerance = options.space?.tolerance ?? TOLERANCE;
  const step = Math.max(1, polylineLength(p) / 64);
  const tried = PICK_TYPES.map((type) => {
    const curve = make[type]();
    const drawn = sampleCurve(curve, tolerance);
    return { type, curve, values: [bendingEnergy(drawn, tolerance), curvatureVariation(drawn, tolerance), curveDeviation(drawn, p, step)] };
  });
  const weights = [bend, variation, deviation];
  const most = weights.map((_, k) => Math.max(...tried.map((t) => t.values[k]!)));
  const score = (t: (typeof tried)[number]): number => weights.reduce((s, w, k) => s + (most[k]! > 0 ? (w * t.values[k]!) / most[k]! : 0), 0);
  let best = tried[0]!;
  for (const t of tried) if (score(t) < score(best) - 1e-9) best = t;
  return { type: best.type, curve: best.curve };
}

/** This function draws the curve `pick`: the curve of the type that `pickCurveType` gives. */
export function pickCurve(points: readonly Point[], options: CurvePickOptions = {}): CurveSegment[] {
  return pickCurveType(points, options).curve;
}
