/**
 * Moves of single boxes for the step `room`. The strategies `gusset`, `seams` and `displace` share this code.
 * The other room strategies open whole gaps. These three move each box by its own distance, and give the distances in `Gap.moves`.
 */
import type { Box } from "../geom.ts";
import { Grid, segmentBounds } from "../grid.ts";
import { boardGaps, openGaps, type Boxed, type Gap, type RoomLink, type RoomOptions } from "./index.ts";
import { alongSpans, density, joinSpans, other, probeWays, type Axis } from "./ways.ts";

/** The options that the strategies with moves share. */
export interface MoveOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap"> {
  /** The largest area of the board after the strategy, as a share of its area before. Each axis grows by the square root or less. The default is 1.25. */
  readonly area?: number;
}

/** Two boxes that face each other along an axis, by their index. The box `a` ends before the box `b` starts, and a line along the axis meets both. */
export interface FacingPair {
  /** The index of the box before the channel. */
  readonly a: number;
  /** The index of the box after the channel. */
  readonly b: number;
  /** The present distance between the two boxes. */
  readonly have: number;
  /** The number of lanes that go along the channel between the two boxes. */
  readonly lanes: number;
  /** The distance that the lanes need: `gutter + lanes × spacing`. A pair with no lane needs its present distance, and at most the gutter. */
  readonly need: number;
  /** The part of the other axis where the two boxes face each other. */
  readonly from: number;
  readonly to: number;
}

/** One rule of the distances: the move of `b` minus the move of `a` is `least` or more. The box `a` comes before the box `b`. */
export interface MoveRule {
  readonly a: number;
  readonly b: number;
  readonly least: number;
}

/** The input of the solver of one axis. */
export interface AxisRoom {
  readonly axis: Axis;
  /** The boxes with the moves of the axis before this one. */
  readonly boxes: readonly Box[];
  readonly pairs: readonly FacingPair[];
  /** The largest growth of the board on this axis. */
  readonly budget: number;
  readonly snap: number;
}

export const lowOf = (b: Box, a: Axis): number => (a === "x" ? b.x : b.y);
export const highOf = (b: Box, a: Axis): number => (a === "x" ? b.x + b.w : b.y + b.h);

/**
 * This function gives the pairs of boxes that face each other along an axis, in the order of the start of the box after the channel.
 * A pair stays out only when nearer boxes hide it at each place. One of these boxes must be between the two boxes. The rules of the other pairs then hold it apart.
 */
export function facingPairs(boxes: readonly Box[], axis: Axis, snap: number): { a: number; b: number; from: number; to: number }[] {
  const across = other(axis);
  const low = boxes.map((b) => lowOf(b, axis));
  const high = boxes.map((b) => highOf(b, axis));
  const from = boxes.map((b) => lowOf(b, across));
  const to = boxes.map((b) => highOf(b, across));
  const byEnd = boxes.map((_, i) => i).sort((p, q) => high[q]! - high[p]! || p - q);
  const byStart = boxes.map((_, i) => i).sort((p, q) => low[p]! - low[q]! || p - q);
  const meet = (p: number, q: number): boolean => Math.min(to[p]!, to[q]!) - Math.max(from[p]!, from[q]!) > 1e-9;
  const out: { a: number; b: number; from: number; to: number }[] = [];
  for (const b of byStart) {
    const near: number[] = [];
    let open: [number, number][] = [[from[b]!, to[b]!]];
    for (const a of byEnd) {
      if (a === b || high[a]! > low[b]! + snap || low[a]! >= low[b]! || !meet(a, b)) continue;
      const seen = open.some(([u, v]) => Math.min(v, to[a]!) - Math.max(u, from[a]!) > 1e-9);
      if (!seen && near.some((c) => low[c]! >= high[a]! - 1e-9 && meet(a, c))) continue;
      near.push(a);
      open = open.flatMap(([u, v]): [number, number][] =>
        (
          [
            [u, Math.min(v, from[a]!)],
            [Math.max(u, to[a]!), v],
          ] as [number, number][]
        ).filter(([p, q]) => q - p > 1e-9),
      );
      out.push({ a, b, from: Math.max(from[a]!, from[b]!), to: Math.min(to[a]!, to[b]!) });
    }
  }
  return out;
}

