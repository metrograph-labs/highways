/**
 * The room strategy `springs` (RULE-055). Each gap is a spring that pushes for the room of its lanes, and one spring on each axis pulls the board together.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { roomDemand, type Boxed, type Gap, type RoomLink, type RoomOptions } from "../index.ts";

/** The options of the room strategy `springs`. */
export interface RoomSpringOptions extends Pick<RoomOptions, "gutter" | "spacing" | "router" | "lanes" | "snap" | "passes" | "bends"> {
  /**
   * The stiffness of the board against that of one lane. The default is 1.
   * With the value 0, each gap gets its need. With a large value, the board keeps its size.
   */
  readonly tension?: number;
}

/** The default options of the room strategy `springs`. */
export const ROOM_SPRING_DEFAULTS: Readonly<Required<Pick<RoomSpringOptions, "tension">>> = Object.freeze({ tension: 1 });

/** The declarations of the own options of the room strategy `springs` (RULE-055). The other options are the options of `routes`. */
export const ROOM_SPRING_OWN_SCHEMA: OptionSchema<Required<Pick<RoomSpringOptions, "tension">>> = {
  tension: { type: "number", min: 0, max: 16, step: 0.25, marks: [0.5, 1, 4], default: 1, describe: "The stiffness of the board against that of one lane." },
};

/**
 * This function gives the growth of each gap at the balance of the springs. A gap with the stiffness `s` pushes with `s * (demand - x)`.
 * The board pulls with `tension * sum(x) / n` for `n` gaps, because `n` springs in one line are `n` times softer than one spring.
 * At the balance, each gap that grows pushes with the pull of the board, and a gap that pushes less gets 0. A stiffness must be more than 0.
 *
 * The balance has the least energy `sum(s * (demand - x)^2) / 2 + tension * sum(x)^2 / (2 * n)` with `x >= 0`.
 * The function finds it exactly: it drops the gaps with the smallest `s * demand`, until the pull is below the push of each gap that stays.
 */
export function springBalance(demand: readonly number[], stiffness: readonly number[], tension: number): number[] {
  if (demand.length === 0 || tension <= 0) return [...demand];
  const board = tension / demand.length;
  const order = demand.map((_, i) => i).sort((a, b) => stiffness[a]! * demand[a]! - stiffness[b]! * demand[b]! || a - b);
  let sum = demand.reduce((s, d) => s + d, 0);
  let soft = stiffness.reduce((s, k) => s + 1 / k, 0);
  let pull = 0;
  for (const i of order) {
    pull = (board * sum) / (1 + board * soft);
    if (stiffness[i]! * demand[i]! > pull) break;
    sum -= demand[i]!;
    soft -= 1 / stiffness[i]!;
  }
  return demand.map((d, i) => (stiffness[i]! * d > pull ? d - pull / stiffness[i]! : 0));
}

/**
 * This function gives the gaps of the room strategy `springs`. The demand is the demand of `routes` with no limit, and the stiffness of a gap is its number of lanes.
 * No option limits the growth. A gap with many lanes gets almost all of its need, and a gap with one lane gets a part of it.
 */
export function springRoom(items: readonly Boxed[], links: readonly RoomLink[], options: RoomSpringOptions = {}): Gap[] {
  const { tension = ROOM_SPRING_DEFAULTS.tension, ...room } = options;
  const out = roomDemand(items, links, room);
  for (const axis of ["x", "y"] as const) {
    const own = out.flatMap((g, i) => (g.axis === axis ? [i] : []));
    const demand = own.map((i) => Math.max(0, out[i]!.need - out[i]!.width));
    const got = springBalance(demand, own.map((i) => Math.max(1, out[i]!.lanes)), tension);
    own.forEach((i, k) => (out[i] = { ...out[i]!, need: out[i]!.width + got[k]! }));
  }
  return out;
}
