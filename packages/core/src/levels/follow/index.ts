/**
 * The level strategy `follow` (NAT-049, EDA-049 and RULE-024): the search of a link reads the ways of another level.
 * A leg in the corridor of those ways costs its length, and a leg outside costs more. So the link follows the corridor where it can.
 */
import { curveSpace } from "../../curves/space.ts";
import { dist, type Point } from "../../geom.ts";
import { levelWaysByPrice, type LegPrice, type LevelLinkOptions } from "../../levels.ts";
import type { Level, LevelLink } from "../../model.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { markMoved } from "../../through.ts";
import { depthLevels } from "../depths/index.ts";
import { linkKey, linkRoutes } from "../medoid/index.ts";

/**
 * The direction of the information between the levels.
 *
 * - `down`: each link follows the link of its parents, from the far level to the near level (NAT-049, EDA-049).
 * - `up`: each link follows the routes of its own edges, from the near level to the far level.
 * - `cycle`: one pass up and then one pass down, as the V-cycle of a multigrid (RULE-024). The pass down reads the routes and the link of the parents.
 */
export type FollowPass = "down" | "up" | "cycle";

/** The values of the option `pass`. */
export const FOLLOW_PASSES: readonly FollowPass[] = ["down", "up", "cycle"];

/** The options of the level strategy `follow`. */
export interface FollowLevelOptions {
  /** The direction of the information between the levels. The default is `up`. */
  readonly pass: FollowPass;
  /** The price of a leg outside the corridor, on top of its length, as a share of its length. With 0, a link takes the shortest way between any two sides. The default is 2. */
  readonly kappa: number;
  /** The size of the cells of the corridor, in units of the board. The corridor is one to two cells wide on each side of a way. The default is 12. */
  readonly reach: number;
}

/** The default options of the level strategy `follow`. */
export const FOLLOW_DEFAULTS: Readonly<FollowLevelOptions> = Object.freeze({ pass: "up", kappa: 2, reach: 12 });

/** The declarations of the options of the level strategy `follow` (NAT-049, EDA-049 and RULE-024). */
export const FOLLOW_SCHEMA: OptionSchema<FollowLevelOptions> = {
  pass: {
    type: "enum",
    values: FOLLOW_PASSES,
    default: "up",
    describe: "The ways that a link follows: the link of its parents (`down`), the routes of its edges (`up`), or the two in one cycle.",
  },
  kappa: { type: "number", min: 0, max: 8, step: 0.5, marks: [0, 1, 2, 4], default: 2, describe: "The price of a leg outside the corridor, on top of its length, as a share of its length." },
  reach: { type: "number", min: 2, max: 48, step: 1, marks: [6, 12, 24], default: 12, describe: "The size of the cells of the corridor, in units of the board." },
};

/** Half of the range of the cells on each axis. It gives each cell a key that is an exact number. */
const HALF = 2 ** 21;

/** This function gives the key of the cell of a point. */
const cellKey = (cx: number, cy: number): number => (cx + HALF) * (2 * HALF) + (cy + HALF);

/**
 * This function gives the price of a leg for a corridor of ways. A cell has a share: the part of the ways that go through it or through a cell next to it.
 * The price of a leg is `length · (1 + kappa · (1 - share))`, with the mean share of its cells. A leg that each way takes costs its length.
 */
export function corridorPrice(ways: readonly (readonly Point[])[], kappa: number, reach: number): LegPrice {
  const share = new Map<number, number>();
  for (const way of ways) {
    const own = new Set<number>();
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1]!, way[i]!];
      const n = Math.max(1, Math.ceil((2 * dist(a, b)) / reach));
      for (let k = 0; k <= n; k++) {
        const cx = Math.floor((a.x + ((b.x - a.x) * k) / n) / reach);
        const cy = Math.floor((a.y + ((b.y - a.y) * k) / n) / reach);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) own.add(cellKey(cx + dx, cy + dy));
      }
    }
    for (const cell of own) share.set(cell, (share.get(cell) ?? 0) + 1 / ways.length);
  }
  return (a, b) => {
    const d = dist(a, b);
    const n = Math.max(1, Math.ceil(d / reach));
    let sum = 0;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      sum += share.get(cellKey(Math.floor((a.x + (b.x - a.x) * t) / reach), Math.floor((a.y + (b.y - a.y) * t) / reach))) ?? 0;
    }
    return d * (1 + kappa * (1 - Math.min(1, sum / n)));
  };
}

