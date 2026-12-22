import { LANE_CLEAR, LANE_LEAST } from "./lane-room.ts";
import type { LaneRoom, Result } from "./model.ts";
import { runKey, segmentsOf, type Segment, type SegmentGraph } from "./segments.ts";

/** Two open segments are in one chain when at least this many edges go straight from one to the other. One edge alone has no other lane to keep its distance from. */
const CHAIN_EDGES = 2;

/** This function gives the distance between two lanes on one side of a segment, as `laneOffset` draws it. */
function gapOf(s: Segment, side: keyof LaneRoom, spacing: number): number {
  if (s.room === undefined) return spacing;
  return Math.min(spacing, Math.max((s.room[side] - LANE_CLEAR) / ((s.count - 1) / 2), LANE_LEAST));
}

/**
 * This function gives each chain of open segments one lane width, the smallest one of the chain.
 * A segment with a narrow room compresses its lanes, and the next segment does not. The lanes then change their distance at the join, and there they can cross.
 * The function lowers the field `room` of the wider segments, so each lane keeps its distance through the join. No room gets larger, so no lane goes nearer to a box.
 *
 * Two segments are in one chain when two or more edges go straight from one to the other. The left side of one can be the right side of the other.
 * The other segments and the paths stay the same. The result is a source for `laneRoutes`, for `pullApart` and for `highwayCurves`, with the same `open`, `laneWidth` and `maxWidth`.
 *
 * The rule is a choice of the host. The painted lanes cross less, and the bundles are narrower along their full chain.
 */
export function chainLanes(source: Result | SegmentGraph, open: ReadonlySet<string>, laneWidth: number, maxWidth: number = Infinity): SegmentGraph {
  const graph = "paths" in source ? source : segmentsOf(source);
  const ways = graph.segments.filter((s) => s.count > 1 && open.has(runKey(s.edges)));
  if (ways.length < 2) return graph;
  const index = new Map(ways.map((s, i) => [s.id, i]));
  // The number of edges that go straight from one segment to another one, by the two segments and by the sides that meet.
  const joins = new Map<string, { readonly a: number; readonly b: number; readonly same: boolean; edges: number }>();
  for (const path of graph.paths) {
    for (let i = 1; i < path.segments.length; i++) {
      const [from, to] = [path.segments[i - 1]!, path.segments[i]!];
      const [x, y] = [index.get(from.segment), index.get(to.segment)];
      if (x === undefined || y === undefined || x === y) continue;
      const same = from.reverse === to.reverse;
      const [a, b] = x < y ? [x, y] : [y, x];
      const key = `${a},${b},${same}`;
      const join = joins.get(key);
      if (join) join.edges++;
      else joins.set(key, { a, b, same, edges: 1 });
    }
  }
  // Each side of each segment is one item: `2 i` is the left side of the segment `i`, and `2 i + 1` is its right side.
  const parent = Array.from({ length: 2 * ways.length }, (_, i) => i);
  const rootOf = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root]!;
    while (parent[i] !== root) [parent[i], i] = [root, parent[i]!];
    return root;
  };
  for (const { a, b, same, edges } of joins.values()) {
    if (edges < CHAIN_EDGES) continue;
    for (const side of [0, 1]) parent[rootOf(2 * a + side)] = rootOf(2 * b + (same ? side : 1 - side));
  }
  const least = new Map<number, number>();
  const gaps = ways.map((s) => {
    const spacing = Math.min(laneWidth, maxWidth / (s.count - 1));
    return [gapOf(s, "left", spacing), gapOf(s, "right", spacing)] as const;
  });
  gaps.forEach((pair, i) => pair.forEach((gap, side) => least.set(rootOf(2 * i + side), Math.min(least.get(rootOf(2 * i + side)) ?? Infinity, gap))));
  const narrow = (i: number, side: 0 | 1): number => {
    const s = ways[i]!;
    const room = s.room?.[side === 0 ? "left" : "right"] ?? Infinity;
    // A segment with many lanes can hold them nearer than `LANE_LEAST`. The lanes of the other segments do not follow it below that distance.
    const gap = Math.max(LANE_LEAST, least.get(rootOf(2 * i + side))!);
    return gap < gaps[i]![side] ? Math.min(room, gap * ((s.count - 1) / 2) + LANE_CLEAR) : room;
  };
  return {
    ...graph,
    segments: graph.segments.map((s) => {
      const i = index.get(s.id);
      if (i === undefined) return s;
      const room = { left: narrow(i, 0), right: narrow(i, 1) };
      return room.left === (s.room?.left ?? Infinity) && room.right === (s.room?.right ?? Infinity) ? s : { ...s, room };
    }),
  };
}
