import { curveIndex, HILBERT_CURVE } from "@mark1russell7/layout-contract";
import { center, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import { listBounds, mergedSections } from "../merge.ts";

/** The sort of the nodes of the rule `pack`: sort-tile-recursive (`str`), or the order along a Hilbert curve. */
export type PackOrder = "str" | "hilbert";

/** The options of the grouping rule `pack` (S4 and S5 of GRP-R). */
export interface PackOptions {
  /**
   * The sort of the nodes. The value `str` cuts the board into slices across x, and sorts each slice on y. It does the same with the boxes of each level.
   * The value `hilbert` sorts the centers along a Hilbert curve one time, and each level takes runs of that order. The default is `str`.
   */
  readonly order?: PackOrder;
  /** The number of nodes of a full leaf (`b`). The default is 8, as `cap` of the quadtree. */
  readonly leaf?: number;
  /** The largest number of children of a section above the leaves. The default is 4. */
  readonly fanout?: number;
  /** The share of `leaf` that each leaf holds. The default is 1. */
  readonly fill?: number;
}

/** The default values of `PackOptions`. */
export const PACK_DEFAULTS: Readonly<Required<PackOptions>> = Object.freeze({ order: "str", leaf: 8, fanout: 4, fill: 1 });

/** The side of the grid of the order `hilbert`. The Hilbert index of a cell is then less than 2 to the power 32. */
const HILBERT_SIDE = 65_536;

/** This function gives the numbers of the points in the order of STR. The points make slices across x with `size · s` points each, and each slice is in the order of y. */
function strOrder(points: readonly Point[], size: number): number[] {
  const byX = points.map((_, i) => i).sort((i, j) => points[i]!.x - points[j]!.x || i - j);
  const step = size * Math.ceil(Math.sqrt(Math.ceil(points.length / size)));
  const out: number[] = [];
  for (let at = 0; at < byX.length; at += step) for (const i of byX.slice(at, at + step).sort((i, j) => points[i]!.y - points[j]!.y || i - j)) out.push(i);
  return out;
}

/** This function gives the numbers of the points in their order along a Hilbert curve. The curve fills the square of the longer side of the points. */
function hilbertOrder(points: readonly Point[]): number[] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const side = Math.max(x1 - x0, y1 - y0);
  const cell = (v: number): number => (side > 0 ? Math.min(HILBERT_SIDE - 1, Math.floor((v / side) * HILBERT_SIDE)) : 0);
  const key = points.map((p) => curveIndex(HILBERT_CURVE, cell(p.x - x0), cell(p.y - y0), HILBERT_SIDE));
  return points.map((_, i) => i).sort((i, j) => key[i]! - key[j]! || i - j);
}

/**
 * This function gives the tree of sections of the grouping rule `pack`: the packing of an R-tree from the bottom up (S4 and S5 of GRP-R).
 * It fills leaves of `leaf · fill` nodes, then it puts each `fanout` groups of a level in one group of the level above.
 * It stops when `fanout` groups or fewer stay. A board that fits in one leaf gives the root alone.
 *
 * The rule reads no edge. Each leaf has the same number of nodes, but for the last one of the order. The time is `n log n`, for boards of 100 000 nodes.
 * The boxes of two groups can overlap, because no line divides the groups.
 */
export function packGroups(graph: Graph, options: PackOptions = {}): Section {
  const o: Required<PackOptions> = { ...PACK_DEFAULTS, ...options };
  const nodes = graph.nodes;
  const leaf = Math.max(1, Math.round(Math.max(1, o.leaf) * Math.min(1, Math.max(0, o.fill))));
  const fanout = Math.max(2, Math.floor(o.fanout));
  const levels: Int32Array[] = [];
  let groups: number[][] = nodes.map((_, i) => [i]);
  let size = leaf;
  while (groups.length > size) {
    const points = groups.map((g) => center(listBounds(nodes, g)));
    // The groups of the order `hilbert` stay in the order of the curve, so only the nodes sort.
    const order = o.order === "str" ? strOrder(points, size) : levels.length === 0 ? hilbertOrder(points) : groups.map((_, i) => i);
    const next: number[][] = [];
    for (let at = 0; at < order.length; at += size) next.push(order.slice(at, at + size).flatMap((g) => groups[g]!));
    const level = new Int32Array(nodes.length);
    next.forEach((g, k) => {
      for (const i of g) level[i] = k;
    });
    levels.push(level);
    groups = next;
    size = fanout;
  }
  return mergedSections(nodes, levels.reverse());
}
