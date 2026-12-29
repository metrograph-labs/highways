import { center, type Point } from "../../geom.ts";
import type { Graph, Result, Side } from "../../model.ts";
import { SIDE_NORMAL } from "../../plugs.ts";
import { edgeWays, plugOn, type WayEnd } from "../edge-ways.ts";
import { straightWay } from "../straight.ts";

/** The side across from each side. */
const ACROSS: Readonly<Record<Side, Side>> = { north: "south", south: "north", east: "west", west: "east" };

/**
 * This function gives the elbow from the side `from` of the source to the side across from it. Without a gap between the two sides, it gives `undefined`.
 * With `touching`, two sides on one line are a gap of 0, and the elbow has its turn on that line.
 */
function elbow(source: WayEnd, target: WayEnd, from: Side, touching: boolean): Point[] | undefined {
  const a = plugOn(source, from);
  const b = plugOn(target, ACROSS[from]);
  const normal = SIDE_NORMAL[from];
  // The gap is on the axis `k`, and the turn goes along the axis `m`.
  const [k, m] = normal.x === 0 ? (["y", "x"] as const) : (["x", "y"] as const);
  const gap = (b[k] - a[k]) * normal[k];
  if (gap < 0 || (gap === 0 && !touching)) return undefined;
  if (a[m] === b[m]) return [a, b];
  const turn = { [k]: (a[k] + b[k]) / 2 };
  return [a, { ...a, ...turn }, { ...b, ...turn }, b];
}

/**
 * This function gives the way of one edge with at most two bends.
 *
 * - The way leaves the source at the middle of a side, and it turns at the middle of the gap. It enters the target at the side across from it.
 * - The side of a plug is a wish. When the two sides do not face each other, or have no gap, the way takes the sides that face along the longer distance.
 * - Without a gap there too, the way is the straight line between the two boxes. A fixed plug stays at its point in each case.
 */
export function elbowWay(source: WayEnd, target: WayEnd): Point[] {
  const wish = source.side ?? (target.side && ACROSS[target.side]);
  const [a, b] = [center(source.box), center(target.box)];
  const facing: Side = Math.abs(b.y - a.y) >= Math.abs(b.x - a.x) ? (b.y > a.y ? "south" : "north") : b.x > a.x ? "east" : "west";
  const held = wish && (target.side ?? ACROSS[wish]) === ACROSS[wish] ? elbow(source, target, wish, false) : undefined;
  return held ?? elbow(source, target, facing, true) ?? straightWay(source, target);
}

/**
 * This function gives the elbow of each edge, without the marks `through` and `near`. The strategy `elbow` gives the same routes with their marks.
 * It reads the graph as it is, as `straightRoutes`. The strategy also reads inner edges, and an `along` or a `range` of a plug.
 */
export function elbowRoutes(graph: Graph): Result {
  return edgeWays(graph, elbowWay);
}
