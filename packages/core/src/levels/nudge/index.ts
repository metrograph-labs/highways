/**
 * The level strategy `nudge` (RULE-061): the parallel legs of the links of a zoom level push each other to even gaps.
 */
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level } from "../../model.ts";
import { NUDGE_DEFAULTS, NUDGE_SCHEMA, nudgeRoutes, type NudgeOptions } from "../../routers/nudge/index.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { depthLevels } from "../depths/index.ts";
import { moveLinks } from "../links.ts";

/** The options of the level strategy `nudge`. The gaps are those of the router `nudge`. */
export interface LinkNudgeOptions extends NudgeOptions {
  /** The work limit: a level with more links keeps the links of `depths`. The default is 2,000. */
  readonly most: number;
}

/** The default options of the level strategy `nudge`. */
export const LINK_NUDGE_DEFAULTS: Readonly<LinkNudgeOptions> = Object.freeze({ ...NUDGE_DEFAULTS, most: 2000 });

/** The declarations of the options of the level strategy `nudge` (RULE-061). */
export const LINK_NUDGE_SCHEMA: OptionSchema<LinkNudgeOptions> = {
  ...NUDGE_SCHEMA,
  most: { type: "integer", min: 0, max: 100_000, step: 100, marks: [500, 2000], default: 2000, describe: "A level with more links keeps the links of `depths`." },
};

/**
 * This function gives the zoom levels of the level strategy `nudge` (RULE-061).
 * They are the levels of `depths`, with even gaps between the parallel legs of the links.
 * The items, the ends of the links and the last level do not change. A link that then goes through one more group keeps its own way (`moveLinks`).
 */
export function nudgeLevels(input: LevelInput, options: Partial<LinkNudgeOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { reach, lane, spacing, most, ...link } = { ...LINK_NUDGE_DEFAULTS, ...options };
  return moveLinks(depthLevels(input, link), ({ graph, routes }) => (routes.length > most ? [] : nudgeRoutes(graph, routes, { reach, lane, spacing })));
}
