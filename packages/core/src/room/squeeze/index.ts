/**
 * The room strategy `squeeze` (WILD-019): the lanes of a gap move closer before the gap opens. A gap opens only for the lanes that do not fit at the least spacing.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { boardSpan, roomDemand, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";

/** The options of the room strategy `squeeze`. The option `spacing` is the spacing that a gap with free width keeps. */
export interface SqueezeOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap" | "maxGrowth"> {
  /** The least distance between two lanes of a gap that opens. It is at most `spacing`. The default is 2. */
  readonly floor?: number;
}

/** The default options of the room strategy `squeeze`. */
export const SQUEEZE_DEFAULTS: Readonly<Required<Pick<SqueezeOptions, "floor">>> = Object.freeze({ floor: 2 });

/** The declarations of the own options of the room strategy `squeeze` (WILD-019). The other options are the options of `routes`. */
export const SQUEEZE_OWN_SCHEMA: OptionSchema<Required<Pick<SqueezeOptions, "floor">>> = {
  floor: { type: "number", min: 1, max: 6, step: 0.5, marks: [1, 2, 3, 4], default: 2, describe: "The least distance between two lanes of a gap that opens. It is at most the spacing." },
};

/** The number of halvings of the search for the common spacing. */
const HALVINGS = 20;

/**
 * This function gives the gaps of the room strategy `squeeze`. The lanes come from one probe of the links, as in `routes`.
 * The need of a gap is `gutter + lanes × floor`, and not less than its width. So a gap that holds its lanes at the floor does not open.
 *
 * When the growth of an axis passes `maxGrowth`, all gaps of the axis get one smaller spacing: the largest one in the limit.
 * `routes` cuts each growth by one factor in its place, so there a gap with free width gives nothing to a full gap.
 * The function `gapLanes` puts the lanes of a narrow gap closer, so the gaps need no new field for the spacing.
 */
export function squeezeRoom(items: readonly Boxed[], links: readonly RoomLink[], options: SqueezeOptions = {}): Gap[] {
  const { floor = SQUEEZE_DEFAULTS.floor, maxGrowth = Infinity, ...room } = options;
  const { gutter = 8, spacing = 4 } = room;
  const least = Math.min(floor, spacing);
  const gaps = roomDemand(items, links, room);
  const needAt = (g: Gap, s: number): number => Math.max(g.width, gutter + g.lanes * s);
  const common = new Map(
    (["x", "y"] as const).map((axis) => {
      const own = gaps.filter((g) => g.axis === axis);
      const budget = Math.max(0, maxGrowth) * boardSpan(items, axis);
      const growth = (s: number): number => own.reduce((t, g) => t + needAt(g, s) - g.width, 0);
      if (growth(least) <= budget) return [axis, least];
      let [low, high] = [0, least];
      for (let k = 0; k < HALVINGS; k++) {
        const mid = (low + high) / 2;
        if (growth(mid) <= budget) low = mid;
        else high = mid;
      }
      return [axis, low];
    }),
  );
  return gaps.map((g) => ({ ...g, need: needAt(g, common.get(g.axis)!) }));
}
