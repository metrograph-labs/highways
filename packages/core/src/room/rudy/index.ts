/**
 * The room strategy `rudy` (EDA-018): the demand of each gap comes from an even wire density over the box of each link, with no route.
 * It is the RUDY estimate of chip placement: rectangular uniform wire density (Spindler and Johannes, 2007).
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { boardGaps, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";

/** The value that a gap reads from the density along it: the highest place, or the mean over the places with a link. */
export type RudyRead = "peak" | "mean";

/** The values of `RudyRead`. */
export const RUDY_READS: readonly RudyRead[] = Object.freeze(["peak", "mean"]);

/** The options of the room strategy `rudy`. */
export interface RudyOptions extends Pick<RoomOptions, "gutter" | "spacing" | "lanes" | "snap"> {
  /** The value that a gap reads from the density along it. The default is `peak`. */
  readonly read?: RudyRead;
  /** The number of lanes that one expected wire takes. A value above 1 leaves room for detours. The default is 1. */
  readonly wire?: number;
}

/** The default options of the room strategy `rudy`. */
export const RUDY_DEFAULTS: Readonly<Required<Pick<RudyOptions, "read" | "wire">>> = Object.freeze({ read: "peak", wire: 1 });

/** The declarations of the own options of the room strategy `rudy` (EDA-018). The other options are the options of `routes`. */
export const RUDY_OWN_SCHEMA: OptionSchema<Required<Pick<RudyOptions, "read" | "wire">>> = {
  read: { type: "enum", values: RUDY_READS, default: "peak", describe: "The value that a gap reads from the density along it: the highest place, or the mean." },
  wire: { type: "number", min: 0.25, max: 4, step: 0.25, marks: [0.5, 1, 2], default: 1, describe: "The number of lanes that one expected wire takes. A value above 1 leaves room for detours." },
};

/** One link on one axis: its span along the gap, and the expected number of its lanes in the gap. */
interface Load {
  readonly from: number;
  readonly to: number;
  readonly lanes: number;
}

/** This function gives the highest sum of the loads at one place, or the mean of the sum over the places with a load. */
function readLoads(loads: readonly Load[], read: RudyRead): number {
  const events = loads.flatMap((l): [number, number][] => [[l.from, l.lanes], [l.to, -l.lanes]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let sum = 0;
  let peak = 0;
  let area = 0;
  let length = 0;
  events.forEach(([at, lanes], i) => {
    const step = i > 0 ? at - events[i - 1]![0] : 0;
    if (sum > 1e-9) {
      area += sum * step;
      length += step;
    }
    sum += lanes;
    peak = Math.max(peak, sum);
  });
  if (read === "peak") return peak;
  return length > 0 ? area / length : 0;
}

/**
 * This function gives the gaps of the room strategy `rudy`. A link spreads one wire along each axis evenly over the bounding box of its two boxes.
 * A wire along a gap cannot go through a box, so a gap takes the wires of its catchment. The catchment goes from the middle of the column before the gap to the middle of the column after it.
 * The lanes of a gap are the sum of these wires at its highest place. The function routes nothing, so its cost grows with the links times the gaps.
 */
export function rudyRoom(items: readonly Boxed[], links: readonly RoomLink[], options: RudyOptions = {}): Gap[] {
  const { gutter = 8, spacing = 4, lanes = "link", read = RUDY_DEFAULTS.read, wire = RUDY_DEFAULTS.wire } = options;
  const byId = new Map(items.map((i) => [i.id, i.box]));
  const gaps = boardGaps(items, options.snap);
  const boxes = links.flatMap((l) => {
    const a = byId.get(l.source);
    const b = byId.get(l.target);
    if (!a || !b || l.source === l.target) return [];
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return [{ x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y, count: lanes === "count" ? Math.max(1, l.count ?? 1) : 1 }];
  });
  return gaps.map((g) => {
    const before = g.axis === "x" ? "x" : "y";
    const size = g.axis === "x" ? "w" : "h";
    const middle = (ids: readonly string[], none: number): number => (ids.length === 0 ? none : ids.reduce((s, id) => s + byId.get(id)![before] + byId.get(id)![size] / 2, 0) / ids.length);
    const lo = Math.min(g.at - g.width, middle(g.before, g.at - g.width));
    const hi = Math.max(g.at, middle(g.after, g.at));
    const loads: Load[] = [];
    for (const b of boxes) {
      const [from, long, start, along] = g.axis === "x" ? [b.x, b.w, b.y, b.h] : [b.y, b.h, b.x, b.w];
      const share = Math.min(hi, from + long) - Math.max(lo, from);
      if (share > 0 && long > 0 && along > 0) loads.push({ from: start, to: start + along, lanes: (b.count * share) / long });
    }
    // The small term keeps the rounding of a sum of shares from one more lane.
    const need = Math.ceil(wire * readLoads(loads, read) - 1e-9);
    return { ...g, lanes: need, need: Math.max(g.width, gutter + need * spacing) };
  });
}
