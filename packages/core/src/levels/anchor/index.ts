/**
 * The level strategy `anchor` (RULE-045): each link of a level stays near the link of the level before it. The links then move less when the reader zooms.
 */
import { curveSpace } from "../../curves/space.ts";
import { dist, type Point } from "../../geom.ts";
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level, LevelLink } from "../../model.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { markMoved } from "../../through.ts";
import { depthLevels } from "../depths/index.ts";

/** The options of the level strategy `anchor`. */
export interface AnchorOptions {
  /** The weight of the anchor at the first level, against the weight 1 of the own way of the link. With 0, the levels are those of `depths`. The default is 2. */
  readonly mu: number;
  /** Each finer level has this many times the weight of the level before it. The default is 0.7. */
  readonly kappa: number;
}

/** The default options of the level strategy `anchor`. */
export const ANCHOR_DEFAULTS: Readonly<AnchorOptions> = Object.freeze({ mu: 2, kappa: 0.7 });

/** The declarations of the options of the level strategy `anchor` (RULE-045). */
export const ANCHOR_SCHEMA: OptionSchema<AnchorOptions> = {
  mu: { type: "number", min: 0, max: 10, step: 0.5, marks: [0, 1, 2, 5, 10], default: 2, describe: "The weight of the anchor at the first level, against the weight 1 of the own way of the link." },
  kappa: { type: "number", min: 0.3, max: 1, step: 0.1, marks: [0.3, 0.7, 1], default: 0.7, describe: "Each finer level has this many times the weight of the level before it." },
};

/** The most sizes of a move that a point tries. Each size is one half of the size before it, and each move lowers the energy, because the energy is convex. */
const TRIES = 4;

/** This function gives the point of a polyline that is nearest to `p`. A tie goes to the first one. */
export function nearestOn(line: readonly Point[], p: Point): Point {
  let best = line[0]!;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const l = dx * dx + dy * dy;
    const t = l > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    if (dist(p, q) < dist(p, best)) best = q;
  }
  return best;
}

/**
 * This function gives the zoom levels of the level strategy `anchor`: the levels of `depths` with a pull between two levels in sequence.
 * The parent of a link is the link between the parents of its two items, in the level before it. A link between two items of one parent has no parent, so it does not change.
 * Each inner point of a link moves to the least value of `|x - own|² + mu |x - parent|²`. The point `parent` is the nearest point of the parent link.
 * When a leg of the point then goes through one more box, the point tries one half of the move, up to `TRIES` times. The ends of a link stay, and the last level shows the routes, so it does not change.
 */
export function anchorLevels(input: LevelInput, options: Partial<AnchorOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { mu, kappa, ...link } = { ...ANCHOR_DEFAULTS, ...options };
  const levels = depthLevels(input, link);
  const out = levels.slice(0, 1);
  const linksOf = (level: Level): Map<string, LevelLink> => new Map(level.links.map((l) => [`${l.source}\u0000${l.target}`, l]));
  for (let i = 1; i < levels.length; i++) {
    const level = levels[i]!;
    const weight = Math.max(0, mu) * kappa ** (i - 1);
    if (i === levels.length - 1 || !(weight > 0)) {
      out.push(level);
      continue;
    }
    const before = out[i - 1]!;
    const parentOfNode = new Map(before.items.flatMap((item) => item.nodes.map((n) => [n, item.id] as const)));
    const parentOf = new Map(level.items.map((item) => [item.id, parentOfNode.get(item.nodes[0]!)]));
    const parents = linksOf(before);
    const space = curveSpace(level.items.map((item) => item.box));
    const pull = (l: LevelLink): LevelLink => {
      const parent = parents.get(`${parentOf.get(l.source)}\u0000${parentOf.get(l.target)}`);
      if (!parent || l.points.length < 3) return l;
      const points = [...l.points];
      for (let k = 1; k + 1 < points.length; k++) {
        const own = points[k]!;
        const near = nearestOn(parent.points, own);
        const legs = (q: Point): Point[] => [points[k - 1]!, q, points[k + 1]!];
        for (let n = 0, share = weight / (1 + weight); n < TRIES; n++, share /= 2) {
          const moved = { x: own.x + (near.x - own.x) * share, y: own.y + (near.y - own.y) * share };
          if (space.addsHit(legs(moved), legs(own))) continue;
          points[k] = moved;
          break;
        }
      }
      return { ...l, points };
    };
    out.push({ ...level, links: markMoved(level.items, level.links, level.links.map(pull)) });
  }
  return out;
}
