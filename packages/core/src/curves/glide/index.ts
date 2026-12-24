/**
 * The curve `glide` (WILD-041): a lane that joins or leaves a bundle glides to its new offset. A voice moves to the nearest note of the next chord in the same way.
 * The length of the glide grows with the shift, so a large shift does not bend more than a small one. The bends are the bends of the curve `highway`.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { highwayLane, type LaneInput } from "../highway/lane.ts";
import type { CurveSegment } from "../model.ts";

/** The options of the curve strategy `glide`. */
export interface GlideOptions {
  /** The radius of the bends, and the smallest radius of a glide that has room for it. The default is 12. */
  readonly radius?: number;
  /** The smallest radius of each lane. The default is 4. */
  readonly minRadius?: number;
  /** The smallest length of a glide, in units of the board. The default is 20. */
  readonly length?: number;
  /** The length of a glide for each unit of its shift. The default is 8. */
  readonly slope?: number;
}

/** The defaults of `glideCurve`. */
export const GLIDE_DEFAULTS: Readonly<Required<GlideOptions>> = Object.freeze({ radius: 12, minRadius: 4, length: 20, slope: 8 });

/** The declarations of the options of the curve strategy `glide` (WILD-041). */
export const GLIDE_SCHEMA: OptionSchema<Required<GlideOptions>> = {
  radius: { type: "number", min: 0, max: 48, step: 1, default: 12, describe: "The radius of the bends, and the smallest radius of a glide that has room for it." },
  minRadius: { type: "number", min: 0, max: 24, step: 1, default: 4, describe: "The smallest radius of a lane at a bend, a merge or a split." },
  length: { type: "number", min: 2, max: 40, step: 1, marks: [2, 8, 20], default: 20, describe: "The smallest length of a glide." },
  slope: { type: "number", min: 0, max: 16, step: 1, marks: [2, 4, 8], default: 8, describe: "The length of a glide for each unit of its shift." },
};

/**
 * This function gives the curve of one lane, where each S curve has the length `max(length, slope · shift)`.
 * The glide is a quintic, so the curvature has no jump. A glide has at least the length of the quintic of `highway`, and a leg with less room gets a shorter glide.
 * A route that is no lane gets the curve of `arc`.
 */
export function glideCurve(input: LaneInput, options: GlideOptions = {}): CurveSegment[] {
  const { radius, minRadius, length, slope } = { ...GLIDE_DEFAULTS, ...options };
  return highwayLane(input, { radius, minRadius, jog: "quintic", glide: { length, slope } });
}
