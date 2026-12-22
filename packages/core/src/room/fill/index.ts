/**
 * The room strategy `fill` (WILD-017): the board grows by a given share only, and the room goes to the gaps as water fills basins.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { boardSpan, roomDemand, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";

/** The weight of the shortfall of a gap: its lanes, the growth that it needs, or 1. */
export type FillWeight = "lanes" | "need" | "one";

/** The values of `FillWeight`. */
export const FILL_WEIGHTS: readonly FillWeight[] = Object.freeze(["lanes", "need", "one"]);

/** The options of the room strategy `fill`. */
export interface FillOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap" | "passes" | "bends"> {
  /** The largest growth of the board on each axis, as a share of its size. The default is 0.25. */
  readonly maxGrowth?: number;
  /** The weight of the shortfall of a gap. The default is `lanes`. */
  readonly weight?: FillWeight;
}

/** The default options of the room strategy `fill`. */
export const FILL_DEFAULTS: Readonly<Required<Pick<FillOptions, "maxGrowth" | "weight">>> = Object.freeze({ maxGrowth: 0.25, weight: "lanes" });

/** The declarations of the own options of the room strategy `fill` (WILD-017). The other options are the options of `routes`. */
export const FILL_OWN_SCHEMA: OptionSchema<Required<Pick<FillOptions, "maxGrowth" | "weight">>> = {
  maxGrowth: { type: "number", min: 0, max: 1, step: 0.01, marks: [0.12, 0.25, 0.5], default: 0.25, describe: "The largest growth of the board on each axis, as a share of its size." },
  weight: { type: "enum", values: FILL_WEIGHTS, default: "lanes", describe: "The weight of the shortfall of a gap: its lanes, the growth that it needs, or 1 for each gap." },
};

/**
 * This function shares a budget between demands. It gives the amounts `x` with `0 <= x <= demand` and a sum of at most `budget`,
 * with the least sum of `weight * (demand - x)^2`. At the least sum, each demand with an amount above 0 has the same `weight * (demand - x)`.
 * The function finds that level exactly: it drops the demands below the level, from the smallest `weight * demand`. A weight must be more than 0.
 */
export function waterFill(demand: readonly number[], weight: readonly number[], budget: number): number[] {
  const total = demand.reduce((s, d) => s + d, 0);
  if (total <= budget) return [...demand];
  const order = demand.map((_, i) => i).sort((a, b) => weight[a]! * demand[a]! - weight[b]! * demand[b]! || a - b);
  let sum = total;
  let slack = weight.reduce((s, w) => s + 1 / w, 0);
  let level = 0;
  for (const i of order) {
    level = (sum - Math.max(0, budget)) / slack;
    if (weight[i]! * demand[i]! > level) break;
    // This demand is below the level, so its amount is 0.
    sum -= demand[i]!;
    slack -= 1 / weight[i]!;
  }
  return demand.map((d, i) => (weight[i]! * d > level ? Math.max(0, d - level / weight[i]!) : 0));
}

/**
 * This function gives the gaps of the room strategy `fill`. The demand is the demand of `routes` with no limit.
 * On each axis, `waterFill` shares `maxGrowth` times the size of the board between the gaps. A gap can get less than the gutter.
 */
export function fillRoom(items: readonly Boxed[], links: readonly RoomLink[], options: FillOptions = {}): Gap[] {
  const { maxGrowth = FILL_DEFAULTS.maxGrowth, weight = FILL_DEFAULTS.weight, ...room } = options;
  const out = roomDemand(items, links, room);
  for (const axis of ["x", "y"] as const) {
    const own = out.flatMap((g, i) => (g.axis === axis ? [i] : []));
    const demand = own.map((i) => Math.max(0, out[i]!.need - out[i]!.width));
    const w = own.map((i, k) => (weight === "one" ? 1 : Math.max(1, weight === "lanes" ? out[i]!.lanes : demand[k]!)));
    const got = waterFill(demand, w, maxGrowth * boardSpan(items, axis));
    own.forEach((i, k) => (out[i] = { ...out[i]!, need: out[i]!.width + got[k]! }));
  }
  return out;
}
