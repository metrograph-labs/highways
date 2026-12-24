/**
 * The room strategy `sandpile` (RULE-033): the lanes of a gap are grains of sand. A place with too many lanes topples, and its lanes go to the gaps next to it.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { boardGaps, openGaps, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";
import { alongSpans, joinSpans, openedAt, other, probeWays } from "../ways.ts";

/** The options of the room strategy `sandpile`. */
export interface SandpileOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap"> {
  /** The number of lanes that a place holds in addition to the lanes that fit in its present width. The default is 2. */
  readonly capacity?: number;
}

/** The default options of the room strategy `sandpile`. */
export const SANDPILE_DEFAULTS: Readonly<Required<Pick<SandpileOptions, "capacity">>> = Object.freeze({ capacity: 2 });

/** The declarations of the own options of the room strategy `sandpile` (RULE-033). The other options are the options of `routes`. */
export const SANDPILE_OWN_SCHEMA: OptionSchema<Required<Pick<SandpileOptions, "capacity">>> = {
  capacity: { type: "integer", min: 1, max: 8, step: 1, marks: [1, 2, 4], default: 2, describe: "The number of lanes that a place holds in addition to the lanes that fit in its present width." },
};

/**
 * This function gives the stable state of a row of places. A place with more grains than its limit topples: it loses 2 grains, and each place next to it gets one.
 * A grain that leaves an end of the row is gone: its lane goes around the outside of the board. So the topples stop.
 * The final state is the same for each order of the topples (Dhar, 1990), so the function needs no seed. The limit of a place is at least 1.
 */
export function stableRow(grains: readonly number[], limits: readonly number[]): number[] {
  const out = [...grains];
  const over = (i: number): boolean => i >= 0 && i < out.length && out[i]! > Math.max(1, limits[i]!);
  const stack = out.flatMap((_, i) => (over(i) ? [i] : []));
  for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
    if (!over(i)) continue;
    // One visit does each topple that the place has at this time, so a high pile costs few visits.
    const times = Math.ceil((out[i]! - Math.max(1, limits[i]!)) / 2);
    out[i]! -= 2 * times;
    for (const next of [i - 1, i + 1]) {
      if (next < 0 || next >= out.length) continue;
      out[next]! += times;
      if (over(next)) stack.push(next);
    }
  }
  return out;
}

/**
 * This function gives the gaps of the room strategy `sandpile`. It routes the links one time on the board with each gap open to the gutter.
 * The gaps of the other axis cut each gap into places. The grains of a place are the lanes that go along the gap there.
 * The places at one height of the parallel gaps make one row, and `stableRow` spreads the grains of each row.
 * The lanes of a gap are the most grains of its places after that. So a gap with a peak gives lanes to the gaps next to it.
 */
export function sandpileRoom(items: readonly Boxed[], links: readonly RoomLink[], options: SandpileOptions = {}): Gap[] {
  const { gutter = 8, spacing = 4, capacity = SANDPILE_DEFAULTS.capacity, snap = 0.5 } = options;
  const gaps = boardGaps(items, snap);
  const open = gaps.map((g) => ({ ...g, need: Math.max(g.width, gutter) }));
  const board = openGaps(items, open, snap);
  // The open board usually has the same gaps in the same order. With a large `snap`, two edges of one gap can move apart and make one gap more.
  // Then the places come from the growth of the gaps, so each place still has its gap.
  const seen = boardGaps(board, snap);
  const placed = seen.length === gaps.length && seen.every((g, i) => g.axis === gaps[i]!.axis) ? seen : open.map((g) => ({ ...g, at: openedAt(g, open, snap), width: g.need }));
  const ways = probeWays(board, links, gutter, options.router);
  const out = [...gaps];
  for (const axis of ["x", "y"] as const) {
    const own = placed.flatMap((g, i) => (g.axis === axis ? [i] : []));
    const cuts = [-Infinity, ...placed.filter((g) => g.axis === other(axis)).map((g) => g.at - g.width / 2), Infinity];
    const grains = own.map((i) => {
      const g = placed[i]!;
      const row = new Array<number>(cuts.length - 1).fill(0);
      ways.forEach((way, l) => {
        const spans = joinSpans(alongSpans(way, axis, g.at - g.width, g.at));
        const lanes = options.lanes === "count" ? Math.max(1, links[l]!.count ?? 1) : 1;
        for (let c = 0; c < row.length; c++) if (spans.some(([from, to]) => from < cuts[c + 1]! && to > cuts[c]!)) row[c]! += lanes;
      });
      return row;
    });
    const limits = own.map((i) => Math.max(0, Math.floor((gaps[i]!.width - gutter) / spacing)) + capacity);
    const most = new Array<number>(own.length).fill(0);
    for (let c = 0; c + 1 < cuts.length; c++) stableRow(grains.map((row) => row[c]!), limits).forEach((n, k) => (most[k] = Math.max(most[k]!, n)));
    own.forEach((i, k) => (out[i] = { ...gaps[i]!, lanes: most[k]!, need: Math.max(gaps[i]!.width, gutter + most[k]! * spacing) }));
  }
  return out;
}
