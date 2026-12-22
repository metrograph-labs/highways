/**
 * The plug strategy `diagonal` (WILD-006): a box also has a plug at each of its four corners, with a diagonal normal. An edge near 45 degrees leaves from a corner.
 */
import { center, type Box, type Point } from "../../geom.ts";
import type { PlugInput, PlugPair } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { fixedPortPoint } from "../../model.ts";
import type { Plug } from "../../plugs.ts";
import { endOf, facingPlugEnds, plugPairs, type PlugEnds } from "../free-ends.ts";
import { portOfEnd } from "../range.ts";

/** The options of the plug strategy `diagonal`. */
export interface DiagonalOptions {
  /**
   * The direction of an edge has a part on the x axis and a part on the y axis. The edge leaves from a corner when the smaller part is at least this share of the larger one.
   * The value 0.4 is a window of approximately 23 degrees on each side of the diagonal, and 1 gives a corner to an exact diagonal only. The default is 0.4.
   */
  readonly share: number;
  /** The most plugs at one corner of a box. The edges nearest to the diagonal go first, and the other edges keep the plug of `facing`. The default is 2. */
  readonly limit: number;
}

/** The default options of the plug strategy `diagonal`. */
export const DIAGONAL_DEFAULTS: Readonly<DiagonalOptions> = Object.freeze({ share: 0.4, limit: 2 });

/** The declarations of the options of the plug strategy `diagonal` (WILD-006). */
export const DIAGONAL_SCHEMA: OptionSchema<DiagonalOptions> = {
  share: { type: "number", min: 0.1, max: 1, step: 0.05, marks: [0.2, 0.4, 0.7], default: 0.4, describe: "An edge leaves from a corner when the smaller part of its direction is at least this share of the larger part." },
  limit: { type: "integer", min: 0, max: 16, step: 1, marks: [0, 1, 2, 4], default: 2, describe: "The most plugs at one corner of a box. The edges nearest to the diagonal go first." },
};

const HALF = Math.sqrt(0.5);

/** This function gives the plug at the corner of a box in the direction `d`. */
export function cornerPlug(box: Box, d: Point): Plug {
  return { point: { x: d.x > 0 ? box.x + box.w : box.x, y: d.y > 0 ? box.y + box.h : box.y }, normal: { x: d.x > 0 ? HALF : -HALF, y: d.y > 0 ? HALF : -HALF } };
}

/**
 * This function gives the plugs of the plug strategy `diagonal`. It starts from the plugs of `facing`.
 * A free end whose direction is near a diagonal goes to the corner of its box, until the corner has `limit` plugs.
 * A corner is on two sides. So a fixed plug, a plug with a side and a plug of a port with a `range` do not move.
 */
export function diagonalEnds(input: PlugInput, options: Partial<DiagonalOptions> = {}): PlugPair[] {
  const { share, limit } = { ...DIAGONAL_DEFAULTS, ...options };
  const list = facingPlugEnds(input.graph);
  const corners = new Map<string, { ends: PlugEnds; end: 0 | 1; near: number; plug: Plug }[]>();
  for (const ends of list) {
    for (const end of [0, 1] as const) {
      const node = ends.nodes[end];
      const port = endOf(ends.edge, end);
      const own = portOfEnd(node, port);
      if (fixedPortPoint(node, port) !== undefined || own?.side !== undefined || own?.range !== undefined) continue;
      const a = center(node.box);
      const b = center(ends.nodes[end === 0 ? 1 : 0].box);
      const d = { x: b.x - a.x, y: b.y - a.y };
      const large = Math.max(Math.abs(d.x), Math.abs(d.y));
      const near = large > 0 ? Math.min(Math.abs(d.x), Math.abs(d.y)) / large : 0;
      if (near < share) continue;
      const key = JSON.stringify([node.id, d.x > 0, d.y > 0]);
      const known = corners.get(key) ?? [];
      known.push({ ends, end, near, plug: cornerPlug(node.box, d) });
      corners.set(key, known);
    }
  }
  for (const known of corners.values()) for (const { ends, end, plug } of known.sort((p, q) => q.near - p.near).slice(0, Math.max(0, limit))) ends.plugs[end] = plug;
  return plugPairs(list);
}