/** This function moves each box after the channel of a rule, until each rule holds. The rules have the order of `facingPairs`, so one pass is sufficient. */
export function pushApart(moves: readonly number[], rules: readonly MoveRule[]): number[] {
  const out = [...moves];
  for (const { a, b, least } of rules) out[b] = Math.max(out[b]!, out[a]! + least);
  return out;
}

/** This function gives the size of the board on an axis after the moves of its boxes. A board with no box gives 0. */
function spanAfter(boxes: readonly Box[], axis: Axis, moves: readonly number[]): number {
  let [from, to] = [Infinity, -Infinity];
  boxes.forEach((b, i) => {
    from = Math.min(from, lowOf(b, axis) + moves[i]!);
    to = Math.max(to, highOf(b, axis) + moves[i]!);
  });
  return Math.max(0, to - from);
}

/** This function gives the growth of the board on an axis when its boxes move. */
export function growthOf(boxes: readonly Box[], axis: Axis, moves: readonly number[]): number {
  return spanAfter(boxes, axis, moves) - spanAfter(boxes, axis, boxes.map(() => 0));
}

/** The number of halvings of `fitBudget`. The last step is less than 1% of the room of the lanes. */
const HALVINGS = 7;

/**
 * This function runs a solver with less room for the lanes, until the growth of the board is in the budget. Each pair keeps the same share of the room of its lanes.
 * A pair with a lane keeps its gutter. So a board can grow more than the budget when its gutters alone need more.
 */
export function fitBudget(room: AxisRoom, gutter: number, solve: (pairs: readonly FacingPair[]) => number[]): number[] {
  const at = (share: number): number[] => solve(room.pairs.map((p) => (p.lanes > 0 ? { ...p, need: gutter + share * (p.need - gutter) } : p)));
  const full = at(1);
  if (growthOf(room.boxes, room.axis, full) <= room.budget + 1e-9) return full;
  let best = at(0);
  if (growthOf(room.boxes, room.axis, best) > room.budget) return best;
  let [low, high] = [0, 1];
  for (let k = 0; k < HALVINGS; k++) {
    const mid = (low + high) / 2;
    const moves = at(mid);
    if (growthOf(room.boxes, room.axis, moves) <= room.budget + 1e-9) [low, best] = [mid, moves];
    else high = mid;
  }
  return best;
}

/**
 * This function gives the gaps of a room strategy that moves each box alone. It routes the links one time on the board with each gap open to the gutter.
 * Then it solves the axis `x` and after it the axis `y`. The pairs of the second axis come from the boxes after the first moves.
 * Two boxes apart on `x` stay apart there. Two boxes that meet on `x` after the first moves are apart on `y`, and the rules of `y` keep them apart.
 * Thus no solver that keeps its rules makes an overlap.
 */
export function moveRoom(items: readonly Boxed[], links: readonly RoomLink[], options: MoveOptions, solve: (room: AxisRoom, gutter: number, spacing: number) => number[]): Gap[] {
  const { gutter = 8, spacing = 4, snap = 0.5, area = 1.25 } = options;
  const gaps = boardGaps(items, snap);
  const probe = openGaps(items, gaps.map((g) => ({ ...g, need: Math.max(g.width, gutter) })), snap).map((i) => i.box);
  const lanesIn = laneReader(probeWays(items.map((i, k) => ({ ...i, box: probe[k]! })), links, gutter, options.router), (i) => (options.lanes === "count" ? Math.max(1, links[i]!.count ?? 1) : 1));
  let boxes: Box[] = items.map((i) => i.box);
  const out: Gap[] = [];
  for (const axis of ["x", "y"] as const) {
    const across = other(axis);
    const own = gaps.filter((g) => g.axis === axis);
    const pairs = facingPairs(boxes, axis, snap).map(({ a, b, from, to }): FacingPair => {
      const have = lowOf(boxes[b]!, axis) - highOf(boxes[a]!, axis);
      const [p, q] = [probe[a]!, probe[b]!];
      const lanes = lanesIn(axis, highOf(p, axis), lowOf(q, axis), Math.max(lowOf(p, across), lowOf(q, across)), Math.min(highOf(p, across), highOf(q, across)));
      return { a, b, have, lanes, need: lanes > 0 ? gutter + lanes * spacing : Math.min(have, gutter), from, to };
    });
    const still = boxes.map(() => 0);
    const budget = (Math.sqrt(Math.max(1, area)) - 1) * spanAfter(boxes, axis, still);
    const moves = own.length ? solve({ axis, boxes, pairs, budget, snap }, gutter, spacing) : still;
    out.push(...movedGaps(items, own, pairs, moves));
    boxes = boxes.map((b, i) => (axis === "x" ? { ...b, x: b.x + moves[i]! } : { ...b, y: b.y + moves[i]! }));
  }
  return out;
}

