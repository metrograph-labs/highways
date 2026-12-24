/**
 * The room strategy `market` (WILD-018): a gap sells width at a price, and a route pays the price of each full place that it goes along.
 * The prices move, the links with a cheap detour leave the full gaps, and the board opens for the lanes that stay.
 */
import { dist, type Point } from "../../geom.ts";
import type { Node } from "../../model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { CornerGraph, Obstacles, type Terminal } from "../../visibility.ts";
import { boardGaps, boardSpan, openGaps, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";
import { alongSpans, density, joinSpans, other, probeWays, type Axis } from "../ways.ts";

/** The options of the room strategy `market`. */
export interface MarketOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap"> {
  /** The number of rounds. The first round has no price, and each later round routes the links at the prices of the round before it. The default is 4. */
  readonly rounds?: number;
  /** The step of the prices in a round. The default is 0.5. */
  readonly eta?: number;
  /** The worth of a length of one mean box side, as a share of the area of one mean box. A larger value gives shorter ways and a larger board. The default is 1. */
  readonly alpha?: number;
}

type Own = Required<Pick<MarketOptions, "rounds" | "eta" | "alpha">>;

/** The default options of the room strategy `market`. */
export const MARKET_DEFAULTS: Readonly<Own> = Object.freeze({ rounds: 4, eta: 0.5, alpha: 1 });

/** The declarations of the own options of the room strategy `market` (WILD-018). The other options are the options of `routes`. */
export const MARKET_OWN_SCHEMA: OptionSchema<Own> = {
  rounds: { type: "integer", min: 1, max: 8, step: 1, marks: [2, 4, 8], default: 4, describe: "The number of rounds. The first round has no price, so one round gives the gaps of the strategy routes." },
  eta: { type: "number", min: 0.1, max: 2, step: 0.1, marks: [0.1, 0.5, 1, 2], default: 0.5, scale: "log", describe: "The step of the prices in a round." },
  alpha: { type: "number", min: 0.1, max: 10, step: 0.1, marks: [0.1, 1, 10], default: 1, scale: "log", describe: "The worth of length against area. A larger value gives shorter ways and a larger board." },
};

/**
 * This function gives the nearest row of prices with no price below 0 and a sum of 1 at most.
 * The sum is the price of one unit of width of a gap, and 1 is the area that this unit adds to the board. At that price the gap opens, so no price goes above it.
 */
export function capPrices(prices: readonly number[]): number[] {
  const up = prices.map((p) => Math.max(0, p));
  if (up.reduce((s, p) => s + p, 0) <= 1) return up;
  // The cut that leaves the sum 1 comes from the largest prices (Held, Wolfe and Crowder, 1974).
  const order = [...up].sort((a, b) => b - a);
  let sum = 0;
  let cut = 0;
  for (let k = 0; k < order.length; k++) {
    sum += order[k]!;
    const c = (sum - 1) / (k + 1);
    if (order[k]! > c) cut = c;
  }
  return up.map((p) => Math.max(0, p - cut));
}

/** The channel of a gap on the board with each gap open to the gutter. The channels of the other axis cut it into places. */
interface Channel {
  readonly axis: Axis;
  readonly lo: number;
  readonly hi: number;
  /** The index of its first place in the row of all prices. */
  readonly first: number;
}

/** A part of a way that goes along one place of a channel. */
interface Stay {
  readonly place: number;
  readonly from: number;
  readonly to: number;
}

/** The places that a leg of the corner graph goes along, with their gaps. A toll is the price of one lane times the share of the place that the leg covers. */
interface Leg {
  readonly places: Int32Array;
  readonly gaps: Int32Array;
  readonly tolls: Float64Array;
}

/** A way of a link: its length, and the places that it goes along. */
interface Way {
  readonly length: number;
  readonly stays: readonly Stay[];
}

/** One round of the market. */
export interface MarketRound {
  /** The area of the open board in mean boxes, plus `alpha` times the length of all ways in mean box sides. */
  readonly cost: number;
  /** The number of links that do not take their first way. */
  readonly moved: number;
}

/** The gaps of the best round, and what each round found. */
export interface MarketResult {
  readonly gaps: Gap[];
  readonly rounds: readonly MarketRound[];
}

const lengthOf = (points: readonly Point[]): number => points.reduce((s, p, i) => (i === 0 ? 0 : s + dist(points[i - 1]!, p)), 0);

