/**
 * The room strategy `prices` (EDA-051): each gap has a price, the share of its lanes that do not fit. The gaps with the highest price open first, until the area is spent.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { boardGaps, boardSpan, openGaps, roomDemand, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";

/** The options of the room strategy `prices`. */
export interface PricesOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap"> {
  /** The highest price that stays, from 0 to 1. With 0, each gap opens until its lanes fit. The default is 0.1. */
  readonly tau?: number;
  /** The largest area of the board after the strategy, as a share of its area before. The default is 1.25. */
  readonly area?: number;
  /** The number of rounds. Each round routes the open board again, and gives new prices. The default is 2. */
  readonly rounds?: number;
}

/** The default options of the room strategy `prices`. */
export const PRICES_DEFAULTS: Readonly<Required<Pick<PricesOptions, "tau" | "area" | "rounds">>> = Object.freeze({ tau: 0.1, area: 1.25, rounds: 2 });

/** The declarations of the own options of the room strategy `prices` (EDA-051). The other options are the options of `routes`. */
export const PRICES_OWN_SCHEMA: OptionSchema<Required<Pick<PricesOptions, "tau" | "area" | "rounds">>> = {
  tau: { type: "number", min: 0, max: 1, step: 0.05, marks: [0, 0.1, 0.5], default: 0.1, describe: "The highest price that stays. The price of a gap is the share of its lanes that do not fit." },
  area: { type: "number", min: 1, max: 1.5, step: 0.05, marks: [1.1, 1.25, 1.5], default: 1.25, describe: "The largest area of the board after the strategy, as a share of its area before." },
  rounds: { type: "integer", min: 1, max: 3, step: 1, default: 2, describe: "The number of rounds. Each round routes the open board again and gives new prices." },
};

/** This function gives the price of a gap: the share of the width for its lanes that the gap does not have. A gap with no lane has the price 0. */
export function gapPrice(width: number, lanes: number, gutter: number, spacing: number): number {
  return lanes > 0 ? Math.max(0, 1 - width / (gutter + lanes * spacing)) : 0;
}

/**
 * This function gives the gaps of the room strategy `prices`. A round routes the links on the board with its open gaps and gives each gap its price.
 * The gaps open in the order of their prices. Each one opens until its price is `tau`, or until the board has its largest area.
 * The next round reads the open board, so a route that goes a new way changes the prices.
 */
export function pricesRoom(items: readonly Boxed[], links: readonly RoomLink[], options: PricesOptions = {}): Gap[] {
  const { tau = PRICES_DEFAULTS.tau, area = PRICES_DEFAULTS.area, rounds = PRICES_DEFAULTS.rounds, ...room } = options;
  const { gutter = 8, spacing = 4 } = room;
  const gaps = boardGaps(items, room.snap);
  const size = { x: boardSpan(items, "x"), y: boardSpan(items, "y") };
  const most = Math.max(1, area) * size.x * size.y;
  for (let round = 0; round < rounds; round++) {
    const demand = roomDemand(openGaps(items, gaps, room.snap), links, room);
    if (demand.length !== gaps.length || demand.some((g, i) => g.axis !== gaps[i]!.axis)) break;
    const prices = demand.map((d, i) => gapPrice(gaps[i]!.need, d.lanes, gutter, spacing));
    demand.forEach((d, i) => (gaps[i] = { ...gaps[i]!, lanes: Math.max(gaps[i]!.lanes, d.lanes) }));
    const order = prices.flatMap((p, i) => (p > tau ? [i] : [])).sort((a, b) => prices[b]! - prices[a]! || a - b);
    if (order.length === 0) break;
    for (const i of order) {
      const g = gaps[i]!;
      const across = g.axis === "x" ? "y" : "x";
      const left = Math.max(0, most / Math.max(1e-9, size[across]) - size[g.axis]);
      const grow = Math.min(left, Math.max(0, (1 - tau) * (gutter + demand[i]!.lanes * spacing) - g.need));
      gaps[i] = { ...g, need: g.need + grow };
      size[g.axis] += grow;
    }
  }
  return gaps;
}
