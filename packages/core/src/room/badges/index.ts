/**
 * The room strategy `badges` (EDA-042): each shared line of the probe gets a place for its count badge. A line with no free place gives a demand to its gap.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { segmentsOf } from "../../segments.ts";
import { openGaps, roomDemand, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";
import { alongSpans, probeWays } from "../ways.ts";
import { BADGE_DEFAULTS, placeBadges, type BadgeOptions } from "./place.ts";

export { BADGE_DEFAULTS, BADGE_SHIFTS, lineCrossings, placeBadges, type Badge, type BadgeLine, type BadgeOptions, type BadgePlan } from "./place.ts";

/** The options of the room strategy `badges`. */
export interface BadgeRoomOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap" | "maxGrowth">, BadgeOptions {}

/** The declarations of the own options of the room strategy `badges` (EDA-042). The other options are the options of `routes`. */
export const BADGE_OWN_SCHEMA: OptionSchema<Required<BadgeOptions>> = {
  badgeSize: { type: "number", min: 8, max: 24, step: 1, marks: [8, 16, 24], default: BADGE_DEFAULTS.badgeSize, describe: "The side of a count badge, in units of the board." },
  minCount: { type: "integer", min: 2, max: 5, step: 1, marks: [2, 3, 5], default: BADGE_DEFAULTS.minCount, describe: "The least number of edges of a line that shows its count." },
};

/** This function gives the length of a way in the channel from `lo` to `hi` of an axis, along the channel or across it. */
function stretch(points: readonly { x: number; y: number }[], axis: "x" | "y", lo: number, hi: number): { readonly along: number; readonly across: number } {
  const along = alongSpans(points, axis, lo, hi).reduce((s, [from, to]) => s + to - from, 0);
  let across = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]![axis], points[i]![axis]];
    across += Math.max(0, Math.min(hi, Math.max(a, b)) - Math.max(lo, Math.min(a, b)));
  }
  return { along, across };
}

/**
 * This function gives the gaps of the room strategy `badges`. The first demand is the demand of `routes`.
 * The links go over the open board one more time, and `placeBadges` puts a badge on each line that `minCount` edges or more share.
 * A line with no free place names one gap. It is the gap that it goes along for the longest way, or else the widest gap that it crosses.
 * That gap opens to the side of a badge. A gap with this width stays as it is, because more width does not remove a crossing or another badge.
 */
export function badgeRoom(items: readonly Boxed[], links: readonly RoomLink[], options: BadgeRoomOptions = {}): Gap[] {
  const { badgeSize = BADGE_DEFAULTS.badgeSize, minCount = BADGE_DEFAULTS.minCount, ...room } = options;
  const demand = roomDemand(items, links, room);
  const board = openGaps(items, demand, room.snap);
  const ways = probeWays(board, links, room.gutter ?? 8, room.router);
  const routes = ways.flatMap((points, i) => (points.length > 1 ? [{ edge: String(i), points }] : []));
  const lines = segmentsOf({ routes }).segments.map((s) => ({ id: s.id, points: s.points, count: s.edges.reduce((n, e) => n + Math.max(1, links[Number(e)]!.count ?? 1), 0) }));
  const missing = new Set(placeBadges(lines, board.map((i) => i.box), { badgeSize, minCount }).missing);
  const grown = { x: 0, y: 0 };
  const channels = demand.map((g) => {
    grown[g.axis] += g.need - g.width;
    return { axis: g.axis, lo: g.at + grown[g.axis] - g.need, hi: g.at + grown[g.axis] };
  });
  const out = [...demand];
  for (const line of lines) {
    if (!missing.has(line.id)) continue;
    const reads = channels.map((c) => stretch(line.points, c.axis, c.lo, c.hi));
    const most = (key: "along" | "across"): number => reads.reduce((b, r, i) => (r[key] > (b < 0 ? 1e-6 : reads[b]![key]) ? i : b), -1);
    const gap = most("along") >= 0 ? most("along") : most("across");
    if (gap >= 0) out[gap] = { ...out[gap]!, need: Math.max(out[gap]!.need, badgeSize) };
  }
  return out;
}
