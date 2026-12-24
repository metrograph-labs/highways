import type { Point } from "../geom.ts";
import type { LevelLink } from "../model.ts";
import { boardGaps, type Boxed } from "../room/index.ts";

/** The crossings that no lane order removes, on one board. */
export interface LaneBound {
  /** The crossings of the drawn links: each place where a leg of one link goes through the inside of a leg of another link. Two links that only touch count one time. */
  readonly crossings: number;
  /**
   * The crossings that stay with each lane order. Each pair of links gets its own best order in each gap, so no order of all links gives fewer.
   * The best order of all links can have more, because two pairs can ask for orders that do not fit together.
   */
  readonly least: number;
  /** The number of pairs with more than `MOST_ORDERS` orders. The bound counts 0 crossings for such a pair. */
  readonly skipped: number;
}

/** The most orders that the bound tries for one pair of links. */
export const MOST_ORDERS = 5040;

const EPS = 1e-6;

/** One leg of a link in a gap: the last point of the leg, and the key of the gap. */
interface Leg {
  readonly seg: number;
  readonly gap: number;
}

/**
 * This function gives a lower limit for the crossings of the links with one lane for each piece (EDA-013).
 *
 * The way of a link through the gaps is fixed, and `gapLanes` chooses only the order of the lanes in each gap. So the crossings of two links depend on their own order in the gaps that both use.
 * The function tries each such order for each pair of links that cross, and it adds the fewest crossings of each pair.
 * No method for the lane order can go below the sum, also not an exact one over all gaps together.
 *
 * `level` are the links before `gapLanes`, and `drawn` are the same links after it.
 */
export function laneBound(items: readonly Boxed[], level: readonly LevelLink[], drawn: readonly LevelLink[]): LaneBound {
  const gaps = boardGaps(items).filter((g) => g.width > EPS);
  const legs = level.map((l): Leg[] => {
    const own: Leg[] = [];
    // The first and the last legs hold the plugs, so they have no lane.
    for (let seg = 2; seg <= l.points.length - 2; seg++) {
      const a = l.points[seg - 1]!;
      const b = l.points[seg]!;
      const gap = gaps.findIndex((g) => {
        const along = g.axis === "x" ? "y" : "x";
        return Math.abs(a[g.axis] - b[g.axis]) <= EPS && Math.abs(a[along] - b[along]) > EPS && a[g.axis] > g.at - g.width + EPS && a[g.axis] < g.at - EPS;
      });
      if (gap >= 0) own.push({ seg, gap });
    }
    return own;
  });
  let crossings = 0;
  let least = 0;
  let skipped = 0;
  for (let i = 0; i < level.length; i++)
    for (let j = i + 1; j < level.length; j++) {
      const now = legCrossings(drawn[i]!.points, drawn[j]!.points);
      if (now === 0) continue;
      crossings += now;
      const shared = [...new Set(legs[i]!.map((p) => p.gap))].filter((g) => legs[j]!.some((q) => q.gap === g));
      if (shared.length === 0) {
        least += now;
        continue;
      }
      // In each gap that both links use, each order of their legs is one choice.
      const choices = shared.map((g) => orders([...legs[i]!.filter((p) => p.gap === g).map((p) => [0, p.seg] as const), ...legs[j]!.filter((p) => p.gap === g).map((p) => [1, p.seg] as const)]));
      if (choices.reduce((n, c) => n * c.length, 1) > MOST_ORDERS) {
        skipped++;
        continue;
      }
      const points = [level[i]!.points.map((p) => ({ ...p })), level[j]!.points.map((p) => ({ ...p }))] as const;
      let best = now;
      const place = (k: number): void => {
        if (best === 0) return;
        if (k === shared.length) {
          best = Math.min(best, legCrossings(points[0], points[1]));
          return;
        }
        const g = gaps[shared[k]!]!;
        for (const order of choices[k]!) {
          order.forEach(([link, seg], n) => {
            const at = g.at - g.width + (g.width * (n + 1)) / (order.length + 1);
            points[link][seg - 1]![g.axis] = at;
            points[link][seg]![g.axis] = at;
          });
          place(k + 1);
        }
      };
      place(0);
      least += best;
    }
  return { crossings, least, skipped };
}

/** This function gives each order of a short list. */
function orders<T>(list: readonly T[]): T[][] {
  if (list.length < 2) return [[...list]];
  return list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/**
 * This function counts the places where a leg of `p` goes through the inside of a leg of `q`. It reads only the legs on an axis.
 * Two links with no such place can touch or lie on each other. Such a pair counts one time, because two lanes with a distance between them can need that crossing.
 */
function legCrossings(p: readonly Point[], q: readonly Point[]): number {
  let n = 0;
  let touch = 0;
  for (let i = 1; i < p.length; i++)
    for (let k = 1; k < q.length; k++) {
      const meet = legsMeet(p[i - 1]!, p[i]!, q[k - 1]!, q[k]!);
      if (meet === "through") n++;
      else if (meet === "touch") touch = 1;
    }
  return n || touch;
}

/** This function tells if two legs on the axes go through each other, or only touch. */
function legsMeet(a: Point, b: Point, c: Point, d: Point): "through" | "touch" | "apart" {
  // The overlap of the two legs on an axis: from the larger start to the smaller end.
  const side = (axis: "x" | "y"): number => Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis])) - Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis]));
  if (side("x") < -EPS || side("y") < -EPS) return "apart";
  const upright = Math.abs(a.x - b.x) <= EPS;
  if (upright === Math.abs(c.x - d.x) <= EPS) return "touch";
  const [u, v, s, t] = upright ? [a, b, c, d] : [c, d, a, b];
  const inside = u.x > Math.min(s.x, t.x) + EPS && u.x < Math.max(s.x, t.x) - EPS && s.y > Math.min(u.y, v.y) + EPS && s.y < Math.max(u.y, v.y) - EPS;
  return inside ? "through" : "touch";
}
