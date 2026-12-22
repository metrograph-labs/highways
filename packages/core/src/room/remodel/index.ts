/**
 * The room strategy `remodel` (NAT-042): the board gets a fixed extra area, and the gaps remodel as bone does. A gap with a high load grows, and a gap with a low load shrinks.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { boardGaps, boardSpan, openGaps, roomDemand, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";

/** The options of the room strategy `remodel`. */
export interface RemodelOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap"> {
  /** The area of the board after the strategy, as a share of its area before. Each axis grows by the square root. The default is 1.25. */
  readonly area?: number;
  /** The rate of the change of a gap in one pass. The default is 0.3. */
  readonly rate?: number;
  /** The number of passes. Each pass routes the open board again. The default is 3. */
  readonly passes?: number;
}

/** The default options of the room strategy `remodel`. */
export const REMODEL_DEFAULTS: Readonly<Required<Pick<RemodelOptions, "area" | "rate" | "passes">>> = Object.freeze({ area: 1.25, rate: 0.3, passes: 3 });

/** The declarations of the own options of the room strategy `remodel` (NAT-042). The other options are the options of `routes`. */
export const REMODEL_OWN_SCHEMA: OptionSchema<Required<Pick<RemodelOptions, "area" | "rate" | "passes">>> = {
  area: { type: "number", min: 1, max: 2, step: 0.05, marks: [1.1, 1.25, 1.5], default: 1.25, describe: "The area of the board after the strategy, as a share of its area before." },
  rate: { type: "number", min: 0.1, max: 0.5, step: 0.05, marks: [0.1, 0.3, 0.5], default: 0.3, describe: "The rate of the change of a gap in one pass." },
  passes: { type: "integer", min: 1, max: 5, step: 1, default: 3, describe: "The number of passes. Each pass routes the open board again." },
};

/**
 * This function gives the widths of the gaps of one axis after one pass. The load of a gap is its lanes over its width, and the target is the load of all the gaps together.
 * A width changes by the factor `1 + rate * (load / target - 1)`. No gap goes below its width `least`, and the growth over `least` keeps its sum `budget`.
 */
export function remodelStep(width: readonly number[], least: readonly number[], lanes: readonly number[], rate: number, budget: number): number[] {
  const sumWidth = width.reduce((s, w) => s + w, 0);
  const sumLanes = lanes.reduce((s, n) => s + n, 0);
  if (sumWidth <= 0 || sumLanes <= 0) return [...width];
  // width * load / target = lanes / target, so a gap of the width 0 with lanes also grows.
  const grown = width.map((w, i) => Math.max(0, w * (1 - rate) + rate * ((lanes[i]! * sumWidth) / sumLanes) - least[i]!));
  const total = grown.reduce((s, g) => s + g, 0);
  return total > 0 ? grown.map((g, i) => least[i]! + (g * budget) / total) : [...width];
}

/**
 * This function gives the gaps of the room strategy `remodel`. It shares the growth of each axis evenly between its gaps at first.
 * Then each pass counts the lanes on the open board, and `remodelStep` moves the room to the gaps with the highest load.
 * The strategy uses the full budget, also on a board that needs less room. A board with no lane keeps its size.
 */
export function remodelRoom(items: readonly Boxed[], links: readonly RoomLink[], options: RemodelOptions = {}): Gap[] {
  const { area = REMODEL_DEFAULTS.area, rate = REMODEL_DEFAULTS.rate, passes = REMODEL_DEFAULTS.passes, ...room } = options;
  let gaps = boardGaps(items, room.snap);
  const axes = (["x", "y"] as const).map((axis) => {
    const own = gaps.flatMap((g, i) => (g.axis === axis ? [i] : []));
    return { own, budget: (Math.sqrt(Math.max(1, area)) - 1) * boardSpan(items, axis) };
  });
  const least = gaps.map((g) => g.width);
  const start = gaps;
  for (const { own, budget } of axes) for (const i of own) gaps[i] = { ...gaps[i]!, need: least[i]! + budget / own.length };
  let used = false;
  for (let pass = 0; pass < passes; pass++) {
    const demand = roomDemand(openGaps(items, gaps, room.snap), links, room);
    if (demand.length !== gaps.length || demand.some((g, i) => g.axis !== gaps[i]!.axis)) break;
    if (demand.every((g) => g.lanes === 0)) break;
    used = true;
    gaps = gaps.map((g, i) => ({ ...g, lanes: demand[i]!.lanes }));
    for (const { own, budget } of axes) {
      const next = remodelStep(
        own.map((i) => gaps[i]!.need),
        own.map((i) => least[i]!),
        own.map((i) => gaps[i]!.lanes),
        rate,
        budget,
      );
      own.forEach((i, k) => (gaps[i] = { ...gaps[i]!, need: next[k]! }));
    }
  }
  return used ? gaps : start.map((g) => ({ ...g, need: g.width }));
}
