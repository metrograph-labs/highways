/**
 * The level strategy `medoid` (WILD-012): a link of a far level follows the routes of its edges. The far view then agrees with the near view, as each image of a mipmap agrees with the finer one.
 * Its option `most` gives a layer to each link (EDA-014). A link of few edges is on the layer of its route, and each other link stays on its level.
 */
import { curveSpace } from "../../curves/space.ts";
import { dist, frechet, polylineLength, type Box, type Point } from "../../geom.ts";
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level, LevelLink } from "../../model.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { markMoved } from "../../through.ts";
import { depthLevels } from "../depths/index.ts";

/** The options of the level strategy `medoid`. */
export interface MedoidOptions {
  /** The most routes of one link that the strategy compares. The default is 16. */
  readonly sample: number;
  /** With `true`, a link keeps the way of `depths` when its medoid goes through more boxes. The default is `true`. */
  readonly clear: boolean;
  /** The most edges of a link that takes the way of a route. With 0, each link takes one. The default is 0. */
  readonly most: number;
}

/** The default options of the level strategy `medoid`. */
export const MEDOID_DEFAULTS: Readonly<MedoidOptions> = Object.freeze({ sample: 16, clear: true, most: 0 });

/** The declarations of the options of the level strategy `medoid` (WILD-012 and EDA-014). */
export const MEDOID_SCHEMA: OptionSchema<MedoidOptions> = {
  sample: { type: "integer", min: 4, max: 32, step: 4, marks: [4, 8, 16, 32], default: 16, describe: "The most routes of one link that the strategy compares." },
  clear: { type: "boolean", default: true, describe: "A link keeps the way of depths when its medoid goes through more boxes." },
  most: { type: "integer", min: 0, max: 16, step: 1, marks: [0, 1, 4], default: 0, describe: "The most edges of a link that takes the way of a route. 0 gives a route to each link." },
};

/** The number of points of a route in a comparison of two routes. */
const COMPARED = 24;

/** This function gives the interval of the segment from `a` to `b` that is inside the box, as shares of the segment, or `undefined`. */
function insideOf(a: Point, b: Point, box: Box): readonly [number, number] | undefined {
  let t0 = 0;
  let t1 = 1;
  for (const [from, to, lo, hi] of [
    [a.x, b.x, box.x, box.x + box.w],
    [a.y, b.y, box.y, box.y + box.h],
  ] as const) {
    const d = to - from;
    if (d === 0) {
      if (from < lo || from > hi) return undefined;
      continue;
    }
    t0 = Math.max(t0, Math.min((lo - from) / d, (hi - from) / d));
    t1 = Math.min(t1, Math.max((lo - from) / d, (hi - from) / d));
  }
  return t0 <= t1 ? [t0, t1] : undefined;
}

/**
 * This function gives the part of a route between two boxes. The part starts at the last point in the box `from` and ends at the first point in the box `to`.
 * The two ends are on the boundaries. The result is `undefined` when the route does not go from `from` to `to`. It is `undefined` too when the boxes touch or overlap on the route.
 */
export function clipBetween(route: readonly Point[], from: Box, to: Box): Point[] | undefined {
  const at = (i: number, t: number): Point => ({ x: route[i]!.x + (route[i + 1]!.x - route[i]!.x) * t, y: route[i]!.y + (route[i + 1]!.y - route[i]!.y) * t });
  let start: readonly [number, number] | undefined;
  for (let i = 0; i + 1 < route.length; i++) {
    const out = insideOf(route[i]!, route[i + 1]!, from);
    const into = insideOf(route[i]!, route[i + 1]!, to);
    if (out && (!into || out[1] < into[0])) start = [i, out[1]];
    if (!into) continue;
    // Two boxes of a level can overlap. A route that is in the two boxes at one point leaves no boundary of the first one.
    if (!start || (out && out[0] <= into[0] && out[1] >= into[0])) return undefined;
    const line = [at(start[0], start[1]), ...route.slice(start[0] + 1, i + 1), at(i, into[0])];
    const clean = line.filter((q, k) => k === 0 || dist(q, line[k - 1]!) > 1e-9);
    return clean.length > 1 ? clean : undefined;
  }
  return undefined;
}