/** This function gives the index of the last line at or before `v`. The first line is at minus infinity. */
function placeAt(lines: readonly number[], v: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lines[mid]! <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** This function gives the four free points of a box at `margin` from the middle of each side. */
function doors({ box }: Boxed, margin: number, free: (p: Point) => boolean): Terminal[] {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return [
    { x: box.x - margin, y: cy },
    { x: box.x + box.w + margin, y: cy },
    { x: cx, y: box.y - margin },
    { x: cx, y: box.y + box.h + margin },
  ].flatMap((point) => (free(point) ? [{ point, cost: margin }] : []));
}

/**
 * This function runs the market (WILD-018). The goal is the least area of the open board plus `alpha` times the length of the ways.
 *
 * - Each gap falls into places, between the gaps of the other axis. The need of a gap is the need of its fullest place, so each place has its own price.
 * - A round adds `eta` times the excess of a place to its price. The excess is the share of the need of the place that the gap does not have.
 * - The links then choose one after the other, the link that pays the most first. A search at the present prices gives one new way, and the link takes its cheapest known way.
 * - A lane that makes a gap wider pays for that whole width, and another lane pays the price of its place. So the links do not all go to one new gap.
 * - The result is the round with the least goal. The first round has no price, so the result is never worse than the gaps of the strategy `routes`.
 *
 * With all prices of a gap together at 1, one lane less saves as much as it costs. This is the dual ascent of the limit "the lanes fit in the gap".
 * The result holds no ways. A router that comes after the room does not see the prices, so a part of its routes can go back to a gap that did not open for them.
 */
export function runMarket(items: readonly Boxed[], links: readonly RoomLink[], options: MarketOptions = {}): MarketResult {
  const { gutter = 8, spacing = 4, snap = 0.5, rounds = MARKET_DEFAULTS.rounds, eta = MARKET_DEFAULTS.eta, alpha = MARKET_DEFAULTS.alpha } = options;
  const gaps = boardGaps(items, snap);
  const probe = gaps.map((g) => ({ ...g, need: Math.max(g.width, gutter) }));
  const board = openGaps(items, probe, snap);
  const unit = Math.max(1e-9, items.reduce((s, i) => s + (i.box.w + i.box.h) / 2, 0) / Math.max(1, items.length));
  const weight = links.map((l) => (options.lanes === "count" ? Math.max(1, l.count ?? 1) : 1));

  // The channels on the open board, and the middle lines that cut the channels of the other axis into places.
  const grown = { x: 0, y: 0 };
  const sides = probe.map((g) => {
    grown[g.axis] += g.need - g.width;
    return { axis: g.axis, lo: g.at + grown[g.axis] - g.need, hi: g.at + grown[g.axis] };
  });
  const middles = (axis: Axis): number[] => sides.flatMap((c) => (c.axis === axis ? [(c.lo + c.hi) / 2] : []));
  const cuts: Record<Axis, number[]> = { x: [-Infinity, ...middles("y"), Infinity], y: [-Infinity, ...middles("x"), Infinity] };
  let count = 0;
  const channels: Channel[] = sides.map((c) => {
    const first = count;
    count += cuts[c.axis].length - 1;
    return { ...c, first };
  });
  const placeLength = (c: Channel, k: number): number => {
    const length = cuts[c.axis][k + 1]! - cuts[c.axis][k]!;
    return Number.isFinite(length) ? Math.max(1e-9, length) : unit;
  };

  const staysOf = (points: readonly Point[]): Stay[] => {
    const out: Stay[] = [];
    const reach = { x: { lo: Infinity, hi: -Infinity }, y: { lo: Infinity, hi: -Infinity } };
    for (const p of points) {
      for (const axis of ["x", "y"] as const) {
        reach[axis].lo = Math.min(reach[axis].lo, p[axis]);
        reach[axis].hi = Math.max(reach[axis].hi, p[axis]);
      }
    }
    for (const c of channels) {
      if (c.hi < reach[c.axis].lo - 1 || c.lo > reach[c.axis].hi + 1) continue;
      const lines = cuts[c.axis];
      for (const [from, to] of joinSpans(alongSpans(points, c.axis, c.lo, c.hi))) {
        for (let k = placeAt(lines, from); k + 1 < lines.length && lines[k]! < to; k++) {
          const lo = Math.max(from, lines[k]!);
          const hi = Math.min(to, lines[k + 1]!);
          if (hi > lo) out.push({ place: c.first + k, from: lo, to: hi });
        }
      }
    }
    return out;
  };

  /** The price of one lane in a place, in units of length. The area that a unit of width adds to the board is the size of the board on the other axis. */
  const toll = channels.map((c) => (boardSpan(board, other(c.axis)) * spacing) / (unit * Math.max(1e-9, alpha)));
  const channelOf = new Int32Array(count);
  channels.forEach((c, g) => channelOf.fill(g, c.first));
  const prices = new Float64Array(count);
  // The lanes in each place at this time, and the lanes that fit in each gap at its present need. A move of a link changes the two at once.
  const load = new Float64Array(count);
  const least = gaps.map((g) => (spacing > 0 ? Math.max(0, g.width - gutter) / spacing + 1e-9 : Infinity));
  const fits = Float64Array.from(least);
  /** A lane that makes the gap wider pays for the whole of its width. Another lane pays the price of the place. */
  const asked = (place: number, w: number): number => (load[place]! + w > fits[channelOf[place]!]! ? 1 : prices[place]!);
  const bill = (way: Way, w: number): number => {
    let sum = way.length;
    let gap = -1;
    let part = 0;
    let last = -1;
    // The stays of one gap follow each other. A link pays one time for a place, and at most the width of one lane for a gap.
    for (const s of way.stays) {
      const g = channelOf[s.place]!;
      if (g !== gap) part = 0;
      if (s.place !== last) {
        const next = Math.min(1, part + asked(s.place, w));
        sum += w * toll[g]! * (next - part);
        part = next;
      }
      gap = g;
      last = s.place;
    }
    return sum;
  };
  const peak = (c: Channel): number => {
    let most = 0;
    for (let k = c.first; k < c.first + cuts[c.axis].length - 1; k++) most = Math.max(most, load[k]!);
    return most;
  };
  const put = (way: Way, w: number): void => {
    let last = -1;
    for (const s of way.stays) {
      if (s.place !== last) load[s.place]! += w;
      last = s.place;
    }
    let seen = -1;
    for (const s of way.stays) {
      const g = channelOf[s.place]!;
      // A new lane can only raise the need of its gap, so the other places need no look.
      if (w > 0) fits[g] = Math.max(fits[g]!, load[s.place]!);
      else if (g !== seen) fits[g] = Math.max(least[g]!, peak(channels[g]!));
      seen = g;
    }
  };

  const known: Way[][] = probeWays(board, links, gutter, options.router).map((p) => [{ length: lengthOf(p), stays: staysOf(p) }]);
  const taken = links.map(() => 0);
  links.forEach((_, l) => put(known[l]![0]!, weight[l]!));
  const margin = Math.max(1, gutter / 2);
  let search: ((l: number) => Way | undefined) | undefined;
  /** This function makes the search at the present prices. The graph and the places of its legs stay the same in each round. */
  const makeSearch = (): ((l: number) => Way | undefined) => {
    const nodes: Node[] = board.map((i) => ({ id: i.id, box: i.box }));
    const obstacles = new Obstacles(nodes, Math.max(1, unit));
    const roads = new CornerGraph(nodes, obstacles, { margin, k: 8, cones: true });
    const size = roads.points.length;
    const free = (p: Point): boolean => !obstacles.touches(p);
    const byId = new Map(board.map((i) => [i.id, doors(i, margin, free)]));
    const legs = new Map<number, Leg>();
    return (l) => {
      const { source, target } = links[l]!;
      const w = weight[l]!;
      const from = byId.get(source) ?? [];
      const to = byId.get(target) ?? [];
      if (from.length === 0 || to.length === 0) return undefined;
      const found = roads.pathAmong(from, to, (i, j, d) => {
        const key = i < j ? i * size + j : j * size + i;
        let leg = legs.get(key);
        if (!leg) {
          const stays = staysOf([roads.points[Math.min(i, j)]!, roads.points[Math.max(i, j)]!]);
          const gapOf = stays.map((s) => channelOf[s.place]!);
          leg = {
            places: Int32Array.from(stays, (s) => s.place),
            gaps: Int32Array.from(gapOf),
            tolls: Float64Array.from(stays, (s, k) => toll[gapOf[k]!]! * Math.min(1, (s.to - s.from) / placeLength(channels[gapOf[k]!]!, s.place - channels[gapOf[k]!]!.first))),
          };
          legs.set(key, leg);
        }
        const { places, gaps: own, tolls } = leg;
        let sum = d;
        // This loop is the function `asked` for each place of the leg. It is the hot loop of the strategy.
        for (let k = 0; k < places.length; k++) sum += w * tolls[k]! * (load[places[k]!]! + w > fits[own[k]!]! ? 1 : prices[places[k]!]!);
        return sum;
      });
      return found && { length: lengthOf(found.points) + 2 * margin, stays: staysOf(found.points) };
    };
  };

  const span = { x: boardSpan(items, "x"), y: boardSpan(items, "y") };
  let best: { readonly cost: number; readonly gaps: Gap[] } | undefined;
  const log: MarketRound[] = [];
  for (let round = 0; round < Math.max(1, rounds); round++) {
    // The lanes of each place, and the need of each gap: the need of its fullest place.
    const spans: { from: number; to: number; w: number }[][] = Array.from({ length: count }, () => []);
    let length = 0;
    links.forEach((_, l) => {
      const way = known[l]![taken[l]!]!;
      length += way.length;
      for (const s of way.stays) spans[s.place]!.push({ from: s.from, to: s.to, w: weight[l]! });
    });
    const lanes = spans.map((s) => density(s));
    const now = gaps.map((g, i) => {
      const c = channels[i]!;
      const most = lanes.slice(c.first, c.first + cuts[c.axis].length - 1).reduce((a, b) => Math.max(a, b), 0);
      return { ...g, lanes: most, need: Math.max(g.width, gutter + most * spacing) };
    });
    const grow = (axis: Axis): number => now.reduce((s, g) => (g.axis === axis ? s + g.need - g.width : s), span[axis]);
    const cost = (grow("x") * grow("y")) / (unit * unit) + (alpha * length) / unit;
    log.push({ cost, moved: taken.filter((k) => k > 0).length });
    if (!best || cost < best.cost - 1e-9) best = { cost, gaps: now };
    if (round + 1 >= rounds) break;

    channels.forEach((c, i) => {
      const own = lanes.slice(c.first, c.first + cuts[c.axis].length - 1).map((n, k) => {
        const need = gutter + n * spacing;
        return prices[c.first + k]! + (eta * (need - gaps[i]!.width)) / Math.max(1e-9, now[i]!.need);
      });
      // A place with no lane sells nothing, so it has no price.
      capPrices(own.map((p, k) => (lanes[c.first + k]! > 0 ? p : 0))).forEach((p, k) => (prices[c.first + k] = p));
    });
    // The links choose one after the other, the one that pays the most first. Each choice changes the asked prices, so the links do not all go to one new gap.
    const pays = links.map((_, l) => {
      const way = known[l]![taken[l]!]!;
      put(way, -weight[l]!);
      const sum = bill(way, weight[l]!) - known[l]![0]!.length;
      put(way, weight[l]!);
      return sum;
    });
    const order = links.map((_, l) => l).filter((l) => pays[l]! > 1e-9).sort((a, b) => pays[b]! - pays[a]! || a - b);
    if (order.length === 0) break;
    for (const l of order) {
      const ways = known[l]!;
      const w = weight[l]!;
      put(ways[taken[l]!]!, -w);
      const way = (search ??= makeSearch())(l);
      if (way && ways.every((k) => Math.abs(k.length - way.length) > 1e-6 || k.stays.length !== way.stays.length || k.stays.some((s, m) => s.place !== way.stays[m]!.place))) ways.push(way);
      const bills = ways.map((k) => bill(k, w));
      // The present way stays when it is one of the cheapest ways.
      taken[l] = bills.reduce((b, v, k) => (v < bills[b]! - 1e-9 ? k : b), taken[l]!);
      put(ways[taken[l]!]!, w);
    }
  }
  return { gaps: best!.gaps, rounds: log };
}

/** This function gives the gaps of the room strategy `market`. The function `runMarket` tells how the prices move. */
export function marketRoom(items: readonly Boxed[], links: readonly RoomLink[], options: MarketOptions = {}): Gap[] {
  return runMarket(items, links, options).gaps;
}