/** This function gives the id of the item of each node of a level. */
const itemOfNode = (level: Level): Map<string, string> => new Map(level.items.flatMap((item) => item.nodes.map((n) => [n, item.id] as const)));

/** This function gives the way of the link of the parents of each link of a level. A link between two items of one parent has none. */
function parentWays(before: Level, level: Level): (l: LevelLink) => readonly Point[] | undefined {
  const item = itemOfNode(before);
  const parentOf = new Map(level.items.map((i) => [i.id, item.get(i.nodes[0]!) ?? ""]));
  const ways = new Map(before.links.map((l) => [linkKey(l.source, l.target), l.points] as const));
  return (l) => ways.get(linkKey(parentOf.get(l.source) ?? "", parentOf.get(l.target) ?? ""));
}

/**
 * This function gives the zoom levels of the level strategy `follow`. They are the levels of `depths`, with a second search of each link that has a corridor.
 * A link takes the new way only when it costs less at the prices of its corridor. The new way goes through no box that the old one missed.
 * So no link gets worse at those prices. The items stay. The last level shows the routes, so it does not change.
 */
export function followLevels(input: LevelInput, options: Partial<FollowLevelOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { pass, kappa, reach, ...link } = { ...FOLLOW_DEFAULTS, ...options };
  const levels = depthLevels(input, link);
  const last = levels.length - 1;
  const search = (level: Level, corridorOf: (l: LevelLink) => readonly (readonly Point[])[]): Level => {
    if (level.links.length === 0) return level;
    const space = curveSpace(level.items.map((item) => item.box));
    let finder: ReturnType<typeof levelWaysByPrice> | undefined;
    const follow = (l: LevelLink): LevelLink => {
      const corridor = corridorOf(l);
      if (corridor.length === 0) return l;
      const price = corridorPrice(corridor, kappa, reach);
      const cost = (p: readonly Point[]): number => p.reduce((sum, q, i) => (i > 0 ? sum + price(p[i - 1]!, q) : sum), 0);
      const points = (finder ??= levelWaysByPrice(level.items, link))(l.source, l.target, price);
      if (!points || points.length < 2 || !(cost(points) < cost(l.points) - 1e-9) || space.addsHit(points, l.points)) return l;
      return { ...l, points };
    };
    return { ...level, links: markMoved(level.items, level.links, level.links.map(follow)) };
  };
  const out = [...levels];
  const ownRoutes = (i: number): ((l: LevelLink) => readonly (readonly Point[])[]) => {
    const routes = linkRoutes(input, levels[i]!);
    return (l) => routes.get(linkKey(l.source, l.target)) ?? [];
  };
  if (pass !== "down") for (let i = last - 1; i >= 0; i--) out[i] = search(out[i]!, ownRoutes(i));
  if (pass !== "up")
    for (let i = 1; i < last; i++) {
      const parent = parentWays(out[i - 1]!, levels[i]!);
      const own = pass === "cycle" ? ownRoutes(i) : (): readonly (readonly Point[])[] => [];
      out[i] = search(out[i]!, (l) => {
        const way = parent(l);
        const routes = own(l);
        // In a cycle, the link of the parents weighs as much as all the routes together.
        return way ? [...routes, ...Array.from({ length: Math.max(1, routes.length) }, () => way)] : routes;
      });
    }
  return out;
}
