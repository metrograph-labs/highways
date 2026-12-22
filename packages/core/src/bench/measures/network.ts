import { dist, polylineLength, type Point } from "../../geom.ts";
import type { Route } from "../../model.ts";
import type { SegmentGraph } from "../../segments.ts";
import { drawnSegments, segmentKey, type DrawnSegment } from "./routes.ts";
import { quantile } from "./stats.ts";

/** The most distinct ends of the routes for which `inkFloor` gives a value. The time grows with the third power of the count. */
export const INK_FLOOR_MAX_ENDS = 512;

/**
 * This function gives a floor of the ink of each drawing that joins the same pairs of ends (W1, from WILD-054, after Agrawal, Klein and Ravi 1995).
 *
 * A disc grows around each end at one rate. The discs of a component grow while a pair of an end inside and an end outside is not joined.
 * Two components become one when their discs touch. The rings of the growth do not overlap, and each drawing crosses each ring.
 * So the sum of the growth of the components is at most the ink of the shortest drawing. The floor does not know the boxes, which only make the drawing longer.
 *
 * The function gives `undefined` for more than `maxEnds` distinct ends.
 */
export function inkFloor(routes: readonly Route[], maxEnds: number = INK_FLOOR_MAX_ENDS): number | undefined {
  const at = new Map<string, number>();
  const ends: Point[] = [];
  const idOf = (p: Point): number => {
    const key = `${p.x},${p.y}`;
    const known = at.get(key);
    if (known !== undefined) return known;
    at.set(key, ends.length);
    return ends.push(p) - 1;
  };
  const pairs: [number, number][] = [];
  for (const r of routes) {
    if (r.points.length < 2) continue;
    const pair: [number, number] = [idOf(r.points[0]!), idOf(r.points[r.points.length - 1]!)];
    if (pair[0] !== pair[1]) pairs.push(pair);
  }
  const n = ends.length;
  if (n > maxEnds) return undefined;
  // `gap` is the free distance between the discs of two components. `rows` holds the components that are left.
  const gap = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) gap[i * n + j] = gap[j * n + i] = dist(ends[i]!, ends[j]!);
  const comp = ends.map((_, i) => i);
  let rows = ends.map((_, i) => i);
  let floor = 0;
  for (;;) {
    const active = new Uint8Array(n);
    let grows = 0;
    for (const [s, t] of pairs) {
      const [a, b] = [comp[s]!, comp[t]!];
      if (a === b) continue;
      for (const c of [a, b]) if (active[c] === 0) grows += active[c] = 1;
    }
    if (grows === 0) return floor;
    let step = Number.POSITIVE_INFINITY;
    let a = -1;
    let b = -1;
    for (let i = 0; i < rows.length; i++) {
      const u = rows[i]!;
      for (let j = i + 1; j < rows.length; j++) {
        const v = rows[j]!;
        const rate = active[u]! + active[v]!;
        if (rate === 0) continue;
        const time = gap[u * n + v]! / rate;
        if (time < step) [step, a, b] = [time, u, v];
      }
    }
    step = Math.max(0, step);
    floor += step * grows;
    for (const u of rows) for (const v of rows) if (u !== v) gap[u * n + v]! -= step * (active[u]! + active[v]!);
    for (const v of rows) gap[a * n + v] = gap[v * n + a] = Math.min(gap[a * n + v]!, gap[b * n + v]!);
    rows = rows.filter((v) => v !== b);
    for (let i = 0; i < n; i++) if (comp[i] === b) comp[i] = a;
  }
}

/**
 * This function gives the ink over its floor (W1): `ink(S) / floor`, with the floor of `inkFloor`. A value of 1 is a drawing that no bundle can make shorter.
 * The scale is a ratio of 1 or more, and lower is better. It gives `undefined` without a floor, and for a floor of 0.
 */
export function inkOverFloor(routes: readonly Route[], maxEnds: number = INK_FLOOR_MAX_ENDS): number | undefined {
  const floor = inkFloor(routes, maxEnds);
  if (floor === undefined || !(floor > 0)) return undefined;
  let ink = 0;
  for (const [a, b] of drawnSegments(routes)) ink += dist(a, b);
  return ink / floor;
}

