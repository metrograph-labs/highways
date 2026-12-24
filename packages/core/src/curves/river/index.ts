/**
 * The curve `river` (EDA-016): the lanes that go from one bundle to the next bundle in the same order shift as a river. They keep their distance.
 * All lanes of a river bend about the same two centers. So the shift of a wide bundle is longer than the shift of one lane. The bends are the bends of the curve `highway`.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { highwayLane, type LaneInput } from "../highway/lane.ts";
import type { CurveSegment } from "../model.ts";

/** The options of the curve strategy `river`. */
export interface RiverOptions {
  /** The radius of the bends and of the middle lane of a river. The default is 12. */
  readonly radius?: number;
  /** The smallest radius of the inner lane of a river with room for it. The default is 4. */
  readonly minRadius?: number;
}

/** The defaults of `riverCurve`. */
export const RIVER_DEFAULTS: Readonly<Required<RiverOptions>> = Object.freeze({ radius: 12, minRadius: 4 });

/** The declarations of the options of the curve strategy `river` (EDA-016). */
export const RIVER_SCHEMA: OptionSchema<Required<RiverOptions>> = {
  radius: { type: "number", min: 0, max: 48, step: 1, default: 12, describe: "The radius of the bends, and of the middle lane of a river." },
  minRadius: { type: "number", min: 1, max: 24, step: 1, default: 4, describe: "The smallest radius of the inner lane of a river that has room for it." },
};

/**
 * This function gives the curve of one lane, where the lanes of a merge shift as a river. The lane spacing comes from the board of the lanes.
 * A river that has no room gives the S curves of `highway`. A route that is no lane gets the curve of `arc`.
 */
export function riverCurve(input: LaneInput, options: RiverOptions = {}): CurveSegment[] {
  const { radius, minRadius } = { ...RIVER_DEFAULTS, ...options };
  return highwayLane(input, { radius, minRadius, river: true });
}
