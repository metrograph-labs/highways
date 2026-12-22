import { incircleSign, orient2dSign } from "@mark1russell7/predicates";
import type { Point } from "../geom.ts";

/** A pair of points that are neighbours, with the lower index first. */
export type NeighbourPair = readonly [number, number];

/** This function gives the squared distance of two points. */
export const squared = (a: Point, b: Point): number => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);

/** This function puts the lower index of a pair first. */
const pairOf = (a: number, b: number): NeighbourPair => (a < b ? [a, b] : [b, a]);

/** This function sorts the pairs by their first index, then by their second index. */
const byIndex = (p: NeighbourPair, q: NeighbourPair): number => p[0] - q[0] || p[1] - q[1];

/** Sets of numbers that join. Each set has one root, the lowest number that `join` got first. */
export class Joins {
  readonly #parent: Int32Array;

  constructor(n: number) {
    this.#parent = Int32Array.from({ length: n }, (_, i) => i);
  }

  /** This method gives the root of the set of `i`. */
  root(i: number): number {
    const p = this.#parent;
    while (p[i] !== i) i = p[i] = p[p[i]!]!;
    return i;
  }

  /** This method joins the sets of `a` and `b`. It gives `false` when they were one set. */
  join(a: number, b: number): boolean {
    const ra = this.root(a);
    const rb = this.root(b);
    if (ra === rb) return false;
    this.#parent[Math.max(ra, rb)] = Math.min(ra, rb);
    return true;
  }
}

/**
 * This function gives the links of the Delaunay graph of the points, sorted. No point is inside the circle around a triangle of the graph.
 * It adds the points in the order of x and flips each link that is not Delaunay (Lawson, 1977). The signs of the predicates are exact, so rounding makes no wrong graph.
 * Points on one line give a path. Two points at one place are neighbours, and only the first one has links to other points. The graph is connected.
 */
export function delaunayPairs(points: readonly Point[]): NeighbourPair[] {
  const pairs: NeighbourPair[] = [];
  const order: number[] = [];
  for (const i of points.map((_, k) => k).sort((a, b) => points[a]!.x - points[b]!.x || points[a]!.y - points[b]!.y || a - b)) {
    const last = order[order.length - 1];
    if (last !== undefined && points[last]!.x === points[i]!.x && points[last]!.y === points[i]!.y) pairs.push(pairOf(last, i));
    else order.push(i);
  }
  const n = order.length;
  const at = order.map((i) => points[i]!);
  const turn = (a: number, b: number, c: number): number => orient2dSign(at[a]!.x, at[a]!.y, at[b]!.x, at[b]!.y, at[c]!.x, at[c]!.y);
  const path = (k: number): void => {
    for (let i = 1; i < k; i++) pairs.push(pairOf(order[i - 1]!, order[i]!));
  };
  // The points before `first` are on one line.
  let first = 2;
  while (first < n && turn(0, 1, first) === 0) first++;
  if (first >= n) {
    path(n);
    return pairs.sort(byIndex);
  }

  // The third corner of the triangle on the left of each directed link, by the key `a n + b`.
  const third = new Map<number, number>();
  const add = (a: number, b: number, c: number): void => {
    third.set(a * n + b, c);
    third.set(b * n + c, a);
    third.set(c * n + a, b);
  };
  /** This function flips the links around the new point `p` until each one is Delaunay. The stack holds the links opposite to `p`. */
  const settle = (p: number, stack: [number, number][]): void => {
    for (let link = stack.pop(); link; link = stack.pop()) {
      const [u, v] = link;
      const w = third.get(v * n + u);
      if (w === undefined) continue;
      if (incircleSign(at[u]!.x, at[u]!.y, at[v]!.x, at[v]!.y, at[p]!.x, at[p]!.y, at[w]!.x, at[w]!.y) <= 0) continue;
      third.delete(u * n + v);
      third.delete(v * n + u);
      add(u, w, p);
      add(w, v, p);
      stack.push([u, w], [w, v]);
    }
  };

  // The hull, as a ring that turns left.
  const next = new Int32Array(n);
  const prev = new Int32Array(n);
  const join = (a: number, b: number): void => {
    next[a] = b;
    prev[b] = a;
  };
  const left = turn(0, 1, first) > 0;
  const stack: [number, number][] = [];
  for (let i = 1; i < first; i++) {
    const [a, b] = left ? [i - 1, i] : [i, i - 1];
    add(a, b, first);
    join(a, b);
    stack.push([a, b]);
  }
  join(left ? first - 1 : 0, first);
  join(first, left ? 0 : first - 1);
  settle(first, stack);
  for (let p = first + 1; p < n; p++) {
    // The last point is the rightmost point, so it is on the hull and `p` sees it.
    let a = p - 1;
    let b = p - 1;
    for (; turn(a, next[a]!, p) < 0; a = next[a]!) {
      add(next[a]!, a, p);
      stack.push([next[a]!, a]);
    }
    for (; turn(prev[b]!, b, p) < 0; b = prev[b]!) {
      add(b, prev[b]!, p);
      stack.push([b, prev[b]!]);
    }
    join(b, p);
    join(p, a);
    settle(p, stack);
  }
  for (const key of third.keys()) {
    const b = key % n;
    const a = (key - b) / n;
    if (a < b || !third.has(b * n + a)) pairs.push(pairOf(order[a]!, order[b]!));
  }
  return pairs.sort(byIndex);
}

