/**
 * The room strategy `displace` (EDA-039): no gap opens as a whole. Each box moves by the least distance that gives the lanes their room.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import type { Boxed, Gap, RoomLink } from "../index.ts";
import { fitBudget, lowOf, moveRoom, pushApart, type AxisRoom, type FacingPair, type MoveOptions, type MoveRule } from "../moves.ts";

/** The options of the room strategy `displace`. */
export interface DisplaceOptions extends MoveOptions {
  /** With `true`, the boxes that start at one line move together, so the columns and the rows stay straight. The default is `false`. */
  readonly straight?: boolean;
  /** The most passes over the rules of the distances. The default is 200. */
  readonly passes?: number;
}

/** The default options of the room strategy `displace`. */
export const DISPLACE_DEFAULTS: Readonly<Required<Pick<DisplaceOptions, "area" | "straight" | "passes">>> = Object.freeze({ area: 1.25, straight: false, passes: 200 });

/** The declarations of the own options of the room strategy `displace` (EDA-039). The other options are the options of `routes`. */
export const DISPLACE_OWN_SCHEMA: OptionSchema<Required<Pick<DisplaceOptions, "area" | "straight" | "passes">>> = {
  area: { type: "number", min: 1, max: 2, step: 0.05, marks: [1.1, 1.25, 1.5], default: 1.25, describe: "The largest area of the board after the strategy, as a share of its area before." },
  straight: { type: "boolean", default: false, describe: "The boxes that start at one line move together, so the columns and the rows stay straight." },
  passes: { type: "integer", min: 1, max: 1000, step: 1, marks: [20, 200, 1000], default: 200, describe: "The most passes over the rules of the distances." },
};

/** The largest break of a rule, in units of the board, that stops the passes. */
const CLOSE = 1e-3;

/**
 * This function gives the moves with the least sum of `weight × move²` that keep each rule. It uses the row action of Hildreth (1957).
 * Each rule has a push that is never negative. A pass changes each push so that its rule holds, and the two sides share the move by their weights.
 * The last step is `pushApart`, so each rule holds exactly, also when the passes stop early. The rules have the order of `facingPairs`.
 */
export function leastMoves(weight: readonly number[], rules: readonly MoveRule[], passes: number): number[] {
  const moves = weight.map(() => 0);
  const push = rules.map(() => 0);
  for (let pass = 0; pass < passes; pass++) {
    let worst = 0;
    for (let k = 0; k < rules.length; k++) {
      // Two directions in turn carry a push along a row of boxes in fewer passes.
      const r = pass % 2 === 0 ? k : rules.length - 1 - k;
      const { a, b, least } = rules[r]!;
      const share = 1 / weight[a]! + 1 / weight[b]!;
      const change = Math.max(-push[r]!, (least - (moves[b]! - moves[a]!)) / share);
      if (change === 0) continue;
      push[r]! += change;
      moves[a]! -= change / weight[a]!;
      moves[b]! += change / weight[b]!;
      worst = Math.max(worst, Math.abs(change) * share);
    }
    if (worst <= CLOSE) break;
  }
  return pushApart(moves, rules);
}

/** This function gives the moves of the boxes on one axis. With `straight`, one variable stands for all boxes that start at one line. */
function displaceMoves(room: AxisRoom, pairs: readonly FacingPair[], straight: boolean, passes: number): number[] {
  const { axis, boxes, snap } = room;
  const of = boxes.map((_, i) => i);
  if (straight) {
    let [line, at] = [-1, -Infinity];
    for (const i of boxes.map((_, k) => k).sort((p, q) => lowOf(boxes[p]!, axis) - lowOf(boxes[q]!, axis) || p - q)) {
      const start = lowOf(boxes[i]!, axis);
      if (start - at > snap) [line, at] = [line + 1, start];
      of[i] = line;
    }
  }
  const weight = new Array<number>(boxes.length ? Math.max(...of) + 1 : 0).fill(0);
  for (const g of of) weight[g]!++;
  // The distance of a pair with room can shrink, down to its need. Two boxes of one line have no rule.
  const rules = pairs.flatMap((p): MoveRule[] => (of[p.a] === of[p.b] ? [] : [{ a: of[p.a]!, b: of[p.b]!, least: p.need - p.have }]));
  const moves = leastMoves(weight, rules, passes);
  return of.map((g) => moves[g]!);
}

/**
 * This function gives the gaps of the room strategy `displace`. A box can also move to the left or up, so the board grows on both sides of a full channel.
 * Two boxes that face each other keep the need of their lanes, and with no lane they keep their distance or the gutter.
 */
export function displaceRoom(items: readonly Boxed[], links: readonly RoomLink[], options: DisplaceOptions = {}): Gap[] {
  const { straight = DISPLACE_DEFAULTS.straight, passes = DISPLACE_DEFAULTS.passes, ...move } = options;
  return moveRoom(items, links, move, (room, gutter) => fitBudget(room, gutter, (pairs) => displaceMoves(room, pairs, straight, passes)));
}
