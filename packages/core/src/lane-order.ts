// The lane order of a run (LANE-ORDER): the relation of two lanes, and a total order from it. `orderLanes` of `segments.ts` uses this module.
// The package index does not export this module.
import { byText } from "./compare.ts";
import { dist, type Point } from "./geom.ts";
import type { RouteTails } from "./lane-tails.ts";
import type { Route } from "./model.ts";
import { WORK } from "./work.ts";

/** Two points nearer than this distance are the same point. The value is the same as in `segments.ts`. */
const SAME = 1e-6;

/** The place of a route on a run. The points go in the direction of the run. `s` and `e` are the indexes of the ends of the run. */
export interface Placed {
  readonly edge: string;
  readonly p: readonly Point[];
  readonly s: number;
  readonly e: number;
}

/** A placed route with the way that it goes through the run. */
export interface PlacedRoute extends Placed {
  /** This value is true when the route goes from the last point of the run to its first point. Then `p` holds the points of the route in reverse. */
  readonly reversed: boolean;
  /** The route itself, in its own way. */
  readonly route: Route;
}

/**
 * The place of a run in a route, as one whole number (see `runPlace`). A dense board has more than 1,000,000 of these places, so a place is not an object.
 */
export type RunPlace = number;

/** This function gives the place of a run from the index of its first point and the way of the route through it. With `reversed`, `at` is an index in the reverse of the route. */
export const runPlace = (at: number, reversed: boolean): RunPlace => 2 * at + (reversed ? 1 : 0);

/**
 * This function gives true when two points are the same point. The result is the result of `dist(a, b) <= SAME`.
 * The distance is at least the difference on each axis. Thus most pairs need no root.
 */
const near = (a: Point, b: Point): boolean => a === b || (!(Math.abs(a.x - b.x) > SAME) && !(Math.abs(a.y - b.y) > SAME) && dist(a, b) <= SAME);

/** This function gives the index where `p` holds the points of `part` in a row, from `from` on, or -1. */
export function findRun(p: readonly Point[], part: readonly Point[], from: number): number {
  let steps = 0;
  for (let i = from; i + part.length <= p.length; i++) {
    let ok = true;
    let j = 0;
    for (; ok && j < part.length; j++) ok = near(p[i + j]!, part[j]!);
    steps += j;
    if (ok) {
      WORK.lane += steps;
      return i;
    }
  }
  WORK.lane += steps;
  return -1;
}

/** This function gives a new list with the points of a route in reverse. */
const reversePoints = (route: Route): readonly Point[] => [...route.points].reverse();

/**
 * This function places the routes on the run `run`. A route holds the points of the run in a row, in either direction.
 * The list `lost` holds the edges of the routes that do not hold the run, in the order of `routes`.
 * `reverse` gives the points of a route in reverse. A caller with many runs on the same routes gives one that keeps each list, because a new list for each run is much garbage.
 */
export function placeRoutes(run: readonly Point[], routes: readonly Route[], reverse: (route: Route) => readonly Point[] = reversePoints): { readonly placed: PlacedRoute[]; readonly lost: string[] } {
  const placed: PlacedRoute[] = [];
  const lost: string[] = [];
  for (const r of routes) {
    let at = findRun(r.points, run, 0);
    if (at >= 0) placed.push({ edge: r.edge, p: r.points, s: at, e: at + run.length - 1, reversed: false, route: r });
    else {
      const p = reverse(r);
      at = findRun(p, run, 0);
      if (at >= 0) placed.push({ edge: r.edge, p, s: at, e: at + run.length - 1, reversed: true, route: r });
      else lost.push(r.edge);
    }
  }
  return { placed, lost };
}

/**
 * This function places the routes that hold the run `run`, as `placeRoutes` does. A route that does not hold the run is not in the list, and its steps do not count.
 * With fewer than two such routes, the run has no order. Then the result is `undefined`, and no step counts.
 */
export function placeHolders(run: readonly Point[], routes: readonly Route[], tails: RouteTails): PlacedRoute[] | undefined {
  const start = WORK.lane;
  const out: PlacedRoute[] = [];
  for (const r of routes) {
    const before = WORK.lane;
    const { placed } = placeRoutes(run, [r], (x) => tails.reverse(x));
    if (placed.length === 0) WORK.lane = before;
    else out.push(placed[0]!);
  }
  if (out.length > 1) return out;
  WORK.lane = start;
  return undefined;
}

/**
 * This function places the routes on the run `run`, as `placeRoutes` does, from the known places of the run.
 * A place counts only when the route holds the run there and the route comes back to no point. Then no other place is possible, so the result is the result of `placeRoutes`.
 */
