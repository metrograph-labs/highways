/**
 * The curve `optical` (WILD-043): the lanes of a bundle are a little farther apart at the middle of a bend, as type has optical kerning.
 * Two lanes look nearer to each other on a tight bend than on a straight leg with the same spacing.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { highwayLane, type LaneInput } from "../highway/lane.ts";
import type { CurveSegment } from "../model.ts";

/** The options of the curve strategy `optical`. */
export interface OpticalOptions {
  /** The radius of the center line at a bend. The default is 12. */
  readonly radius?: number;
  /** The smallest radius of each lane. The default is 4. */
  readonly minRadius?: number;
  /** The gain of the spacing. A bend with the radius `R` has the spacing `s · (1 + gain · s / R)` at its middle. The default is 1. */
  readonly gain?: number;
  /** The largest spacing on a bend, as a multiple of the lane spacing. The default is 1.5. */
  readonly cap?: number;
}

/** The defaults of `opticalCurve`. */
export const OPTICAL_DEFAULTS: Readonly<Required<OpticalOptions>> = Object.freeze({ radius: 12, minRadius: 4, gain: 1, cap: 1.5 });

/** The declarations of the options of the curve strategy `optical` (WILD-043). */
export const OPTICAL_SCHEMA: OptionSchema<Required<OpticalOptions>> = {
  radius: { type: "number", min: 0, max: 48, step: 1, default: 12, describe: "The radius of the center line at a bend of a bundle." },
  minRadius: { type: "number", min: 0, max: 24, step: 1, default: 4, describe: "The smallest radius of a lane at a bend, a merge or a split." },
  gain: { type: "number", min: 0, max: 4, step: 0.25, marks: [0, 0.5, 1, 2], default: 1, describe: "The gain of the lane spacing on a bend. The value 0 gives the curve `highway`." },
  cap: { type: "number", min: 1, max: 2, step: 0.1, default: 1.5, describe: "The largest spacing on a bend, as a multiple of the lane spacing." },
};

/**
 * This function gives the curve of one lane, with more space between the lanes at the middle of each bend of a bundle.
 * The center line keeps its radius of the curve `highway`.
 * No arc of an inner lane is smaller than with `highway`. No arc of an outer lane is smaller than the arc of the center line.
 * A bend with less room gets less extra space. A route that is no lane gets the curve of `arc`.
 */
export function opticalCurve(input: LaneInput, options: OpticalOptions = {}): CurveSegment[] {
  const { radius, minRadius, gain, cap } = { ...OPTICAL_DEFAULTS, ...options };
  return highwayLane(input, { radius, minRadius, optical: { gain, cap } });
}
