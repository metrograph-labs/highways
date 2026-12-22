/**
 * The plug strategy `golden` (NAT-032): the plugs of one side sit at golden-ratio steps along the side, as the seeds of a sunflower.
 * Each new slot lands in one of the largest gaps between the slots before it, and no slot before it moves.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import type { PlugInput, PlugPair } from "../../strategies/model.ts";
import { facingPlugEnds, freeSides, movePlugs, plugPairs, plugPlaces, plugSpans } from "../free-ends.ts";
import { keyOf } from "../walls.ts";

/** The edge that takes each slot. With `arrival`, the edge number k of the side takes the slot number k. With `angle`, the slots go to the edges in the order of their angles. */
export type GoldenOrder = "arrival" | "angle";

/** The values of `GoldenOrder`. */
export const GOLDEN_ORDERS: readonly GoldenOrder[] = Object.freeze(["arrival", "angle"]);

/** The options of the plug strategy `golden`. */
export interface GoldenOptions {
  /** The edge that takes each slot. The default is `arrival`: a new edge at the end of the list moves no other plug. */
  readonly order: GoldenOrder;
  /** The place of the slot number 0, as a share of the side from 0 to 1. The default is 0.5, the middle. */
  readonly offset: number;
  /** The distance from a plug to a corner of its box, or a quarter of the side when the side is short. The default is 6. */
  readonly inset: number;
}

/** The default options of the plug strategy `golden`. */
export const GOLDEN_DEFAULTS: Readonly<GoldenOptions> = Object.freeze({ order: "arrival", offset: 0.5, inset: 6 });

/** The declarations of the options of the plug strategy `golden` (NAT-032). */
export const GOLDEN_SCHEMA: OptionSchema<GoldenOptions> = {
  order: { type: "enum", values: GOLDEN_ORDERS, default: "arrival", describe: "The edge that takes each slot: the edges in their order, so a new edge moves no plug, or the edges in the order of their angles." },
  offset: { type: "number", min: 0, max: 1, step: 0.05, marks: [0, 0.5, 1], default: 0.5, describe: "The place of the first slot, as a share of the side." },
  inset: { type: "number", min: 0, max: 12, step: 1, default: 6, describe: "A plug stays this far from the corners of its side." },
};

/** The step between two slots, as a share of the side: 1 divided by the golden ratio. */
const STEP = (Math.sqrt(5) - 1) / 2;

/**
 * This function gives the first `count` golden slots, each from 0 to 1. The slot k is the fraction part of `offset + k / phi`.
 * The gaps between the sorted slots have at most 3 lengths. The slots of a smaller count are the first slots of a larger count.
 */
export function goldenSlots(count: number, offset: number = GOLDEN_DEFAULTS.offset): number[] {
  return Array.from({ length: Math.max(0, count) }, (_, k) => {
    const x = offset + k * STEP;
    return x - Math.floor(x);
  });
}

/**
 * This function gives the plugs of the plug strategy `golden`. The sides come from `facing`, and each side with 2 free plugs or more uses the golden slots.
 * A side with one free plug keeps the plug of `facing`. A fixed plug does not move, and a plug of a port with a `range` gets its slot in its range.
 */
export function goldenEnds(input: PlugInput, options: Partial<GoldenOptions> = {}): PlugPair[] {
  const o = { ...GOLDEN_DEFAULTS, ...options };
  const ends = facingPlugEnds(input.graph);
  for (const side of freeSides(ends)) {
    const count = side.plugs.length;
    if (count < 2) continue;
    const slots = goldenSlots(count, o.offset);
    const share = new Array<number>(count);
    if (o.order === "arrival") slots.forEach((s, i) => (share[i] = s));
    else {
      const ideal = plugPlaces(side);
      const keys = side.plugs.map((p) => keyOf(side.node.box, side.side, p.far));
      const edges = keys.map((_, i) => i).sort((a, b) => keys[a]! - keys[b]! || ideal[a]! - ideal[b]! || a - b);
      [...slots].sort((a, b) => a - b).forEach((s, i) => (share[edges[i]!] = s));
    }
    movePlugs(
      side,
      plugSpans(side, o.inset).map(([lo, hi], i) => lo + share[i]! * (hi - lo)),
    );
  }
  return plugPairs(ends);
}