/**
 * This function puts the moves of the boxes in the gaps of one axis. The move of a box is in the gap where the box starts, and the first gap also has the boxes before it.
 * The lanes and the need of a gap are the largest ones of the pairs whose second box starts at the gap.
 */
function movedGaps(items: readonly Boxed[], gaps: readonly Gap[], pairs: readonly FacingPair[], moves: readonly number[]): Gap[] {
  const at = new Map<string, number>();
  gaps.forEach((g, k) => {
    for (const id of g.after) at.set(id, k);
  });
  const lanes = gaps.map(() => 0);
  const need = gaps.map((g) => g.width);
  for (const p of pairs) {
    const k = at.get(items[p.b]!.id);
    if (k === undefined || p.lanes === 0) continue;
    lanes[k] = Math.max(lanes[k]!, p.lanes);
    need[k] = Math.max(need[k]!, p.need);
  }
  const own: [string, number][][] = gaps.map(() => []);
  items.forEach((i, k) => {
    if (moves[k] !== 0) own[at.get(i.id) ?? 0]?.push([i.id, moves[k]!]);
  });
  return gaps.map((g, k) => ({ ...g, lanes: lanes[k]!, need: need[k]!, moves: Object.fromEntries(own[k]!) }));
}

/** This function gives a reader of the lanes in a part of a channel. The value is the largest number of ways that go along the axis of the channel at one place of the part. */
function laneReader(ways: ReturnType<typeof probeWays>, weight: (way: number) => number): (axis: Axis, lo: number, hi: number, from: number, to: number) => number {
  let [size, count] = [0, 0];
  for (const w of ways)
    for (let i = 1; i < w.length; i++) {
      size += Math.max(Math.abs(w[i]!.x - w[i - 1]!.x), Math.abs(w[i]!.y - w[i - 1]!.y));
      count++;
    }
  const grid = new Grid<{ readonly way: number; readonly leg: number }>(Math.max(8, count ? size / count : 8));
  ways.forEach((w, way) => {
    for (let leg = 1; leg < w.length; leg++) grid.add({ way, leg }, segmentBounds(w[leg - 1]!, w[leg]!));
  });
  return (axis, lo, hi, from, to) => {
    if (hi < lo || to <= from) return 0;
    const spans = new Map<number, [number, number][]>();
    grid.query(axis === "x" ? { x: lo, y: from, w: hi - lo, h: to - from } : { x: from, y: lo, w: to - from, h: hi - lo }, ({ way, leg }) => {
      for (const [u, v] of alongSpans([ways[way]![leg - 1]!, ways[way]![leg]!], axis, lo, hi)) {
        const part: [number, number] = [Math.max(u, from), Math.min(v, to)];
        if (part[1] - part[0] <= 1e-6) continue;
        const list = spans.get(way);
        if (list) list.push(part);
        else spans.set(way, [part]);
      }
    });
    return density([...spans].flatMap(([way, list]) => joinSpans(list).map(([u, v]) => ({ from: u, to: v, w: weight(way) }))));
  };
}
