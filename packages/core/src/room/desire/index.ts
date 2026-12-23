/**
 * The room strategy `desire` (NAT-006): people cut across a lawn where the paved way is a long detour. The gaps on the straight lines of the edges with a long detour open first.
 */
import { center, dist, polylineLength } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { boardGaps, boardSpan, openGaps, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";
import { probeWays } from "../ways.ts";

/** The weight of a desire line: the extra length of its first route, or 1. */
export type DesireWeight = "detour" | "count";

/** The values of `DesireWeight`. */
export const DESIRE_WEIGHTS: readonly DesireWeight[] = Object.freeze(["detour", "count"]);

/** The options of the room strategy `desire`. */
export interface DesireOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "snap"> {
  /** The weight of a desire line. The default is `detour`. */
  readonly weight?: DesireWeight;
  /** The largest area of the board after the strategy, as a share of its area before. Each axis grows by the square root at most. The default is 1.25. */
  readonly area?: number;
  /** A link counts only when its first route is at least this many times longer than its straight line. The default is 1.4. */
  readonly threshold?: number;
}

/** The default options of the room strategy `desire`. */
export const DESIRE_DEFAULTS: Readonly<Required<Pick<DesireOptions, "weight" | "area" | "threshold">>> = Object.freeze({ weight: "detour", area: 1.25, threshold: 1.4 });

/** The declarations of the own options of the room strategy `desire` (NAT-006). The other options are the options of `routes`. */
export const DESIRE_OWN_SCHEMA: OptionSchema<Required<Pick<DesireOptions, "weight" | "area" | "threshold">>> = {
  weight: { type: "enum", values: DESIRE_WEIGHTS, default: "detour", describe: "The weight of a desire line: the extra length of its first route, or 1 for each line." },
  area: { type: "number", min: 1, max: 1.5, step: 0.05, marks: [1.1, 1.25, 1.5], default: 1.25, describe: "The largest area of the board after the strategy, as a share of its area before." },
  threshold: { type: "number", min: 1, max: 2, step: 0.1, marks: [1.2, 1.4, 2], default: 1.4, describe: "A link counts only when its first route is at least this many times longer than its straight line." },
};

/**
 * This function gives the gaps of the room strategy `desire`. It routes the links one time on the board with each gap open to the gutter.
 * A link with a detour of `threshold` or more draws its desire line between the centers of its boxes. The line crosses gaps, and it adds its weight to each of them.
 * The gaps of an axis share the budget of that axis in proportion to these weights. A gap grows by one lane for each line that crosses it, at most.
 */
export function desireRoom(items: readonly Boxed[], links: readonly RoomLink[], options: DesireOptions = {}): Gap[] {
  const { gutter = 8, spacing = 4, weight = DESIRE_DEFAULTS.weight, area = DESIRE_DEFAULTS.area, threshold = DESIRE_DEFAULTS.threshold, snap } = options;
  const gaps = boardGaps(items, snap);
  const probe = openGaps(items, gaps.map((g) => ({ ...g, need: Math.max(g.width, gutter) })), snap);
  const ways = probeWays(probe, links, gutter, options.router);
  const centers = new Map(items.map((i) => [i.id, center(i.box)]));
  const lines = links.flatMap((l, i) => {
    const a = centers.get(l.source);
    const b = centers.get(l.target);
    const way = ways[i]!;
    if (!a || !b || way.length < 2) return [];
    // The first route starts and ends on the boxes, so its detour is against the straight line between its own ends.
    const straight = dist(way[0]!, way[way.length - 1]!);
    const detour = straight > 1e-9 ? polylineLength(way) / straight : 1;
    return detour >= threshold ? [{ a, b, w: weight === "count" ? 1 : detour - 1 }] : [];
  });
  const crossing = gaps.map((g) => lines.filter(({ a, b }) => Math.min(a[g.axis], b[g.axis]) < g.at && Math.max(a[g.axis], b[g.axis]) > g.at));
  const out = [...gaps];
  for (const axis of ["x", "y"] as const) {
    const own = gaps.flatMap((g, i) => (g.axis === axis ? [i] : []));
    const load = own.map((i) => crossing[i]!.reduce((s, l) => s + l.w, 0));
    const total = load.reduce((s, w) => s + w, 0);
    const budget = (Math.sqrt(Math.max(1, area)) - 1) * boardSpan(items, axis);
    own.forEach((i, k) => {
      const g = gaps[i]!;
      const lanes = crossing[i]!.length;
      const grow = total > 0 ? Math.min((budget * load[k]!) / total, Math.max(0, gutter - g.width) + lanes * spacing) : 0;
      out[i] = { ...g, lanes, need: g.width + grow };
    });
  }
  return out;
}