export function placeKnown(run: readonly Point[], routes: readonly Route[], places: readonly RunPlace[], tails: RouteTails): { readonly placed: PlacedRoute[]; readonly lost: string[] } {
  const placed: PlacedRoute[] = [];
  const lost: string[] = [];
  routes.forEach((r, k) => {
    const at = places[k]! >> 1;
    const reversed = places[k]! % 2 !== 0;
    const last = r.points.length - 1;
    if (tails.simple(r) && run.length > 1 && run.every((q, j) => holds(r.points[reversed ? last - at - j : at + j], q))) {
      WORK.lane += run.length;
      placed.push({ edge: r.edge, p: reversed ? tails.reverse(r) : r.points, s: at, e: at + run.length - 1, reversed, route: r });
      return;
    }
    const slow = placeRoutes(run, [r]);
    placed.push(...slow.placed);
    lost.push(...slow.lost);
  });
  return { placed, lost };
}

/** This function gives true when `p` is the point `q` of a run. */
const holds = (p: Point | undefined, q: Point): boolean => p === q || (p !== undefined && dist(p, q) <= SAME);

/** The angle, from -π to π, of the turn at `base` from the direction `from` → `base` to the point `to`. */
function turn(from: Point, base: Point, to: Point): number {
  const dx = base.x - from.x;
  const dy = base.y - from.y;
  const vx = to.x - base.x;
  const vy = to.y - base.y;
  return Math.atan2(dx * vy - dy * vx, dx * vx + dy * vy);
}

// The routes of one run often hold the same point objects past the run. A point is at the distance 0 from itself,
// so the check `a !== b` skips the distance and keeps each result (ROUTE-SCALE).

/**
 * This function gives the count of the points past the run up to the point where the routes `P` and `Q` part after it. The value 0 tells that they do not part.
 * The caller knows that the first `same` points past the run are equal, so the walk starts after them. The count of the steps stays the count of the full walk.
 * The lane order compares millions of pairs on a dense board, so these functions give numbers and make no object (ALLOC-CHURN).
 */
function partAfter(P: Placed, Q: Placed, same: number): number {
  for (let j = same + 1; ; j++) {
    const a = P.p[P.e + j];
    const b = Q.p[Q.e + j];
    if (a === undefined || b === undefined) {
      WORK.lane += j;
      return 0;
    }
    if (a !== b && dist(a, b) > SAME) {
      WORK.lane += j;
      return j;
    }
  }
}

/** This function gives the count of the points before the run up to the point where the routes `P` and `Q` part. The value 0 and `same` are as in `partAfter`. */
function partBefore(P: Placed, Q: Placed, same: number): number {
  for (let j = same + 1; ; j++) {
    const a = P.p[P.s - j];
    const b = Q.p[Q.s - j];
    if (a === undefined || b === undefined) {
      WORK.lane += j;
      return 0;
    }
    if (a !== b && dist(a, b) > SAME) {
      WORK.lane += j;
      return j;
    }
  }
}

/**
 * This function gives the side of `P` where the routes part after the run, from the count `j` of `partAfter`.
 * It is below 0 when `P` goes to the left of `Q`, and above 0 when it goes to the right. The value 0 tells that the routes have no side there.
 */
function sideAfter(P: Placed, Q: Placed, j: number): number {
  if (j === 0) return 0;
  const from = P.p[P.e + j - 2]!;
  const at = P.p[P.e + j - 1]!;
  const side = turn(from, at, P.p[P.e + j]!) - turn(from, at, Q.p[Q.e + j]!);
  return side === 0 ? 0 : side;
}

/** This function gives the side of `P` where the routes part before the run, from the count `j` of `partBefore`. The values are as in `sideAfter`. */
function sideBefore(P: Placed, Q: Placed, j: number): number {
  if (j === 0) return 0;
  const from = P.p[P.s - j + 2]!;
  const at = P.p[P.s - j + 1]!;
  // Seen backward, the left side is the right side. Thus the order turns around.
  const side = turn(from, at, Q.p[Q.s - j]!) - turn(from, at, P.p[P.s - j]!);
  return side === 0 ? 0 : side;
}

/** This function compares two placed routes by their edge ids. */
export const byEdge = (P: Placed, Q: Placed): number => byText(P.edge, Q.edge);

/** This function puts the point `a` before the point `b`: the smaller x first, then the smaller y. */
const firstPoint = (a: Point, b: Point): boolean => a.x < b.x - SAME || (Math.abs(a.x - b.x) <= SAME && a.y < b.y);

/**
 * This function is the relation of the order `run`. The side after the run tells the order first, then the side before the run, then the edges.
 * A value below 0 puts `P` before `Q`. The relation is not transitive: three lanes can make a cycle.
 */
