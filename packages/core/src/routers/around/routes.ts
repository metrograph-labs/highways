import { center, inflate, type Box, type Point } from "../../geom.ts";
import type { Graph, Result, Side } from "../../model.ts";
import { SIDE_NORMAL } from "../../plugs.ts";
import { edgeWays, plugOn, type WayEnd } from "../edge-ways.ts";
import { elbowWay } from "../elbow/routes.ts";
import { PairHeap } from "../pair-heap.ts";

/** The costs of one way. */
export interface AroundCosts {
  /** The distance that a way keeps from each box. The default is 10. */
  readonly margin: number;
  /** The cost of one bend, as a length. The default is 40. */
  readonly bendCost: number;
}

/** The grid of one search. A point has the index `row * xs.length + column`. */
export interface AroundGrid {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
}

/** An extra cost of a search: places that a way can enter for a price. */
export interface AroundToll {
  /** The boxes that get their own lines in the grid, so a way can go along their sides. */
  readonly lines: readonly Box[];
  /** This function reads the grid. It gives the price of one unit of length on a step. A step goes from the point `k` to the next column (axis 0) or to the next row (axis 1). */
  readonly on: (grid: AroundGrid) => (k: number, axis: 0 | 1) => number;
}

/** A value smaller than each distance of a layout. */
const EPS = 1e-6;
/** The order of the sides of a free end. */
const SIDES: readonly Side[] = ["south", "east", "north", "west"];
/** The steps of the search: the change of the column, the change of the row, and the axis. */
const STEPS: readonly (readonly [number, number, 0 | 1])[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 1],
  [0, -1, 1],
];

/** This function gives the axis of the segment that leaves a side: 0 for x and 1 for y. */
const axisOf = (side: Side): number => Math.abs(SIDE_NORMAL[side].y);

/** This function gives the index of the first value of the sorted axis that is not below `v`. */
function find(sorted: readonly number[], v: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < v - EPS) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** This function sorts the values, and it gives them without duplicates. */
function axis(values: number[]): number[] {
  return values.sort((a, b) => a - b).filter((v, i, sorted) => i === 0 || v - sorted[i - 1]! > EPS);
}

/** The parts of a grid that a box covers: the point itself, the step to the next column, and the step to the next row. */
export const POINT = 1;
export const STEP_X = 2;
export const STEP_Y = 4;

/** This function calls `at` for each point of the grid on the box, with the parts that are in the box. Each side of the box is a line of the grid. */
export function cover({ xs, ys }: AroundGrid, b: Box, at: (k: number, parts: number) => void): void {
  const [x0, x1, y0, y1] = [find(xs, b.x), find(xs, b.x + b.w), find(ys, b.y), find(ys, b.y + b.h)];
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++) {
      const [inX, inY] = [i > x0 && i < x1, j > y0 && j < y1];
      at(j * xs.length + i, (inX && inY ? POINT : 0) | (i < x1 && inY ? STEP_X : 0) | (j < y1 && inX ? STEP_Y : 0));
    }
}

/** This function drops the points in the middle of a straight run. Two values at a distance of at most `EPS` are one value. */
function corners(points: readonly Point[]): Point[] {
  return points.filter((p, i) => {
    const [a, b] = [points[i - 1], points[i + 1]];
    return !a || !b || !(["x", "y"] as const).some((k) => Math.abs(a[k] - p[k]) <= EPS && Math.abs(p[k] - b[k]) <= EPS);
  });
}

/** One place where a way can leave a box: the side, the plug on it, and the stub at the margin outside the plug. */
interface Stub {
  readonly side: Side;
  readonly plug: Point;
  readonly at: Point;
}

/** A stub with its point of the grid. */
type Place = Stub & { readonly k: number };

/** This function gives the stubs of an end: one for each side, or one for the side of its plug. */
function stubsOf(end: WayEnd, margin: number): Stub[] {
  return (end.side ? [end.side] : SIDES).map((side) => {
    const plug = plugOn(end, side);
    return { side, plug, at: { x: plug.x + SIDE_NORMAL[side].x * margin, y: plug.y + SIDE_NORMAL[side].y * margin } };
  });
}

/**
 * This function gives the cheapest way with horizontal and vertical segments around the boxes, or `undefined` when there is no way.
 *
 * - The grid has a line at each side of each box, and at each stub. A toll adds its own lines.
 * - The cost of a step is its length, plus `bendCost` when the axis changes. A toll makes a step more expensive.
 * - A box closes the steps in it. A toll closes nothing.
 */
