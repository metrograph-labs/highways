/**
 * The level strategy `divided` (RULE-062): the two links of a pair of groups, one for each direction, become the two sides of a road.
 */
import { dist, type Point } from "../../geom.ts";
import { offsetLine, TRAFFIC_RULES, type TrafficRule } from "../../highways/divided/index.ts";
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level, Route } from "../../model.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { depthLevels } from "../depths/index.ts";
import { moveLinks } from "../links.ts";

/** The options of the level strategy `divided`. */
export interface LinkDividedOptions {
  /** The side of the road of the traffic. With `right`, each link keeps to the right of its own way. The default is `right`. */
  readonly rule: TrafficRule;
  /** The distance between the two directions, in units of the board. The value 0 keeps the links of `depths`. The default is 12. */
  readonly median: number;
  /** The length at each end of a link on which it goes to its side of the road. A short link uses a third of its length. The default is 12. */
  readonly taper: number;
  /** The work limit: a level with more links keeps the links of `depths`. The default is 2,000. */
  readonly most: number;
}

/** The default options of the level strategy `divided`. */
export const LINK_DIVIDED_DEFAULTS: Readonly<LinkDividedOptions> = Object.freeze({ rule: "right", median: 12, taper: 12, most: 2000 });

/** The declarations of the options of the level strategy `divided` (RULE-062). */
export const LINK_DIVIDED_SCHEMA: OptionSchema<LinkDividedOptions> = {
  rule: { type: "enum", values: TRAFFIC_RULES, default: "right", describe: "The side of the road that the traffic keeps to." },
  median: { type: "number", min: 0, max: 48, step: 1, marks: [0, 8, 12, 24], default: 12, describe: "The distance between the two directions." },
  taper: { type: "number", min: 1, max: 64, step: 1, marks: [6, 12, 24], default: 12, describe: "The length at each end on which a link goes to its side of the road." },
  most: { type: "integer", min: 0, max: 100_000, step: 100, marks: [500, 2000], default: 2000, describe: "A level with more links keeps the links of `depths`." },
};

/** The shares of the offset that a link tries, as in the highway strategy `divided`. The first one that goes through no more items wins. */
const SHARES = [1, 0.5, 0.25] as const;

/** This function removes the length `cut` from the start of a polyline. The polyline is longer than `cut`. */
function shorten(line: readonly Point[], cut: number): Point[] {
  let left = cut;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const d = dist(a, b);
    if (d > left) return [{ x: a.x + ((b.x - a.x) * left) / d, y: a.y + ((b.y - a.y) * left) / d }, ...line.slice(i)];
    left -= d;
  }
  return [...line];
}

/**
 * This function gives one side of a two-way link: a line at the distance `offset` on the right of `line`. The two ends stay.
 * The new line leaves each end on a slant of the length `taper` along the link, or on a third of a short link. A negative `offset` is on the left.
 */
export function sideOfRoad(line: readonly Point[], offset: number, taper: number): Point[] {
  let length = 0;
  for (let i = 1; i < line.length; i++) length += dist(line[i - 1]!, line[i]!);
  const cut = Math.min(taper, length / 3);
  if (offset === 0 || !(cut > 0)) return [...line];
  const inner = shorten(shorten(line, cut).reverse(), cut).reverse();
  return [line[0]!, ...offsetLine(inner, offset), line[line.length - 1]!];
}

/**
 * This function gives the zoom levels of the level strategy `divided` (RULE-062).
 * They are the levels of `depths`, with two sides for each pair of links in opposite directions.
 * In `depths`, most of these pairs lie on one line, so the reader sees one link. A link with no partner keeps its way.
 * A side of the road that goes through one more group comes nearer to the way: one half, and then one quarter of the offset.
 * The items, the ends of the links and the last level do not change. A link that then goes through one more group keeps its own way (`moveLinks`).
 */
export function dividedLevels(input: LevelInput, options: Partial<LinkDividedOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { rule, median, taper, most, ...link } = { ...LINK_DIVIDED_DEFAULTS, ...options };
  const offset = ((rule === "left" ? -1 : 1) * Math.max(0, median)) / 2;
  return moveLinks(depthLevels(input, link), ({ graph, routes, clear }): Route[] => {
    if (offset === 0 || routes.length > most) return [];
    const pair = (s: string, t: string): string => JSON.stringify([s, t]);
    const pairs = new Set(graph.edges.map((e) => pair(e.source.node, e.target.node)));
    return routes.flatMap((r, i) => {
      const e = graph.edges[i]!;
      if (!pairs.has(pair(e.target.node, e.source.node))) return [];
      const points = SHARES.map((share) => sideOfRoad(r.points, share * offset, taper)).find((p) => clear(p, r.points));
      return points ? [{ edge: r.edge, points }] : [];
    });
  });
}