export const byRun = (P: Placed, Q: Placed): number => sideAfter(P, Q, partAfter(P, Q, 0)) || sideBefore(P, Q, partBefore(P, Q, 0)) || byEdge(P, Q);

/**
 * This function is the relation of the order `bundle`. When the two ends disagree, the end with the smaller x, then the smaller y, tells the side.
 * A value below 0 puts `P` before `Q`. The relation is not transitive: three lanes can make a cycle.
 */
export const byBundle = (P: Placed, Q: Placed): number => bundleSide(P, Q, partAfter(P, Q, 0), partBefore(P, Q, 0));

/** This function gives the value of `byBundle` from the counts of `partAfter` and `partBefore`. */
function bundleSide(P: Placed, Q: Placed, after: number, before: number): number {
  const last = sideAfter(P, Q, after);
  const first = sideBefore(P, Q, before);
  // The last common point at each end of the common stretch tells which end decides.
  if (last !== 0 && first !== 0 && Math.sign(last) !== Math.sign(first)) return firstPoint(P.p[P.e + after - 1]!, P.p[P.s - before + 1]!) ? last : first;
  return last || first || byEdge(P, Q);
}

/**
 * This function gives the count of the common points of two lanes past one end, from the place of each lane in the table.
 * Each lane first gets its count with one lane in the middle. Two lanes that leave that lane at different points leave each other at the nearer one.
 */
function commonOf(places: Int32Array, tails: RouteTails): (i: number, j: number) => number {
  const middle = places[places.length >> 1]!;
  const own = places.map((p) => tails.common(middle, p));
  return (i, j) => {
    const a = own[i]!;
    const b = own[j]!;
    return a === b ? a + tails.common(places[i]! + a, places[j]! + a) : Math.min(a, b);
  };
}

/**
 * This function gives the relation of an order as a function of two indexes of `lanes`. The values are the values of `byRun` or `byBundle`.
 * With `tails`, a call reads the number of common points of the two lanes, and it does not walk them. The table holds the route of each lane.
 * The counter `lane` of `WORK` still gets the steps of the full walk, so its count does not depend on the table. It has no weight in the units of work.
 */
export function laneRelation(lanes: readonly PlacedRoute[], order: "run" | "bundle", tails?: RouteTails): (i: number, j: number) => number {
  if (!tails?.pays(lanes.length)) {
    const compare = order === "run" ? byRun : byBundle;
    return (i, j) => compare(lanes[i]!, lanes[j]!);
  }
  // The places of the first point past each end of the run. The points before the run are the points after it in the other way of the route.
  const after = new Int32Array(lanes.length);
  const before = new Int32Array(lanes.length);
  lanes.forEach((l, i) => {
    after[i] = tails.place(l.route, l.e + 1, l.reversed);
    before[i] = tails.place(l.route, l.p.length - l.s, !l.reversed);
  });
  const commonAfter = commonOf(after, tails);
  const commonBefore = commonOf(before, tails);
  const partA = (i: number, j: number): number => partAfter(lanes[i]!, lanes[j]!, commonAfter(i, j));
  const partB = (i: number, j: number): number => partBefore(lanes[i]!, lanes[j]!, commonBefore(i, j));
  if (order === "run") return (i, j) => sideAfter(lanes[i]!, lanes[j]!, partA(i, j)) || sideBefore(lanes[i]!, lanes[j]!, partB(i, j)) || byEdge(lanes[i]!, lanes[j]!);
  return (i, j) => bundleSide(lanes[i]!, lanes[j]!, partA(i, j), partB(i, j));
}

/** The common way of two placed routes through a run, and their sides at its two ends. */
export interface CommonWay {
  /** The indexes in the points of the first route of the first and the last point of the common way. */
  readonly start: number;
  readonly end: number;
  /** The side of the first route where the routes part before the way and after it. The value -1 is left, and 1 is right. The value 0 tells that they do not part there. */
  readonly before: number;
  readonly after: number;
}

/** This function gives the common way of the routes `P` and `Q` through their run. */
export function commonWay(P: Placed, Q: Placed): CommonWay {
  const same = (i: number, j: number): boolean => {
    const a = P.p[i];
    const b = Q.p[j];
    return a !== undefined && b !== undefined && (a === b || dist(a, b) <= SAME);
  };
  let start = P.s;
  while (same(start - 1, Q.s - P.s + start - 1)) start--;
  let end = P.e;
  while (same(end + 1, Q.e - P.e + end + 1)) end++;
  return { start, end, before: Math.sign(sideBefore(P, Q, partBefore(P, Q, 0))), after: Math.sign(sideAfter(P, Q, partAfter(P, Q, 0))) };
}