/** This function gives `count` points at even steps along a polyline. */
function evenPoints(p: readonly Point[], count: number): Point[] {
  const step = polylineLength(p) / (count - 1);
  const out: Point[] = [p[0]!];
  let next = step;
  let gone = 0;
  for (let i = 1; i < p.length; i++) {
    const l = dist(p[i - 1]!, p[i]!);
    for (; out.length < count - 1 && next <= gone + l; next += step) {
      const t = (next - gone) / l;
      out.push({ x: p[i - 1]!.x + (p[i]!.x - p[i - 1]!.x) * t, y: p[i - 1]!.y + (p[i]!.y - p[i - 1]!.y) * t });
    }
    gone += l;
  }
  out.push(p[p.length - 1]!);
  return out;
}

/** This function gives the index of the medoid of the polylines: the one with the least sum of the Fréchet distances to the others. A tie goes to the first one. */
export function medoidOf(lines: readonly (readonly Point[])[]): number {
  const even = lines.map((l) => evenPoints(l, COMPARED));
  const sums = even.map(() => 0);
  for (let i = 0; i < even.length; i++)
    for (let j = i + 1; j < even.length; j++) {
      const d = frechet(even[i]!, even[j]!);
      sums[i]! += d;
      sums[j]! += d;
    }
  let best = 0;
  sums.forEach((s, i) => (best = s < sums[best]! - 1e-9 ? i : best));
  return best;
}

/** This function gives the key of a link: the ids of its two items. */
export const linkKey = (source: string, target: string): string => `${source}\u0000${target}`;

/** This function gives the routes of the edges of each link of a level, by the key of the link (`linkKey`). An edge inside one item has no link. */
export function linkRoutes({ graph, routes }: LevelInput, level: Level): Map<string, (readonly Point[])[]> {
  const routeOf = new Map(routes.map((r) => [r.edge, r.points] as const));
  const itemOf = new Map(level.items.flatMap((item) => item.nodes.map((n) => [n, item.id] as const)));
  const out = new Map<string, (readonly Point[])[]>();
  for (const e of graph.edges) {
    const s = itemOf.get(e.source.node);
    const t = itemOf.get(e.target.node);
    const route = routeOf.get(e.id);
    if (s === undefined || t === undefined || s === t || !route) continue;
    const known = out.get(linkKey(s, t));
    if (known) known.push(route);
    else out.set(linkKey(s, t), [route]);
  }
  return out;
}

/**
 * This function gives the zoom levels of the level strategy `medoid`. They are the levels of `depths`, and a link takes the way of one of its edges.
 * The function clips the route of each edge to the outside of the two items (`clipBetween`). The link takes the medoid of these parts (`medoidOf`).
 * A link with no such part, or with more edges than the option `most`, keeps the way of `depths`. The last level shows the routes, so it does not change.
 */
export function medoidLevels(input: LevelInput, options: Partial<MedoidOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { sample, clear, most, ...link } = { ...MEDOID_DEFAULTS, ...options };
  const levels = depthLevels(input, link);
  return levels.map((level, i) => {
    if (i === levels.length - 1) return level;
    const routes = linkRoutes(input, level);
    const boxOf = new Map(level.items.map((item) => [item.id, item.box]));
    const space = clear ? curveSpace(level.items.map((item) => item.box)) : undefined;
    const follow = (l: LevelLink): LevelLink => {
      if (most > 0 && l.count > most) return l;
      const own = routes.get(linkKey(l.source, l.target)) ?? [];
      const stride = Math.max(1, own.length / Math.max(1, sample));
      const lines: Point[][] = [];
      for (let k = 0; Math.floor(k) < own.length; k += stride) {
        const line = clipBetween(own[Math.floor(k)]!, boxOf.get(l.source)!, boxOf.get(l.target)!);
        if (line) lines.push(line);
      }
      if (lines.length === 0) return l;
      const points = lines[medoidOf(lines)]!;
      return space?.addsHit(points, l.points) ? l : { ...l, points };
    };
    return { ...level, links: markMoved(level.items, level.links, level.links.map(follow)) };
  });
}