/** This function gives the pairs of each point and its `count` nearest points, sorted. Of two points at one distance, the lower index is nearer. */
export function nearestPairs(points: readonly Point[], count: number): NeighbourPair[] {
  const n = points.length;
  const k = Math.min(Math.max(1, Math.floor(count)), n - 1);
  const order = points.map((_, i) => i).sort((a, b) => points[a]!.x - points[b]!.x || a - b);
  const keys = new Set<number>();
  for (let r = 0; r < n; r++) {
    const i = order[r]!;
    const p = points[i]!;
    const best: { d: number; j: number }[] = [];
    // The scan goes out from the point on both sides in the order of x. It stops when the distance on x alone is larger than each of the `k` distances.
    const test = (at: number): boolean => {
      const j = order[at];
      if (j === undefined) return false;
      const dx = points[j]!.x - p.x;
      const full = best.length === k;
      if (full && dx * dx > best[k - 1]!.d) return false;
      const d = squared(points[j]!, p);
      if (full && !(d < best[k - 1]!.d || (d === best[k - 1]!.d && j < best[k - 1]!.j))) return true;
      if (full) best.pop();
      let s = best.length;
      while (s > 0 && (d < best[s - 1]!.d || (d === best[s - 1]!.d && j < best[s - 1]!.j))) s--;
      best.splice(s, 0, { d, j });
      return true;
    };
    for (let lo = r - 1, hi = r + 1, low = true, high = true; low || high; ) {
      if (low) low = test(lo--);
      if (high) high = test(hi++);
    }
    for (const { j } of best) keys.add(Math.min(i, j) * n + Math.max(i, j));
  }
  return [...keys].map((key): NeighbourPair => [Math.floor(key / n), key % n]).sort(byIndex);
}

/**
 * This function gives the graph of neighbours of the points, sorted. The graph is always connected.
 * With 0, it is the Delaunay graph. With a larger `count`, it links each point and its `count` nearest points. The nearest points can make a graph of many parts. Then the function adds the shortest Delaunay links that join the parts.
 */
export function neighbourPairs(points: readonly Point[], count: number): NeighbourPair[] {
  if (points.length < 2) return [];
  if (!(count >= 1)) return delaunayPairs(points);
  const pairs = nearestPairs(points, count);
  const joins = new Joins(points.length);
  let parts = points.length;
  for (const [a, b] of pairs) if (joins.join(a, b)) parts--;
  if (parts === 1) return pairs;
  const length = ([a, b]: NeighbourPair): number => squared(points[a]!, points[b]!);
  for (const pair of delaunayPairs(points).sort((p, q) => length(p) - length(q) || byIndex(p, q))) if (joins.join(pair[0], pair[1])) pairs.push(pair);
  return pairs.sort(byIndex);
}