export function aroundWay(source: WayEnd, target: WayEnd, obstacles: readonly Box[], { margin = 10, bendCost = 40 }: Partial<AroundCosts> = {}, toll?: AroundToll): Point[] | undefined {
  const [a, b] = [center(source.box), center(target.box)];
  const stubs = [stubsOf(source, margin), stubsOf(target, margin)] as const;
  const boxes = [...obstacles, source.box, target.box].map((b) => inflate(b, margin));
  const lines = [...boxes, ...(toll?.lines ?? []), ...stubs.flat().map((s): Box => ({ ...s.at, w: 0, h: 0 }))];
  const xs = axis(lines.flatMap((b) => [b.x, b.x + b.w]));
  const ys = axis(lines.flatMap((b) => [b.y, b.y + b.h]));
  const w = xs.length;
  const shut = new Uint8Array(w * ys.length);
  for (const b of boxes) cover({ xs, ys }, b, (k, parts) => (shut[k]! |= parts));
  const price = toll?.on({ xs, ys });
  const pointOf = (k: number): Point => ({ x: xs[k % w]!, y: ys[Math.floor(k / w)]! });
  const span = (p: Point, q: Point): number => Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
  // The stubs outside each box, with their points of the grid.
  const [starts, goals] = stubs.map((of) => of.map((s) => ({ ...s, k: find(ys, s.at.y) * w + find(xs, s.at.x) })).filter((s) => !(shut[s.k]! & POINT))) as [Place[], Place[]];

  // A state is a point and the axis of the last segment. The estimate of the rest is the distance to the nearest goal.
  const cost = new Float64Array(shut.length * 2).fill(Infinity);
  const back = new Int32Array(shut.length * 2).fill(-1);
  const heap = new PairHeap();
  const reach = (k: number, axis: number, c: number, before: number): void => {
    const state = k * 2 + axis;
    if (c >= cost[state]!) return;
    cost[state] = c;
    back[state] = before;
    heap.push(c + Math.min(...goals.map((g) => span(g.at, pointOf(k)))), state);
  };
  starts.forEach((s, i) => {
    const normal = SIDE_NORMAL[s.side];
    // A side that faces away from the target costs one bend more. The first state of a way holds the index of its stub, as a negative number.
    reach(s.k, axisOf(s.side), normal.x * (b.x - a.x) + normal.y * (b.y - a.y) < 0 ? bendCost : 0, ~i);
  });
  let end: Place | undefined;
  let best = -1;
  let bestCost = Infinity;
  while (heap.size > 0) {
    const [, state] = heap.pop();
    const c = cost[state]!;
    if (c >= bestCost) break;
    const k = state >> 1;
    const last = state & 1;
    const goal = goals.find((g) => g.k === k);
    if (goal) {
      const total = c + (axisOf(goal.side) === last ? 0 : bendCost);
      if (total < bestCost) [end, best, bestCost] = [goal, state, total];
    }
    for (const [di, dj, along] of STEPS) {
      const i = (k % w) + di;
      const next = k + di + dj * w;
      const step = Math.min(k, next);
      if (i < 0 || i >= w || next < 0 || next >= shut.length || shut[next]! & POINT || shut[step]! & (along ? STEP_Y : STEP_X)) continue;
      reach(next, along, c + span(pointOf(k), pointOf(next)) * (1 + (price?.(step, along) ?? 0)) + (along === last ? 0 : bendCost), state);
    }
  }
  if (!end) return undefined;

  const path = [end.plug];
  for (; best >= 0; best = back[best]!) path.push(pointOf(best >> 1));
  path.push(starts[~best]!.plug);
  return corners(path.reverse());
}

/**
 * This function gives a way for each edge that goes around all the other boxes of the graph, without the marks `through` and `near`.
 *
 * - Each edge has its own search, so two edges can share a line. An edge with no way gets its elbow (`elbowRoutes`).
 * - A free end leaves its box at the middle of a side. A plug with a side leaves from that side.
 * - The function reads the graph as it is, as `straightRoutes`. The strategy `around` also reads frames and orbits, and it limits the boxes of each search.
 */
export function aroundRoutes(graph: Graph, costs?: Partial<AroundCosts>): Result {
  return edgeWays(graph, (source, target, s, t) => {
    const others = graph.nodes.flatMap((n) => (n === s || n === t ? [] : [n.box]));
    return aroundWay(source, target, others, costs) ?? elbowWay(source, target);
  });
}
