/**
 * The plug strategy `divided` (RULE-057): a side has two halves, as the two directions of a road.
 * The edges that leave a box use one half, and the edges that come in use the other half.
 */
import { TRAFFIC_RULES, type TrafficRule } from "../../highways/divided/index.ts";
import type { Side } from "../../model.ts";
import type { PlugInput, PlugPair } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { facingPlugEnds, freeSides, movePlugs, plugPairs, plugPlaces, plugSpans, type FreeSide } from "../free-ends.ts";
import { placeInIntervals } from "../range.ts";
import { alongOf } from "../walls.ts";

/** The options of the plug strategy `divided`. */
export interface DividedPlugOptions {
  /** The side of the road of the traffic. With `right`, the edges that leave a box start on the right half of the side. The default is `right`. */
  readonly rule: TrafficRule;
  /** The least gap between two plugs of one direction. The default is 8. */
  readonly gap: number;
  /** The extra gap between the two directions. The default is 12. */
  readonly median: number;
  /** The distance from a plug to a corner of its box, or a quarter of the side when the side is short. The default is 6. */
  readonly inset: number;
  /** The work limit: a side with more free plugs keeps the plugs of `facing`. The default is 256. */
  readonly most: number;
}

/** The defaults of the plug strategy `divided`. */
export const DIVIDED_PLUG_DEFAULTS: Readonly<DividedPlugOptions> = Object.freeze({ rule: "right", gap: 8, median: 12, inset: 6, most: 256 });

/** The declarations of the options of the plug strategy `divided` (RULE-057). */
export const DIVIDED_PLUG_SCHEMA: OptionSchema<DividedPlugOptions> = {
  rule: { type: "enum", values: TRAFFIC_RULES, default: "right", describe: "The side of the road that the traffic keeps to." },
  gap: { type: "number", min: 0, max: 32, step: 1, marks: [0, 4, 8, 16], default: 8, describe: "The least gap between two plugs of one direction." },
  median: { type: "number", min: 0, max: 48, step: 1, marks: [0, 12, 24], default: 12, describe: "The extra gap between the two directions." },
  inset: { type: "number", min: 0, max: 24, step: 1, marks: [0, 6, 12], default: 6, describe: "The distance from a plug to a corner of its box." },
  most: { type: "integer", min: 1, max: 1024, step: 1, marks: [64, 256], default: 256, describe: "A side with more free plugs keeps the plugs of `facing`." },
};

/**
 * This function tells if the edges that leave a box have the first half of a side, the half with the small coordinates.
 * The y axis points down. So the right of a driver to the west is the top of the side.
 * The right of a driver to the south is its left end.
 */
export function leavesFirst(side: Side, rule: TrafficRule): boolean {
  return (side === "west" || side === "south") === (rule === "right");
}

/**
 * This function gives the places of the free plugs of one side, in the order of its plugs.
 * The plugs of one direction come first, then the plugs of the other direction. In one direction, the plugs keep the order of the places where they face their far ends.
 * Each plug moves the least distance in the sum of the squares, and it stays in its interval (`placeInIntervals`). The gaps shrink together on a short side.
 */
function dividedPlaces(side: FreeSide, o: Readonly<DividedPlugOptions>): number[] {
  const ideal = plugPlaces(side);
  const along = alongOf(side.side);
  const across = along === "x" ? "y" : "x";
  const first = leavesFirst(side.side, o.rule) ? 0 : 1;
  const { plugs } = side;
  // The id of the edge is the last key, so the order of the edges does not change the result.
  const order = plugs
    .map((_, i) => i)
    .sort((a, b) => {
      const [p, q] = [plugs[a]!, plugs[b]!];
      if (p.end !== q.end) return p.end === first ? -1 : 1;
      return ideal[a]! - ideal[b]! || p.far[along] - q.far[along] || p.far[across] - q.far[across] || (p.ends.edge.id < q.ends.edge.id ? -1 : 1);
    });
  const spans = plugSpans(side, o.inset);
  const placed = placeInIntervals(
    order.map((i) => ideal[i]!),
    order.map((i) => spans[i]![0]),
    order.map((i) => spans[i]![1]),
    o.gap,
    (a, b) => o.gap + (plugs[order[a]!]!.end === plugs[order[b]!]!.end ? 0 : o.median),
  );
  const out = new Array<number>(plugs.length);
  order.forEach((i, k) => {
    out[i] = placed[k]!;
  });
  return out;
}

/**
 * This function gives the plugs of the plug strategy `divided` (RULE-057): the plugs of `facing`, then two halves for the two directions on each side.
 * A fixed plug does not move. A plug of a port with a `range` stays in its range (PORT-RANGE).
 * The output has one entry for each edge with two known nodes, in the order of the edges.
 */
export function dividedEnds(input: PlugInput, options: Partial<DividedPlugOptions> = {}): PlugPair[] {
  const o = { ...DIVIDED_PLUG_DEFAULTS, ...options };
  const ends = facingPlugEnds(input.graph);
  for (const side of freeSides(ends)) if (side.plugs.length > 1 && side.plugs.length <= o.most) movePlugs(side, dividedPlaces(side, o));
  return plugPairs(ends);
}
