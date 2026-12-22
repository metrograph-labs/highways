/**
 * The plug strategy `spill` (WILD-004): a side has room for a number of plugs, and the ends that do not fit go to the next side.
 * A register allocator spills values in the same way: it has a fixed number of registers, and the cheapest values leave first.
 */
import { center, type Point } from "../../geom.ts";
import { fixedPortPoint, type Side } from "../../model.ts";
import { pointOnSide, SIDE_NORMAL } from "../../plugs.ts";
import type { PlugInput, PlugPair } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { endOf, facingPlugEnds, movePlugs, plugPairs, plugSpans, sideOfNormal, type FreePlug } from "../free-ends.ts";
import { portOfEnd, placeInIntervals } from "../range.ts";
import { alongOf, keyOf, pointAt } from "../walls.ts";

/** The side that an end can go to. With `near`, only the next side at the smaller angle. With `both`, also the next side on the other hand. */
export type SpillTo = "near" | "both";

/** The values of `SpillTo`. */
export const SPILL_TO: readonly SpillTo[] = Object.freeze(["near", "both"]);

/** The options of the plug strategy `spill`. */
export interface SpillOptions {
  /** The least distance between two plugs of a full side. It sets the capacity of each side. The default is 6. */
  readonly slot: number;
  /** The sides that an end can go to. The default is `both`. */
  readonly to: SpillTo;
  /** The most passes around each box, from 1 to 4. The default is 4. */
  readonly passes: number;
  /** The distance from a plug to a corner of its box, or a quarter of the side when the side is short. The default is 6. */
  readonly inset: number;
}

/** The default options of the plug strategy `spill`. */
export const SPILL_DEFAULTS: Readonly<SpillOptions> = Object.freeze({ slot: 6, to: "both", passes: 4, inset: 6 });

/** The declarations of the options of the plug strategy `spill` (WILD-004). */
export const SPILL_SCHEMA: OptionSchema<SpillOptions> = {
  slot: { type: "number", min: 2, max: 16, step: 1, marks: [2, 6, 8, 16], default: 6, describe: "The least distance between two plugs of a full side. It sets the capacity of each side." },
  to: { type: "enum", values: SPILL_TO, default: "both", describe: "The sides that an end can go to: the next side at the smaller angle, or the next side on each hand." },
  passes: { type: "integer", min: 1, max: 4, step: 1, default: 4, describe: "The most passes around each box." },
  inset: { type: "number", min: 0, max: 12, step: 1, default: 6, describe: "A plug stays this far from the corners of its side." },
};

/** The sides of a box, clockwise. */
const CLOCKWISE: readonly Side[] = ["north", "east", "south", "west"];

/** This function gives the capacity of a side: the plugs that fit at the distance `slot`, and 1 or more. */
export function sideCapacity(length: number, slot: number): number {
  return Math.max(1, Math.floor(length / Math.max(1e-6, slot)) - 1);
}

/** One end at a box: its side, and if it can go to another side. */
interface Slot {
  readonly plug: FreePlug;
  readonly toward: Point;
  readonly free: boolean;
  side: number;
}

/** This function gives the point of a side for a far point. A far point behind the side gets the nearest point along the side. */
function idealOn(box: Slot["plug"]["ends"]["nodes"][0]["box"], side: Side, toward: Point, inset: number): Point {
  const c = center(box);
  const n = SIDE_NORMAL[side];
  if ((toward.x - c.x) * n.x + (toward.y - c.y) * n.y > 0) return pointOnSide(box, side, toward, inset);
  return pointAt(box, side, toward[alongOf(side)]);
}

/**
 * This function gives the plugs of the plug strategy `spill`. It starts from the plugs of `facing`.
 * A side holds at most `sideCapacity` plugs. The plugs at a fixed point take their place first.
 * An end leaves a side that is too full, and the end with the least gain of angle leaves first. It goes only to a side that is less full after the move than its old side.
 * Thus the sum of the plugs over the capacity goes down with each move, and the passes stop.
 * A side that lost or got an end places its free plugs again, in the order of their angles and `slot` apart. Each other side keeps the plugs of `facing`.
 */
export function spillEnds(input: PlugInput, options: Partial<SpillOptions> = {}): PlugPair[] {
  const o = { ...SPILL_DEFAULTS, ...options };
  const ends = facingPlugEnds(input.graph);
  const cards = new Map<string, { readonly slots: Slot[]; readonly fixed: number[] }>();
  for (const e of ends) {
    for (const end of [0, 1] as const) {
      const node = e.nodes[end];
      let card = cards.get(node.id);
      if (!card) cards.set(node.id, (card = { slots: [], fixed: [0, 0, 0, 0] }));
      const side = CLOCKWISE.indexOf(sideOfNormal(e.plugs[end].normal));
      if (fixedPortPoint(node, endOf(e.edge, end)) !== undefined) {
        card.fixed[side]!++;
        continue;
      }
      const port = portOfEnd(node, endOf(e.edge, end));
      // A port with a side keeps its side.
      card.slots.push({ plug: { ends: e, end, port, far: e.plugs[end === 0 ? 1 : 0].point }, toward: center(e.nodes[end === 0 ? 1 : 0].box), free: port?.side === undefined, side });
    }
  }
  for (const { slots, fixed } of cards.values()) {
    if (slots.length < 2) continue;
    const { ends: first, end } = slots[0]!.plug;
    const { box } = first.nodes[end];
    const over = CLOCKWISE.map((s, k) => fixed[k]! - sideCapacity(alongOf(s) === "y" ? box.h : box.w, o.slot));
    for (const s of slots) over[s.side]!++;
    const changed = new Set<number>();
    for (let pass = 0; pass < o.passes && over.some((v) => v > 0); pass++) {
      let moved = false;
      for (let k = 0; k < 4; k++) {
        if (over[k]! <= 0) continue;
        const angle = (s: Slot, side: number): number => Math.abs(keyOf(box, CLOCKWISE[side]!, s.toward));
        const moves = slots.flatMap((s, i) => {
          if (!s.free || s.side !== k) return [];
          const next = [(k + 1) % 4, (k + 3) % 4].map((to) => ({ s, i, to, cost: angle(s, to) - angle(s, k) })).sort((a, b) => a.cost - b.cost || a.to - b.to);
          return o.to === "near" ? next.slice(0, 1) : next;
        });
        moves.sort((a, b) => a.cost - b.cost || a.i - b.i || a.to - b.to);
        for (const m of moves) {
          if (over[k]! <= 0) break;
          if (m.s.side !== k || over[m.to]! + 1 >= over[k]!) continue;
          m.s.side = m.to;
          over[k]!--;
          over[m.to]!++;
          changed.add(k).add(m.to);
          moved = true;
        }
      }
      if (!moved) break;
    }
    for (const k of changed) {
      const side = CLOCKWISE[k]!;
      const along = alongOf(side);
      const own = slots.filter((s) => s.side === k).map((s) => ({ s, key: keyOf(box, side, s.toward) }));
      own.sort((a, b) => a.key - b.key);
      for (const { s } of own) s.plug.ends.plugs[s.plug.end] = { point: idealOn(box, side, s.toward, o.inset), normal: SIDE_NORMAL[side] };
      const wall = { node: first.nodes[end], side, plugs: own.map(({ s }) => s.plug) };
      const spans = plugSpans(wall, o.inset);
      movePlugs(
        wall,
        placeInIntervals(
          own.map(({ s }) => s.plug.ends.plugs[s.plug.end].point[along]),
          spans.map((r) => r[0]),
          spans.map((r) => r[1]),
          o.slot,
        ),
      );
    }
  }
  return plugPairs(ends);
}
