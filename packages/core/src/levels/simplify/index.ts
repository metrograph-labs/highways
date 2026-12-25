/**
 * The level strategy `simplify` (EDA-037): the links of a far level lose their small steps. The tolerance doubles with each level, and a point stays when its removal changes the side of a box or a link.
 */
import { curveSpace, type CurveSpace } from "../../curves/space.ts";
import { boardUnit } from "../../bench/measures/routes.ts";
import { pointSegmentDistance, type Point } from "../../geom.ts";
import { Grid } from "../../grid.ts";
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level } from "../../model.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { markMoved } from "../../through.ts";
import { depthLevels } from "../depths/index.ts";

/** The method of the simplification: `dp` is Douglas and Peucker (1973), and `vw` is Visvalingam and Whyatt (1993). */
export type SimplifyMethod = "dp" | "vw";

/** The values of `SimplifyMethod`. */
export const SIMPLIFY_METHODS: readonly SimplifyMethod[] = Object.freeze(["dp", "vw"]);

/** The options of the level strategy `simplify`. */
export interface SimplifyOptions {
  /** The method. The default is `vw`. */
  readonly method: SimplifyMethod;
  /** The tolerance of the nearest level with groups, in units of the board (`boardUnit`). It doubles with each level that is farther. The default is 0.5. */
  readonly eps: number;
  /** With `true`, a point stays when its removal changes the side of a box or of a point of another link. The default is `true`. */
  readonly safe: boolean;
}

/** The default options of the level strategy `simplify`. */
export const SIMPLIFY_DEFAULTS: Readonly<SimplifyOptions> = Object.freeze({ method: "vw", eps: 0.5, safe: true });

/** The declarations of the options of the level strategy `simplify` (EDA-037). */
export const SIMPLIFY_SCHEMA: OptionSchema<SimplifyOptions> = {
  method: { type: "enum", values: SIMPLIFY_METHODS, default: "vw", describe: "The method: dp keeps the farthest point, and vw removes the point with the least triangle." },
  eps: { type: "number", min: 0, max: 4, step: 0.25, marks: [0, 0.5, 1, 2], default: 0.5, describe: "The tolerance of the nearest level with groups, in units of the board. It doubles with each farther level." },
  safe: { type: "boolean", default: true, describe: "A point stays when its removal changes the side of a box or of a point of another link." },
};

/** This function tells if the removal of the point `v` between `a` and `b` is safe. */
export type SafeRemoval = (a: Point, v: Point, b: Point) => boolean;

/** This function gives the size of the triangle of three points, as the side of a square with its area. */
const spanOf = (a: Point, v: Point, b: Point): number => Math.sqrt(Math.abs((v.x - a.x) * (b.y - a.y) - (v.y - a.y) * (b.x - a.x)) / 2);

/**
 * This function removes points from a polyline, one at a time. The two ends stay. A point goes only when `safe` permits it.
 * The method `vw` removes the point whose triangle is the smallest, while the side of a square with its area is at most `eps`.
 * The method `dp` removes the points that Douglas and Peucker drop at the tolerance `eps`, from the first one to the last one.
 */
export function simplifyLine(points: readonly Point[], method: SimplifyMethod, eps: number, safe: SafeRemoval = () => true): Point[] {
  const p = [...points];
  if (method === "vw") {
    const kept = new Set<Point>();
    for (;;) {
      let least = eps;
      let at = 0;
      for (let i = 1; i + 1 < p.length; i++) {
        const span = kept.has(p[i]!) ? Infinity : spanOf(p[i - 1]!, p[i]!, p[i + 1]!);
        if (span <= least && (at === 0 || span < least)) {
          least = span;
          at = i;
        }
      }
      if (at === 0) return p;
      if (safe(p[at - 1]!, p[at]!, p[at + 1]!)) p.splice(at, 1);
      else kept.add(p[at]!);
    }
  }
  const keep = new Set<number>([0, p.length - 1]);
  const split = (from: number, to: number): void => {
    let far = eps;
    let at = 0;
    for (let i = from + 1; i < to; i++) {
      const d = pointSegmentDistance(p[i]!, p[from]!, p[to]!);
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at === 0) return;
    keep.add(at);
    split(from, at);
    split(at, to);
  };
  if (p.length > 2) split(0, p.length - 1);
  const out: Point[] = [];
  p.forEach((q, i) => {
    if (keep.has(i) || !safe(out[out.length - 1]!, q, p[i + 1]!)) out.push(q);
  });
  return out;
}

/** This function gives the test of one level: the triangle of a removal overlaps no box and holds no point of another link. */
function levelTest(space: CurveSpace, ends: Grid<{ readonly link: number; readonly at: Point }>, link: number): SafeRemoval {
  return (a, v, b) => {
    if (space.addsHitTriangle!(a, v, b)) return false;
    const x = Math.min(a.x, v.x, b.x);
    const y = Math.min(a.y, v.y, b.y);
    const side = (p: Point, q: Point, r: Point): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    let clear = true;
    ends.query({ x, y, w: Math.max(a.x, v.x, b.x) - x, h: Math.max(a.y, v.y, b.y) - y }, (e) => {
      if (!clear || e.link === link) return;
      const s = [side(a, v, e.at), side(v, b, e.at), side(b, a, e.at)];
      if (s.every((n) => n > 1e-9) || s.every((n) => n < -1e-9)) clear = false;
    });
    return clear;
  };
}

/**
 * This function gives the zoom levels of the level strategy `simplify`: the levels of `depths` with fewer points in the links.
 * The nearest level with groups has the tolerance `eps` times the unit of the board. Each farther level has two times the tolerance of the level after it.
 * The last level shows the routes, so it does not change. The two ends of each link stay on the boundaries of its items.
 */
export function simplifyLevels(input: LevelInput, options: Partial<SimplifyOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { method, eps, safe, ...link } = { ...SIMPLIFY_DEFAULTS, ...options };
  const levels = depthLevels(input, link);
  const unit = boardUnit(input.graph);
  return levels.map((level, i) => {
    if (i === levels.length - 1 || eps <= 0) return level;
    const space = curveSpace(level.items.map((item) => item.box));
    const points = new Grid<{ link: number; at: Point }>(4 * unit);
    if (safe) level.links.forEach((l, k) => l.points.forEach((at) => points.add({ link: k, at }, { x: at.x, y: at.y, w: 0, h: 0 })));
    const tolerance = eps * unit * 2 ** (levels.length - 2 - i);
    const links = level.links.map((l, k) => ({ ...l, points: simplifyLine(l.points, method, tolerance, safe ? levelTest(space, points, k) : undefined) }));
    return { ...level, links: markMoved(level.items, level.links, links) };
  });
}
