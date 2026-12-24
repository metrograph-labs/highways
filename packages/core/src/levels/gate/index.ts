/**
 * The level strategy `gate` (RULE-053): the choice of the sides of a link stays, unless the new choice wins by a margin. A small change of the board then flips few links.
 */
import { curveSpace } from "../../curves/space.ts";
import { polylineLength } from "../../geom.ts";
import { levelWaysBySide, type LevelLinkOptions } from "../../levels.ts";
import type { Level, LevelItem, LevelLink, Side } from "../../model.ts";
import { nearestSide } from "../../plugs.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { markMoved } from "../../through.ts";
import { depthLevels } from "../depths/index.ts";

/** The number options of the level strategy `gate`. */
export interface GateSettings {
  /** The share of its length that a link can lose to keep its sides. With 0, a link keeps its old sides only for a way that is not longer. The default is 0.1. */
  readonly margin: number;
}

/** The options of the level strategy `gate`. */
export interface GateOptions extends GateSettings {
  /** The levels of the drawing before an edit. A link that was in the same level of that drawing keeps the sides of that link. Without them, only the parent level counts. */
  readonly previous?: readonly Level[];
}

/** The default options of the level strategy `gate`. */
export const GATE_DEFAULTS: Readonly<GateSettings> = Object.freeze({ margin: 0.1 });

/** The declarations of the options of the level strategy `gate` (RULE-053). */
export const GATE_SCHEMA: OptionSchema<GateOptions> = {
  margin: { type: "number", min: 0, max: 0.5, step: 0.01, marks: [0, 0.05, 0.1, 0.2], default: 0.1, describe: "The share of its length that a link can lose to keep its sides." },
  previous: { type: "object", describe: "The levels of the drawing before the edit.", noDefault: { reason: "unset", describe: "Only the parent level gives the old sides." } },
};

/** The two sides of a link: the side that it leaves, and the side that it goes to. */
export type LinkSides = readonly [from: Side, to: Side];

const keyOf = (source: string, target: string): string => `${source}\u0000${target}`;
const same = (a: LinkSides, b: LinkSides): boolean => a[0] === b[0] && a[1] === b[1];

/** This function gives the sides of each link of a level, by the ids of its two items. A link with no points has no sides. */
export function sidesOfLinks(level: Pick<Level, "items" | "links">): Map<string, LinkSides> {
  const boxOf = new Map(level.items.map((item) => [item.id, item.box] as const));
  const out = new Map<string, LinkSides>();
  for (const l of level.links) {
    const [s, t] = [boxOf.get(l.source), boxOf.get(l.target)];
    if (s && t && l.points.length > 1) out.set(keyOf(l.source, l.target), [nearestSide(s, l.points[0]!), nearestSide(t, l.points.at(-1)!)]);
  }
  return out;
}

/** The flips between two drawings: the links that both drawings have, and the links among them with a different side. */
export interface SideFlips {
  readonly links: number;
  readonly flips: number;
}

/** This function counts the links with a different side in two drawings of a board. It compares the levels with groups of the same depth. The last level shows the routes, so it does not count. */
export function sideFlips(before: readonly Level[], after: readonly Level[]): SideFlips {
  const old = new Map(before.slice(0, -1).map((l) => [l.depth, l] as const));
  let [links, flips] = [0, 0];
  for (const level of after.slice(0, -1)) {
    const from = old.get(level.depth);
    if (!from) continue;
    const was = sidesOfLinks(from);
    for (const [key, sides] of sidesOfLinks(level)) {
      const s = was.get(key);
      if (!s) continue;
      links++;
      if (!same(s, sides)) flips++;
    }
  }
  return { links, flips };
}

/** This function gives the index of the parent of each item: the item of the level before it with the first node of the item. */
function parentsOf(before: Level, items: readonly LevelItem[]): Map<string, string | undefined> {
  const parentOfNode = new Map(before.items.flatMap((item) => item.nodes.map((n) => [n, item.id] as const)));
  return new Map(items.map((item) => [item.id, parentOfNode.get(item.nodes[0]!)]));
}

/**
 * This function gives the zoom levels of the level strategy `gate`: the levels of `depths` with a gate on the sides of each link.
 * The old choice of a link is its two sides in the drawing `previous`. Without them, it is the sides of the link between the parents of its two items, in the level before it.
 * The link takes a way from its old sides when that way is at most `1 + margin` times as long as its own way. The way goes through no box that the own way does not go through.
 * A link with no old choice does not change, and the first level has none without `previous`. The last level shows the routes, so it does not change.
 */
export function gateLevels(input: LevelInput, options: Partial<GateOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { margin, previous, ...link } = { ...GATE_DEFAULTS, ...options };
  const levels = depthLevels(input, link);
  const old = new Map(previous?.slice(0, -1).map((l) => [l.depth, sidesOfLinks(l)] as const));
  const out: Level[] = [];
  for (const [i, level] of levels.entries()) {
    if (i === levels.length - 1) {
      out.push(level);
      continue;
    }
    const before = out[i - 1];
    const was = old.get(level.depth);
    const parentSides = before && sidesOfLinks(before);
    const parentOf = before && parentsOf(before, level.items);
    const own = sidesOfLinks(level);
    const space = curveSpace(level.items.map((item) => item.box));
    // A level with no flip needs no ways, so the first flip makes the finder.
    let finder: ReturnType<typeof levelWaysBySide> | undefined;
    const gate = (l: LevelLink): LevelLink => {
      const key = keyOf(l.source, l.target);
      const mine = own.get(key);
      const kept = was?.get(key) ?? parentSides?.get(keyOf(parentOf?.get(l.source) ?? "", parentOf?.get(l.target) ?? ""));
      if (!mine || !kept || same(mine, kept)) return l;
      const points = (finder ??= levelWaysBySide(level.items, link))(l.source, l.target, ...kept);
      if (!points || polylineLength(points) > (1 + Math.max(0, margin)) * polylineLength(l.points) || space.addsHit(points, l.points)) return l;
      return { ...l, points };
    };
    out.push({ ...level, links: markMoved(level.items, level.links, level.links.map(gate)) });
  }
  return out;
}
