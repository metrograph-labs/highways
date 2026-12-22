import { GUTTER_BEND_COST } from "../routers/gutter.ts";
import { LANE_STRETCH_DEFAULTS } from "../lane-orders/stretch/index.ts";
import { PICK } from "../pick.ts";
import type { OptionHolder } from "./options.ts";
import { GUTTER_SCHEMA, LANE_STRETCH_SCHEMA, PICK_SCHEMA } from "./schemas.ts";

export { GUTTER_SCHEMA, LANE_STRETCH_SCHEMA, PICK_SCHEMA };

/** The options of a function that is not a strategy, with one sentence that tells what they set. */
export interface OptionRecord<O extends object = object> extends OptionHolder<O> {
  /** One sentence that tells which function takes the options. A chooser shows it. */
  readonly describe: string;
}

/** The thresholds of `pickLevel`: the default is `PICK`, and the ranges are in `PICK_SCHEMA`. */
const pickRecord: OptionRecord<typeof PICK> = Object.freeze({
  name: "pick",
  describe: "The far-view thresholds of `pickLevel`, in pixels on the screen.",
  defaults: PICK,
  schema: PICK_SCHEMA,
});

/** The options of `gutterRoutes`, for a host that calls the function directly. */
const gutterRecord: OptionRecord<{ readonly bendCost?: number; readonly laneGap?: number }> = Object.freeze({
  name: "gutter",
  describe: "The options of `gutterRoutes`: orthogonal routes in the free room of a frame.",
  defaults: Object.freeze({ bendCost: GUTTER_BEND_COST, laneGap: 5 }),
  schema: GUTTER_SCHEMA,
});

/** The options of the stretch order, for a host that calls the function directly. */
const laneStretchRecord: OptionRecord<typeof LANE_STRETCH_DEFAULTS> = Object.freeze({
  name: "lane-stretch",
  describe: "The options of the stretch order: one lane order for each stretch of runs.",
  defaults: LANE_STRETCH_DEFAULTS,
  schema: LANE_STRETCH_SCHEMA,
});

/**
 * The option records that no strategy holds. A chooser lists them next to the strategies of a registry.
 * `listOptions`, `checkOptions` and `clampOptions` take each record as they take a strategy.
 */
export const OPTION_RECORDS: readonly OptionRecord[] = Object.freeze([pickRecord, gutterRecord, laneStretchRecord]);