/** The side of a cell of `hotSpots`, in units `u` of the board. */
export const HOT_SPOT_CELL = 4;

/** This function adds the length of a segment to each cell of the side `side` that it crosses. */
function addInk([a, b]: DrawnSegment, side: number, cells: Map<string, number>): void {
  const length = dist(a, b);
  if (length <= 0) return;
  // The parameters where the segment crosses a line of the grid.
  const cuts = [0, 1];
  for (const axis of ["x", "y"] as const) {
    const [p, q] = [a[axis] / side, b[axis] / side];
    if (p === q) continue;
    for (let k = Math.ceil(Math.min(p, q)); k <= Math.floor(Math.max(p, q)); k++) cuts.push((k - p) / (q - p));
  }
  cuts.sort((s, t) => s - t);
  for (let i = 1; i < cuts.length; i++) {
    const part = cuts[i]! - cuts[i - 1]!;
    if (part <= 1e-12) continue;
    const mid = (cuts[i]! + cuts[i - 1]!) / 2;
    const key = `${Math.floor((a.x + (b.x - a.x) * mid) / side)},${Math.floor((a.y + (b.y - a.y) * mid) / side)}`;
    cells.set(key, (cells.get(key) ?? 0) + part * length);
  }
}

/**
 * This function gives the ink hot spots (W5, from WILD-058): `h = q_0.95(ink in a cell) / q_0.95(ink of the straight lines in a cell)`.
 * The cells are squares of side `4u` from the origin, and each quantile reads the cells with ink. A shared segment counts one time, as in B1.
 * B7 counts the cells that the ink touches, and this measure reads the fullest cells. The scale is a ratio, and lower is better.
 * It gives `undefined` for routes without ink.
 */
export function hotSpots(routes: readonly Route[], unit: number, cell: number = HOT_SPOT_CELL): number | undefined {
  const side = cell * (unit > 0 ? unit : 1);
  const drawn = new Map<string, number>();
  const straight = new Map<string, number>();
  for (const s of drawnSegments(routes)) addInk(s, side, drawn);
  const lines = routes.filter((r) => r.points.length >= 2).map((r) => ({ edge: r.edge, points: [r.points[0]!, r.points[r.points.length - 1]!] }));
  for (const s of drawnSegments(lines)) addInk(s, side, straight);
  if (drawn.size === 0 || straight.size === 0) return undefined;
  return quantile([...drawn.values()], 0.95) / quantile([...straight.values()], 0.95);
}

/** The loops of the network of the shared segments (P2). */
export interface NetworkLoops {
  /** The count of the independent loops: `segments - junctions + parts`. */
  readonly loops: number;
  /** The share of the length of the network that is on a loop. A cut of one such piece keeps the network in one part. */
  readonly tolerance: number;
}

/**
 * This function gives the loops and the fault tolerance of the highway network (P2, from NAT-003 and NAT-020, after Tero 2010).
 * The network has a line for each piece of a shared segment, and a junction for each of its points. A piece that two segments draw counts one time.
 * A tree has 0 loops and a tolerance of 0. A ring has 1 loop and a tolerance of 1.
 * It gives `undefined` for a result without a shared segment.
 */