/**
 * This function sorts a list with a stable merge sort of the package, not with `Array.prototype.sort`.
 * The pairs that it gives to `compare` depend only on the list and on the results of `compare`.
 * Thus the result is the same on each JavaScript engine, also when `compare` is not a total order.
 * A value of `compare(a, b)` above 0 puts `b` before `a`. Any other value (below 0, 0 or NaN) keeps `a` first.
 */
export function mergeSort<T>(list: readonly T[], compare: (a: T, b: T) => number): T[] {
  const out = [...list];
  // One buffer holds the left half of each merge.
  const left = new Array<T>(out.length >> 1);
  const sort = (from: number, to: number): void => {
    if (to - from < 2) return;
    const mid = from + ((to - from) >> 1);
    sort(from, mid);
    sort(mid, to);
    const n = mid - from;
    for (let i = 0; i < n; i++) left[i] = out[from + i]!;
    let i = 0;
    let j = mid;
    let k = from;
    while (i < n && j < to) out[k++] = compare(left[i]!, out[j]!) > 0 ? out[j++]! : left[i++]!;
    // The rest of the right half is in its place already.
    while (i < n) out[k++] = left[i++]!;
  };
  sort(0, out.length);
  return out;
}

/**
 * This function gives true when the relation of `n` items has a cycle. For `i < j`, a value of `before(i, j)` above 0 puts `j` before `i`.
 * Any other value puts `i` before `j`. The relation has no cycle when the counts of the items that each item comes before are all different.
 */
export function hasCycle(n: number, before: (i: number, j: number) => number): boolean {
  const wins = new Int32Array(n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) wins[before(i, j) > 0 ? j : i]!++;
  const seen = new Uint8Array(n);
  for (const w of wins) seen[w] = 1;
  return seen.includes(0);
}

/**
 * The function that `observeLanes` installs. It gets the lanes of each run in their start order, the relation, and the lane order.
 * The measure scripts use it to compare the lane order with the sort of the engine.
 */
export type LaneObserver = <T>(start: readonly T[], compare: (a: T, b: T) => number, lanes: readonly T[]) => void;

let observer: LaneObserver | undefined;

/** This function installs an observer of the lane orders, or removes it with `undefined`. The measure scripts use it. The routes do not change. */
export function observeLanes(fn: LaneObserver | undefined): void {
  observer = fn;
}

/** This function gives the lane order of a run: the merge sort of `start` with the relation `compare`. It tells the observer of `observeLanes`. */
export function orderRun<T>(start: readonly T[], compare: (a: T, b: T) => number): T[] {
  const lanes = mergeSort(start, compare);
  observer?.(start, compare, lanes);
  return lanes;
}

/**
 * This function gives the lane order of the placed routes of a run. `order` selects the relation.
 * With `run`, the sort starts from the order of `placed`. With `bundle`, it starts from the order of the edges, so that each run sorts the same edges the same way.
 * With `tails`, the sort does not walk the common points of two lanes. An observer gets the lanes, so the sort then walks them.
 */
export function orderPlaced(placed: readonly PlacedRoute[], order: "run" | "bundle", tails?: RouteTails): PlacedRoute[] {
  const start = order === "run" ? placed : [...placed].sort(byEdge);
  if (observer !== undefined || !tails?.pays(start.length)) return orderRun(start, order === "run" ? byRun : byBundle);
  return mergeSort(start.map((_, i) => i), laneRelation(start, order, tails)).map((i) => start[i]!);
}

/**
 * This function is `orderLanes` of `segments.ts`, with the table of the routes. The table keeps each route in reverse.
 * On a run that pays for the table, the sort does not walk the common points of two lanes.
 */
export function orderRoutes(run: readonly Point[], routes: readonly Route[], order: "run" | "bundle", tails?: RouteTails): string[] {
  const { placed, lost } = placeRoutes(run, routes, tails && ((r) => tails.reverse(r)));
  return [...orderPlaced(placed, order, tails).map((x) => x.edge), ...lost.sort()];
}

/**
 * This function gives the lane order of the edges on the run `run`, as `orderLanes` of `segments.ts` does.
 * It gets the places of the run in the routes. A small run does not read the places.
 */
export function orderKnown(run: readonly Point[], routes: readonly Route[], places: readonly RunPlace[], order: "run" | "bundle", tails: RouteTails): string[] {
  const { placed, lost } = tails.pays(routes.length) ? placeKnown(run, routes, places, tails) : placeRoutes(run, routes);
  return [...orderPlaced(placed, order, tails).map((x) => x.edge), ...lost.sort()];
}
