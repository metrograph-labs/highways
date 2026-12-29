/**
 * The level strategy `repel` (RULE-060): the groups of a zoom level push its links, the links push each other, and springs keep them smooth.
 */
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level } from "../../model.ts";
import { legsOf, relaxRoutes, simplify, type RelaxOptions } from "../../routers/physics.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { depthLevels } from "../depths/index.ts";
import { moveLinks } from "../links.ts";

/** The options of the level strategy `repel`. The forces are those of the router `repel`. */
export interface LinkRepelOptions extends RelaxOptions {
  /** The work limit: the largest number of moves of a point at each level. A level with more points takes fewer steps. The default is 1,000,000. */
  readonly moves: number;
}

/** The default options of the level strategy `repel`. */
export const LINK_REPEL_DEFAULTS: Readonly<LinkRepelOptions> = Object.freeze({ iterations: 30, leg: 12, clearance: 16, boxPush: 1, gap: 12, edgePush: 1, spring: 0.5, moves: 1_000_000 });

/** The declarations of the options of the level strategy `repel` (RULE-060). */
export const LINK_REPEL_SCHEMA: OptionSchema<LinkRepelOptions> = {
  iterations: { type: "integer", min: 0, max: 200, step: 10, marks: [0, 30, 100], default: 30, describe: "The largest number of the steps of the forces." },
  leg: { type: "number", min: 2, max: 64, step: 1, marks: [6, 12, 24], default: 12, describe: "The largest length of a leg after the resampling." },
  clearance: { type: "number", min: 2, max: 64, step: 2, marks: [8, 16, 32], default: 16, describe: "The distance up to which a group pushes a point." },
  boxPush: { type: "number", min: 0, max: 4, step: 0.25, marks: [0, 1, 2], default: 1, describe: "The weight of the push of the groups." },
  gap: { type: "number", min: 1, max: 64, step: 1, marks: [6, 12, 24], default: 12, describe: "The distance up to which a point of another link pushes a point." },
  edgePush: { type: "number", min: 0, max: 4, step: 0.25, marks: [0, 1, 2], default: 1, describe: "The weight of the push between the links." },
  spring: { type: "number", min: 0, max: 1, step: 0.05, marks: [0.2, 0.5, 0.8], default: 0.5, describe: "The weight of the spring that pulls each point to the middle of its neighbors." },
  moves: { type: "integer", min: 0, max: 100_000_000, step: 10_000, marks: [100_000, 1_000_000], default: 1_000_000, describe: "The largest number of moves of a point at each level." },
};

/** The largest distance in units of the board between a point of a link and the polyline of the forces. */
const SIMPLIFY = 0.25;

/**
 * This function gives the zoom levels of the level strategy `repel`: the levels of `depths`, with the forces of `relaxRoutes` on the links (RULE-060).
 * The items, the ends of the links and the last level do not change. A link that then goes through one more group keeps its own way (`moveLinks`).
 */
export function repelLevels(input: LevelInput, options: Partial<LinkRepelOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { iterations, leg, clearance, boxPush, gap, edgePush, spring, moves, ...link } = { ...LINK_REPEL_DEFAULTS, ...options };
  return moveLinks(depthLevels(input, link), ({ graph, routes }) => {
    const points = routes.reduce((n, r) => n + legsOf(r.points, leg) - 1, 0);
    const steps = Math.min(Math.max(0, Math.round(iterations)), points > 0 ? Math.floor(moves / points) : 0);
    if (steps <= 0) return [];
    return relaxRoutes(graph, routes, { iterations: steps, leg, clearance, boxPush, gap, edgePush, spring }, "near").map((r) => ({ edge: r.edge, points: simplify(r.points, SIMPLIFY) }));
  });
}