export function networkLoops(graph: SegmentGraph): NetworkLoops | undefined {
  const pieces = new Map<string, readonly [number, number, number]>();
  const at = new Map<string, number>();
  const junction = (p: Point): number => {
    const key = `${Math.round(p.x * 4)},${Math.round(p.y * 4)}`;
    if (!at.has(key)) at.set(key, at.size);
    return at.get(key)!;
  };
  for (const s of graph.segments) {
    if (s.count < 2) continue;
    for (let i = 1; i < s.points.length; i++) {
      const [a, b] = [s.points[i - 1]!, s.points[i]!];
      const key = segmentKey(a, b);
      if (key === undefined || pieces.has(key)) continue;
      const [u, v] = [junction(a), junction(b)];
      if (u !== v) pieces.set(key, [u, v, dist(a, b)]);
    }
  }
  if (pieces.size === 0) return undefined;
  const list = [...pieces.values()];
  const next: [number, number][][] = Array.from({ length: at.size }, () => []);
  list.forEach(([u, v], i) => {
    next[u]!.push([v, i]);
    next[v]!.push([u, i]);
  });
  // A walk in depth finds the bridges: `low` is the earliest junction that the pieces below a junction reach.
  const order = new Int32Array(at.size).fill(-1);
  const low = new Int32Array(at.size);
  const bridge = new Uint8Array(list.length);
  let count = 0;
  let parts = 0;
  for (let root = 0; root < at.size; root++) {
    if (order[root] !== -1) continue;
    parts++;
    order[root] = low[root] = count++;
    const stack = [{ v: root, by: -1, k: 0 }];
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const step = next[top.v]![top.k++];
      if (step === undefined) {
        stack.pop();
        const up = stack[stack.length - 1];
        if (up === undefined) continue;
        low[up.v] = Math.min(low[up.v]!, low[top.v]!);
        if (low[top.v]! > order[up.v]!) bridge[top.by] = 1;
        continue;
      }
      const [w, i] = step;
      if (i === top.by) continue;
      if (order[w] === -1) {
        order[w] = low[w] = count++;
        stack.push({ v: w, by: i, k: 0 });
      } else low[top.v] = Math.min(low[top.v]!, order[w]!);
    }
  }
  let length = 0;
  let onLoop = 0;
  list.forEach(([, , l], i) => {
    length += l;
    if (bridge[i] === 0) onLoop += l;
  });
  return { loops: list.length - at.size + parts, tolerance: length > 0 ? onLoop / length : 0 };
}

/**
 * This function gives the alignment of the legs (P3, from RULE-004 and RULE-052): the distinct coordinates of the axis-parallel legs, divided by the count of these legs.
 * The coordinate of a vertical leg is its `x`, and the coordinate of a horizontal leg is its `y`. Two coordinates nearer than `snap` are one.
 * A leg counts as in R14, within 1 degree of an axis, and a leg that several routes share counts one time.
 * The scale is 0 to 1, and lower is better: many legs then lie on a few lines. It gives `undefined` without an axis-parallel leg.
 */
export function legAlignment(routes: readonly Route[], snap = 0.5, maxAngle = 1): number | undefined {
  const limit = Math.tan((maxAngle * Math.PI) / 180);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [a, b] of drawnSegments(routes)) {
    const [dx, dy] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
    if (dx <= limit * dy) xs.push((a.x + b.x) / 2);
    else if (dy <= limit * dx) ys.push((a.y + b.y) / 2);
  }
  const legs = xs.length + ys.length;
  if (legs === 0) return undefined;
  const distinct = (v: number[]): number => {
    v.sort((p, q) => p - q);
    let n = 0;
    let last = Number.NEGATIVE_INFINITY;
    for (const x of v) if (x - last > snap) [n, last] = [n + 1, x];
    return n;
  };
  return (distinct(xs) + distinct(ys)) / legs;
}

/** The distance that a leg can go back before `monotoneShare` counts it, in units of the board. */
export const MONOTONE_SLACK = 0.5;

/**
 * This function gives the share of the monotone routes (W6, from WILD-059). Such a route does not go away from its target on an axis at any time.
 * Each leg outside the plug stubs has `dx · sign(Δx) ≥ -ε` and `dy · sign(Δy) ≥ -ε`, with `Δ` from the first point of the route to its last.
 * The stubs are the first and the last leg of a route with three legs or more. The scale is 0 to 1, and higher is better. No routes give 1.
 */
export function monotoneShare(routes: readonly Route[], slack: number = MONOTONE_SLACK): number {
  const drawn = routes.filter((r) => r.points.length >= 2 && polylineLength(r.points) > 0);
  if (drawn.length === 0) return 1;
  let good = 0;
  for (const { points: p } of drawn) {
    const sx = Math.sign(p[p.length - 1]!.x - p[0]!.x);
    const sy = Math.sign(p[p.length - 1]!.y - p[0]!.y);
    const stub = p.length >= 4 ? 1 : 0;
    let ok = true;
    for (let i = 1 + stub; i < p.length - stub && ok; i++) ok = (p[i]!.x - p[i - 1]!.x) * sx >= -slack && (p[i]!.y - p[i - 1]!.y) * sy >= -slack;
    if (ok) good++;
  }
  return good / drawn.length;
}
