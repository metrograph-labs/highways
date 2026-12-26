import { classifySegments, orient2dSign } from "@mark1russell7/predicates";
import {
  bendCount,
  dist,
  EPS_STEPS,
  frechet,
  inflectionCount,
  polylineLength,
  segmentsCross,
  type Box,
  type Point,
} from "../geom.ts";
import { uStatisticInterval } from "@mark1russell7/rigor-statistics";
import { rng } from "../fixtures.ts";
import { Grid, nodeGrid, pointCell } from "../grid.ts";
import { Clearances, type DrawnSegments, type Ends } from "./clearances.ts";
import { readCrossings, type CountCrossingsOptions } from "./crossings.ts";
import { nodeIndex, type Graph, type Node, type Result } from "../model.ts";
import { EXACT_CROSSINGS } from "./measures/sample.ts";
import { PAIR_BASE, PairIds } from "./pair-ids.ts";

/** The quality of a result. Lower is better for each value except `clearance`. */
export interface Quality {
  /** The length of all drawn lines. A segment that several routes share counts one time. */
  readonly ink: number;
  /** The number of points where two drawn segments cross. A route that joins another route and leaves it on the other side crosses it one time. */
  readonly crossings: number;
  /** This value is true when `crossings` is an estimate. It comes from a sample of the segments, or from the signs when the pairs of routes are too many (`RUN_PAIRS`). */
  readonly crossingsEstimated: boolean;
  /** The low end of the 95% interval of an estimate. A full count has no interval. */
  readonly crossingsLow?: number;
  /** The high end of the 95% interval of an estimate. */
  readonly crossingsHigh?: number;
  /** The mean number of bends of a route. */
  readonly bends: number;
  /** The mean number of inflections of a route. */
  readonly inflections: number;
  /** The mean distance from a route to the nearest node that is not one of its ends, up to `CLEARANCE_CAP`. */
  readonly clearance: number;
  /** The share of the routes that come closer than 4 units to a node that is not one of their ends. */
  readonly tight: number;
  /** The mean ratio of the length of a route to the distance between its ends. */
  readonly detour: number;
  /** The mean angle, in degrees, between the first or last segment of a route and the normal of the side of its node. */
  readonly plugAngle: number;
}

/** The clearance stops at this distance. */
export const CLEARANCE_CAP = 40;
const TIGHT = 4;

/** The painted segments of routes, one for each distinct pair of ends. */
interface Painted extends DrawnSegments {
  readonly segs: [Point, Point][];
}

/** This function gives the painted segments of routes. */
function paintedSegments(routes: readonly { readonly points: readonly Point[] }[]): Painted {
  const segs: [Point, Point][] = [];
  const owners: number[][] = [];
  const drawn = new Int32Array(routes.reduce((sum, r) => sum + Math.max(0, r.points.length - 1), 0)).fill(-1);
  let next = 0;
  const seen = new Map<number, number>();
  // The ends of a segment are on a grid of 1/8 of a unit.
  const ids = new PairIds();
  const key = (p: Point): number => ids.id(Math.round(p.x * 8), Math.round(p.y * 8));
  routes.forEach((route, n) => {
    const p = route.points;
    let kb = p.length > 0 ? key(p[0]!) : 0;
    for (let i = 1; i < p.length; i++) {
      const here = next++;
      const ka = kb;
      kb = key(p[i]!);
      if (ka === kb) continue;
      const k = ka < kb ? ka * PAIR_BASE + kb : kb * PAIR_BASE + ka;
      const at = seen.get(k);
      drawn[here] = at ?? segs.length;
      if (at === undefined) {
        seen.set(k, segs.length);
        segs.push([p[i - 1]!, p[i]!]);
        owners.push([n]);
      } else if (owners[at]![owners[at]!.length - 1] !== n) owners[at]!.push(n);
    }
  });
  return { segs, owners, drawn };
}

/** This function gives the crossings of the drawn segments of routes. It is the count of `measureQuality`, with no other measure. */
export function drawnCrossings(routes: readonly (readonly Point[])[]): number {
  const drawn = routes.map((points) => ({ points }));
  return readCrossings(paintedSegments(drawn).segs, { routes: drawn }).crossings;
}

/** This function measures the quality of a result. `options` selects the method of the count of the crossings above 20 000 segments. */
export function measureQuality(graph: Graph, result: Result, options: CountCrossingsOptions = {}): Quality {
  const byId = nodeIndex(graph);
  const nodes = nodeGrid(graph.nodes);

  const painted = paintedSegments(result.routes);
  const { segs } = painted;
  const clearances = new Clearances(nodes, CLEARANCE_CAP, painted);
  let bends = 0;
  let infl = 0;
  let clear = 0;
  let tight = 0;
  let detour = 0;
  let detourN = 0;
  let angle = 0;
  let angleN = 0;
  for (const r of result.routes) {
    const p = r.points;
    bends += bendCount(p);
    infl += inflectionCount(p);
    const ends = endNodes(graph, byId, r.edge);
    const c = clearances.next(p, ends);
    clear += c;
    if (c < TIGHT) tight++;
    if (p.length >= 2) {
      const d = dist(p[0]!, p[p.length - 1]!);
      if (d > 1) {
        detour += polylineLength(p) / d;
        detourN++;
      }
      for (const [at, next, node] of [
        [p[0]!, p[1]!, ends.source],
        [p[p.length - 1]!, p[p.length - 2]!, ends.target],
      ] as const) {
        if (!node) continue;
        const a = sideAngle(node.box, at, next);
        if (a !== undefined) {
          angle += a;
          angleN++;
        }
      }
    }
  }
  const n = Math.max(1, result.routes.length);
  let ink = 0;
  for (const [a, b] of segs) ink += dist(a, b);
  const count = readCrossings(segs, { routes: result.routes, ...options });
  return {
    ink,
    crossings: count.crossings,
    crossingsEstimated: count.method === "sample" || count.signs === true,
    ...(count.method === "sample" ? { crossingsLow: count.low, crossingsHigh: count.high } : {}),
    bends: bends / n,
    inflections: infl / n,
    clearance: clear / n,
    tight: tight / n,
    detour: detourN ? detour / detourN : 1,
    plugAngle: angleN ? angle / angleN : 0,
  };
}

function endNodes(graph: Graph, byId: Map<string, Node>, edgeId: string): Ends {
  const e = edgeIndex(graph).get(edgeId);
  return { source: e && byId.get(e.source.node), target: e && byId.get(e.target.node) };
}

const edgeIndexes = new WeakMap<Graph, Map<string, Graph["edges"][number]>>();
function edgeIndex(graph: Graph): Map<string, Graph["edges"][number]> {
  let m = edgeIndexes.get(graph);
  if (!m) {
    m = new Map();
    for (const e of graph.edges) m.set(e.id, e);
    edgeIndexes.set(graph, m);
  }
  return m;
}

/**
 * This function gives an angle in degrees: the angle between the segment from `at` to `next` and the outward normal.
 * The normal is the normal of the side of the box nearest to `at`. A route that starts inside the box (an interior route) gives no angle.
 */
export function sideAngle(box: Box, at: Point, next: Point): number | undefined {
  const d = [
    [Math.abs(at.y - box.y), 0, -1],
    [Math.abs(at.x - (box.x + box.w)), 1, 0],
    [Math.abs(at.y - (box.y + box.h)), 0, 1],
    [Math.abs(at.x - box.x), -1, 0],
  ].sort((a, b) => a[0]! - b[0]!)[0]!;
  if (d[0]! > 1) return undefined;
  const vx = next.x - at.x;
  const vy = next.y - at.y;
  const l = Math.hypot(vx, vy);
  if (l === 0) return undefined;
  const cos = Math.max(-1, Math.min(1, (vx * d[1]! + vy * d[2]!) / l));
  return (Math.acos(cos) * 180) / Math.PI;
}

export { CROSSING_BUDGET, countCrossings, readCrossings, type CountCrossingsOptions, type CrossingCount, type CrossingReader } from "./crossings.ts";

/** The most routes of one segment that the rule of a shared run reads. A bundle of more routes gives its first routes. */
const RUN_ROUTES = 32;

/**
 * The most pairs of routes that the rule of a shared run reads. No board of `exact-v1` or `screen-v1` has more.
 * A dense board of 4 000 routes has 1.9 million pairs. The rule then takes minutes and more than 1 GB, so the float signs give the count.
 */
export const RUN_PAIRS = 20_000;

/** The test of two segments that cross. A caller can give a test that also writes a record of each call. */
export type SegmentTest = (a: Point, b: Point, c: Point, d: Point) => boolean;

/**
 * This function visits each crossing of a set of drawn segments, with two segments of the crossing.
 *
 * Two segments with no end on each other cross by `cross`. An end that lies on the other segment, up to one step of the grid `EPS`, has no safe sign.
 * There the routes decide, by the rule of a shared run.
 * The function compares the side where a route joins the run with the side where it leaves.
 * Different sides are one crossing. The same side, or a route that ends on the run, is no crossing.
 * A crossing belongs to the drawn segment that joins the run or leaves it. So a bundle counts one time, and two bundles that leave on two segments count two times.
 *
 * Two routes that share each end of the run as a vertex have no such end. `routePairCrossings` counts their crossing, and this function does not.
 * An end of a route on its own line keeps the test `cross`, because one route has no side of itself.
 *
 * With more than `RUN_PAIRS` pairs of routes to read, `cross` decides each contact and the function gives `false`. In each other case it gives `true`.
 */
export function paintedCrossings(
  segs: readonly (readonly [Point, Point])[],
  routes: readonly { readonly points: readonly Point[] }[],
  visit: (a: Point, b: Point, c: Point, d: Point) => void,
  cross: SegmentTest = segmentsCross,
): boolean {
  if (segs.length < 2) return true;
  const grid = new Grid<number>(Math.max(20, segs.reduce((s, [a, b]) => s + dist(a, b), 0) / segs.length));
  segs.forEach(([a, b], i) => grid.addSegment(i, a, b));
  const steps = new Float64Array(segs.length * 4);
  segs.forEach(([a, b], i) => steps.set([Math.round(a.x * EPS_STEPS), Math.round(a.y * EPS_STEPS), Math.round(b.x * EPS_STEPS), Math.round(b.y * EPS_STEPS)], i * 4));
  const runs = new SharedRunRule(routes);
  segs.forEach(([a, b], i) => {
    grid.querySegment(a, b, 0, (j) => {
      if (j <= i) return;
      const [c, d] = segs[j]!;
      const contact = contactOf(steps, i * 4, j * 4);
      if (contact === "vertex" || (contact === "touch" && runs.add(a, b, c, d))) return;
      if (cross(a, b, c, d)) visit(a, b, c, d);
    });
  });
  return runs.visit(visit, cross);
}

/** This function gives the contact of two segments on the grid `EPS`. The contact is a shared end (`vertex`), an end of one on the other (`touch`), or none. */
export function segmentContact(a: Point, b: Point, c: Point, d: Point): "vertex" | "touch" | undefined {
  return contactOf(Float64Array.from([a, b, c, d].flatMap((p) => [Math.round(p.x * EPS_STEPS), Math.round(p.y * EPS_STEPS)])), 0, 4);
}

/**
 * The rule of a shared run for the contacts `touch` of the segments of one set of routes. `paintedCrossings` tells the rule.
 * A caller adds each contact, and then it visits the crossings of the contacts that the routes decide.
 */
export class SharedRunRule {
  readonly #routes: readonly { readonly points: readonly Point[] }[];
  #owners: Map<string, number[]> | undefined;
  /** The two routes of a pair, as one number: the lower route times the count of the routes, plus the other route. */
  readonly #pairs = new Set<number>();
  /** The contacts that the routes decide. The test `cross` reads them only when the pairs are too many. */
  readonly #touches: (readonly [Point, Point, Point, Point])[] = [];

  /** This constructor takes the routes that draw the segments. */
  constructor(routes: readonly { readonly points: readonly Point[] }[]) {
    this.#routes = routes;
  }

  /** This method takes a contact. It gives `false` when one route draws the two segments, because the test of the segments then decides. */
  add(a: Point, b: Point, c: Point, d: Point): boolean {
    const owners = (this.#owners ??= segmentOwners(this.#routes));
    const [p, q] = [owners.get(segmentKeyOf(a, b)) ?? [], owners.get(segmentKeyOf(c, d)) ?? []];
    if (p.length <= 1 && q.length <= 1 && p[0] === q[0]) return false;
    this.#touches.push([a, b, c, d]);
    if (this.#pairs.size > RUN_PAIRS) return true;
    for (const m of p.slice(0, RUN_ROUTES)) for (const n of q.slice(0, RUN_ROUTES)) if (m !== n) this.#pairs.add(Math.min(m, n) * this.#routes.length + Math.max(m, n));
    return true;
  }

  /** This method visits each crossing of the contacts. With more than `RUN_PAIRS` pairs of routes, `cross` decides each contact and the method gives `false`. */
  visit(visit: (a: Point, b: Point, c: Point, d: Point) => void, cross: SegmentTest = segmentsCross): boolean {
    if (this.#pairs.size > RUN_PAIRS) {
      for (const [a, b, c, d] of this.#touches) if (cross(a, b, c, d)) visit(a, b, c, d);
      return false;
    }
    const n = this.#routes.length;
    const runs = new Map<string, readonly RunEnd[]>();
    for (const pair of this.#pairs) for (const ends of crossedRuns(this.#routes[Math.floor(pair / n)]!, this.#routes[pair % n]!)) runs.set(ends.map((e) => e.id).join(" "), ends);
    for (const { w, out, along } of coverRuns([...runs.values()])) visit(w, out, w, along);
    return true;
  }
}

/**
 * One end of a crossed run that lies on a segment.
 * `w` is the point, and `out` is the next point of the route that has `w` as a vertex. `along` is an end of the other segment.
 */
interface RunEnd {
  readonly id: string;
  readonly w: Point;
  readonly out: Point;
  readonly along: Point;
}

/**
 * This function gives a small set of ends with one end or more of each run. Each end is one drawn crossing.
 * A run with one end on a segment gives that end. Then the end with the most open runs comes first, and the lower id decides a tie. So the order of the routes does not matter.
 */
function coverRuns(runs: readonly (readonly RunEnd[])[]): RunEnd[] {
  const chosen = new Map(runs.filter((ends) => ends.length === 1).map(([e]) => [e!.id, e!]));
  let open = runs.filter((ends) => !ends.some((e) => chosen.has(e.id)));
  while (open.length > 0) {
    const counts = new Map<string, { readonly end: RunEnd; n: number }>();
    for (const e of open.flat()) {
      const c = counts.get(e.id);
      if (c) c.n++;
      else counts.set(e.id, { end: e, n: 1 });
    }
    const { end } = [...counts.values()].reduce((a, b) => (b.n > a.n || (b.n === a.n && b.end.id < a.end.id) ? b : a));
    chosen.set(end.id, end);
    open = open.filter((ends) => !ends.some((e) => e.id === end.id));
  }
  return [...chosen.values()];
}

/** This function gives the contact of two segments on the grid `EPS`: a shared end, an end on the other segment, or none. The offsets point to the four coordinates of each segment. */
function contactOf(at: Float64Array, i: number, j: number): "vertex" | "touch" | undefined {
  const [ax, ay, bx, by, cx, cy, dx, dy] = [at[i]!, at[i + 1]!, at[i + 2]!, at[i + 3]!, at[j]!, at[j + 1]!, at[j + 2]!, at[j + 3]!];
  if ((ax === cx && ay === cy) || (ax === dx && ay === dy) || (bx === cx && by === cy) || (bx === dx && by === dy)) return "vertex";
  if (onGridSegment(cx, cy, ax, ay, bx, by) || onGridSegment(dx, dy, ax, ay, bx, by) || onGridSegment(ax, ay, cx, cy, dx, dy) || onGridSegment(bx, by, cx, cy, dx, dy)) return "touch";
  return undefined;
}

/** This function gives the key of a point on the grid of 1/8 of a unit. */
const key = (p: Point): string => `${Math.round(p.x * 8)},${Math.round(p.y * 8)}`;

/** This function gives the key of the drawn segment between two points. Two segments have the same key when `paintedSegments` paints them one time. */
function segmentKeyOf(a: Point, b: Point): string {
  const [ka, kb] = [key(a), key(b)];
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/** This function gives the numbers of the routes that draw each segment. */
function segmentOwners(routes: readonly { readonly points: readonly Point[] }[]): Map<string, number[]> {
  const owners = new Map<string, number[]>();
  routes.forEach(({ points }, n) => {
    for (let i = 1; i < points.length; i++) {
      const k = segmentKeyOf(points[i - 1]!, points[i]!);
      const list = owners.get(k);
      if (!list) owners.set(k, [n]);
      else if (list[list.length - 1] !== n) list.push(n);
    }
  });
  return owners;
}

/** This function gives the ends on a segment of each run that two routes cross. A run with no such end is not in the list. */
function crossedRuns(m: { readonly points: readonly Point[] }, n: { readonly points: readonly Point[] }): RunEnd[][] {
  const snapped = snapPaths([m, n]);
  const { xs, ys } = snapped;
  const [first, second] = [snapped.paths[0]!, snapped.paths[1]!];
  const at = (v: number): Point => ({ x: xs[v]! / EPS_STEPS, y: ys[v]! / EPS_STEPS });
  // This function gives the end at the vertex `w`, where `p` and `q` are the next vertices out of the run. The route with no vertex `w` has a segment there.
  const end = (w: number, p: number, q: number): RunEnd | undefined => {
    const [own, other] = [first.includes(w), second.includes(w)];
    if (own === other) return undefined;
    const path = own ? second : first;
    const out = own ? p : q;
    const i = path.findIndex((v, k) => k > 0 && onGridSegment(xs[w]!, ys[w]!, xs[path[k - 1]!]!, ys[path[k - 1]!]!, xs[v]!, ys[v]!));
    if (i < 0) return undefined;
    const [c, d] = [path[i - 1]!, path[i]!].sort((a, b) => xs[a]! - xs[b]! || ys[a]! - ys[b]!) as [number, number];
    return { id: [w, out, c, d].map((v) => `${xs[v]},${ys[v]}`).join("|"), w: at(w), out: at(out), along: at(d) };
  };
  const runs: RunEnd[][] = [];
  contactPairCrossings(splitAtVertices(snapped), undefined, (run) => {
    const ends = [end(run.join, run.a[0], run.b[0]), end(run.leave, run.a[1], run.b[1])].filter((e) => e !== undefined).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (ends.length > 0) runs.push(ends);
  });
  return runs;
}

/** One drawn segment of `SwapCrossings`. Two segments with the same key have the same rounded ends. The first route that paints a key gives its segment. */
interface SwapSegment {
  readonly key: number;
  readonly a: Point;
  readonly b: Point;
  /** The segments that this one touches, with the sign of the crossing, and the segments that it crosses with no touch. */
  readonly touches: { readonly other: number; readonly cross: boolean }[];
  readonly crosses: number[];
}

/**
 * The count of `drawnCrossings` for a set of routes where each route has two forms (GUARD-COUNT). `swap` changes one route to its other form.
 * The first count costs approximately one count of each form. Then a swap reads only the segments of that route, so a chooser can try each route.
 *
 * The count follows `paintedCrossings`. There is one segment for each pair of ends, and the sign decides if two segments cross. A touch takes the rule of a shared run.
 * Where `drawnCrossings` takes a sample or the signs, for more than 20 000 segments or `RUN_PAIRS` pairs of routes, `count` calls it.
 */
export class SwapCrossings {
  readonly #forms: readonly (readonly [readonly Point[], readonly Point[]])[];
  /** The form of each route: 0 for the first list and 1 for the second. */
  readonly #form: Uint8Array;
  /** The segments of the two forms of each route, one for each key, in the order of the route. */
  readonly #ofRoute: (readonly [ReadonlyMap<number, number>, ReadonlyMap<number, number>])[] = [];
  readonly #segs: SwapSegment[] = [];
  /** The routes that draw each key, in the order of the routes, and the segment that the first of them gives. The value -1 is no segment. */
  readonly #owners: number[][] = [];
  readonly #active: number[] = [];
  /** The number of touches of each pair of routes, from each of its two routes. */
  readonly #pairs: Map<number, number>[];
  #pairCount = 0;
  readonly #known = new Map<number, readonly (readonly RunEnd[])[]>();
  readonly #runs = new Map<string, { readonly ends: readonly RunEnd[]; n: number }>();
  #signs = 0;
  /** The route that `swap` changes. Its runs leave before the change and come back after it. */
  #busy = -1;

  /** This constructor takes the two forms of each route. The lists have the same length, and the first list gives the forms at the start. */
  constructor(first: readonly (readonly Point[])[], second: readonly (readonly Point[])[]) {
    if (first.length !== second.length) throw new RangeError(`The two lists have ${first.length} and ${second.length} routes. Each route needs two forms.`);
    this.#forms = first.map((p, r) => [p, second[r]!]);
    this.#form = new Uint8Array(first.length);
    this.#pairs = first.map(() => new Map());
    const points = new PairIds();
    const keys = new Map<number, number>();
    const byEnds = new Map<string, number>();
    const read = (path: readonly Point[]): Map<number, number> => {
      const out = new Map<number, number>();
      const id = (p: Point): number => points.id(Math.round(p.x * 8), Math.round(p.y * 8));
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1]!, path[i]!];
        const [ka, kb] = [id(a), id(b)];
        if (ka === kb) continue;
        const pair = Math.min(ka, kb) * PAIR_BASE + Math.max(ka, kb);
        let key = keys.get(pair);
        if (key === undefined) {
          keys.set(pair, (key = this.#owners.length));
          this.#owners.push([]);
          this.#active.push(-1);
        }
        if (out.has(key)) continue;
        const ends = `${a.x},${a.y},${b.x},${b.y}`;
        let seg = byEnds.get(ends);
        if (seg === undefined) {
          byEnds.set(ends, (seg = this.#segs.length));
          this.#segs.push({ key, a, b, touches: [], crosses: [] });
        }
        out.set(key, seg);
      }
      return out;
    };
    for (const [p, q] of this.#forms) {
      const one = read(p);
      this.#ofRoute.push([one, p === q ? one : read(q)]);
    }
    if (this.#segs.length > EXACT_CROSSINGS) return;
    this.#relate();
    this.#ofRoute.forEach(([one], r) => {
      for (const key of one.keys()) this.#owners[key]!.push(r);
    });
    for (let key = 0; key < this.#owners.length; key++) this.#enter(key);
  }

  /** This method gives the points of a route in its form of this time. */
  points(route: number): readonly Point[] {
    return this.#forms[route]![this.#form[route]!]!;
  }

  /** This method changes a route to its other form. A second call changes it back. */
  swap(route: number): void {
    const [one, two] = this.#ofRoute[route]!;
    const from = this.#form[route]!;
    this.#form[route] = 1 - from;
    if (one === two || this.#segs.length > EXACT_CROSSINGS) return;
    this.#form[route] = from;
    for (const other of this.#pairs[route]!.keys()) this.#addRuns(route, other, -1);
    this.#busy = route;
    const [old, next] = from === 0 ? [one, two] : [two, one];
    // A key with the same segment in the two forms keeps its owners and its points.
    const keys = [...old].filter(([key, seg]) => next.get(key) !== seg).map(([key]) => key);
    for (const key of next.keys()) if (!old.has(key)) keys.push(key);
    for (const key of keys) this.#leave(key);
    this.#form[route] = 1 - from;
    for (const key of keys) {
      const owners = this.#owners[key]!;
      const at = owners.indexOf(route);
      if (at >= 0 && !next.has(key)) owners.splice(at, 1);
      else if (at < 0) {
        const place = owners.findIndex((r) => r > route);
        owners.splice(place < 0 ? owners.length : place, 0, route);
      }
    }
    for (const key of keys) this.#enter(key);
    this.#busy = -1;
    for (const other of this.#pairs[route]!.keys()) this.#addRuns(route, other, 1);
  }

  /** This method gives the crossings of the routes in their forms of this time. */
  count(): number {
    if (this.#segs.length > EXACT_CROSSINGS || this.#pairCount > RUN_PAIRS) return drawnCrossings(this.#forms.map((_, r) => this.points(r)));
    return this.#signs + coverRuns([...this.#runs.values()].map((run) => run.ends)).length;
  }

  /** This method finds the contact of each two segments one time. The two forms of all routes are in one grid. */
  #relate(): void {
    const segs = this.#segs;
    const grid = new Grid<number>(Math.max(20, segs.reduce((s, { a, b }) => s + dist(a, b), 0) / Math.max(1, segs.length)));
    segs.forEach(({ a, b }, i) => grid.addSegment(i, a, b));
    const steps = new Float64Array(segs.length * 4);
    segs.forEach(({ a, b }, i) => steps.set([Math.round(a.x * EPS_STEPS), Math.round(a.y * EPS_STEPS), Math.round(b.x * EPS_STEPS), Math.round(b.y * EPS_STEPS)], i * 4));
    segs.forEach((s, i) => {
      grid.querySegment(s.a, s.b, 0, (j) => {
        const other = segs[j]!;
        if (j <= i || other.key === s.key) return;
        const contact = contactOf(steps, i * 4, j * 4);
        if (contact === "vertex") return;
        const cross = segmentsCross(s.a, s.b, other.a, other.b);
        if (contact === "touch") {
          s.touches.push({ other: j, cross });
          other.touches.push({ other: i, cross });
        } else if (cross) {
          s.crosses.push(j);
          other.crosses.push(i);
        }
      });
    });
  }

  /** This method takes the segment of a key out of the count. */
  #leave(key: number): void {
    const seg = this.#active[key]!;
    if (seg < 0) return;
    this.#active[key] = -1;
    this.#add(this.#segs[seg]!, -1);
  }

  /** This method adds the segment of a key to the count. The first route that draws the key gives the segment. */
  #enter(key: number): void {
    const first = this.#owners[key]![0];
    if (first === undefined) return;
    const seg = this.#ofRoute[first]![this.#form[first]!]!.get(key)!;
    this.#add(this.#segs[seg]!, 1);
    this.#active[key] = seg;
  }

  /** This method adds or takes away the crossings of a segment with each segment in the count. */
  #add(seg: SwapSegment, sign: 1 | -1): void {
    for (const j of seg.crosses) if (this.#active[this.#segs[j]!.key] === j) this.#signs += sign;
    if (seg.touches.length === 0) return;
    const p = this.#owners[seg.key]!;
    for (const { other, cross } of seg.touches) {
      const { key } = this.#segs[other]!;
      if (this.#active[key] !== other) continue;
      const q = this.#owners[key]!;
      // One route draws the two segments, so the sign decides, as in `SharedRunRule.add`.
      if (p.length === 1 && q.length === 1 && p[0] === q[0]) {
        if (cross) this.#signs += sign;
        continue;
      }
      for (let x = 0; x < p.length && x < RUN_ROUTES; x++) for (let y = 0; y < q.length && y < RUN_ROUTES; y++) if (p[x] !== q[y]) this.#touch(p[x]!, q[y]!, sign);
    }
  }

  /** This method counts one touch of a pair of routes. The runs of a pair count while the pair has a touch. */
  #touch(m: number, n: number, sign: 1 | -1): void {
    const before = this.#pairs[m]!.get(n) ?? 0;
    const after = before + sign;
    if (after === 0) {
      this.#pairs[m]!.delete(n);
      this.#pairs[n]!.delete(m);
    } else {
      this.#pairs[m]!.set(n, after);
      this.#pairs[n]!.set(m, after);
    }
    if (before !== 0 && after !== 0) return;
    this.#pairCount += sign;
    if (m !== this.#busy && n !== this.#busy) this.#addRuns(m, n, sign);
  }

  /** This method adds or takes away the crossed runs of a pair of routes. Two pairs can have the same run, and it counts one time. */
  #addRuns(m: number, n: number, sign: 1 | -1): void {
    const [low, high] = [Math.min(m, n), Math.max(m, n)];
    const id = (low * this.#forms.length + high) * 4 + this.#form[low]! * 2 + this.#form[high]!;
    let runs = this.#known.get(id);
    if (runs === undefined) this.#known.set(id, (runs = crossedRuns({ points: this.points(low) }, { points: this.points(high) })));
    for (const ends of runs) {
      const name = ends.map((e) => e.id).join(" ");
      const run = this.#runs.get(name);
      if (run === undefined) this.#runs.set(name, { ends, n: 1 });
      else if (run.n + sign === 0) this.#runs.delete(name);
      else run.n += sign;
    }
  }
}

/** The change between two results of the same graph: the Fréchet distance between the two routes of each edge. */
export interface Stability {
  /** The mean distance over the edges, in units of the board. */
  readonly mean: number;
  /** The largest distance over the edges, in units of the board. */
  readonly max: number;
  /** The share of the routes that moved more than 1 unit. */
  readonly moved: number;
}

/** This function measures how much the routes changed between two results. */
export function measureStability(before: Result, after: Result): Stability {
  const prev = new Map(before.routes.map((r) => [r.edge, r.points] as const));
  let sum = 0;
  let max = 0;
  let moved = 0;
  let n = 0;
  for (const r of after.routes) {
    const p = prev.get(r.edge);
    if (!p) continue;
    const f = frechet(p, r.points);
    sum += f;
    max = Math.max(max, f);
    if (f > 1) moved++;
    n++;
  }
  return { mean: n ? sum / n : 0, max, moved: n ? moved / n : 0 };
}

/** The crossings between pairs of routes (ROUTE-PAIRS). */
export interface RoutePairCrossings {
  /** The number of crossings between two different routes. A pair that crosses twice counts two. `proper` and `contact` add up to this value. */
  readonly pairs: number;
  /** The crossings where the segments of two routes cross between their vertices. */
  readonly proper: number;
  /** The crossings at a shared vertex, and on a shared stretch that two routes leave on opposite sides. */
  readonly contact: number;
  /** This value is true when the count is an estimate. The estimate comes from a sample of the routes, or `contact` comes from a sample of the pairs. */
  readonly estimated: boolean;
  /**
   * The low end of the 95% interval of `pairs`, from `uStatisticInterval` over the sampled routes (BENCH-PAIRS-HEAP). It equals `pairs` when the count reads all routes.
   * The interval does not include the error of a sample of the pairs in `contact`.
   */
  readonly low: number;
  /** The high end of the 95% interval of `pairs`. It equals `pairs` when the count reads all routes. */
  readonly high: number;
  /**
   * This value is true when `contact` comes from a seeded sample of the pairs at shared vertices, above 20 000 000 reads.
   * Then the interval of `low` and `high` is too narrow, because it does not include the error of that sample.
   */
  readonly contactSampled: boolean;
}

/** The options of `routePairCrossings` (BENCH-PAIRS-HEAP). */
export interface RoutePairOptions {
  /**
   * The count reads all routes up to this number of route points. The memory of the count grows with the points.
   * Above the limit, the count reads a seeded sample of the routes and scales the count to all pairs. With no limit, the count reads all routes.
   */
  readonly maxPoints?: number;
  /** The seed of the sample of the routes. The default seed is the number of route points. */
  readonly seed?: number;
}

/** A vertex that lies at most this number of grid steps from a segment is a vertex of that segment. */
const PAIR_ON_SEGMENT = 1;
/** The count reads each pair of routes up to this number of pairs at shared vertices. Above it, the count takes a seeded sample. */
const PAIR_LIMIT = 20_000_000;

/** The routes on the grid: the coordinates of each vertex, and the path of each route as vertex numbers. */
interface SnappedPaths {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  readonly paths: readonly (readonly number[])[];
}

function snapPaths(routes: readonly { readonly points: readonly Point[] }[]): SnappedPaths {
  const ids = new Map<string, number>();
  const xs: number[] = [];
  const ys: number[] = [];
  const paths = routes.map((route) => {
    const path: number[] = [];
    for (const p of route.points) {
      const [x, y] = [Math.round(p.x * EPS_STEPS), Math.round(p.y * EPS_STEPS)];
      const k = `${x},${y}`;
      let id = ids.get(k);
      if (id === undefined) {
        id = xs.length;
        ids.set(k, id);
        xs.push(x);
        ys.push(y);
      }
      if (path[path.length - 1] !== id) path.push(id);
    }
    return path;
  });
  return { xs, ys, paths };
}

/** This function adds to each path each vertex on one of its segments. Thus two routes on one stretch share all vertices of the stretch. */
function splitAtVertices({ xs, ys, paths }: SnappedPaths): SnappedPaths {
  const count = xs.length;
  const at = (i: number): Point => ({ x: xs[i]! / EPS_STEPS, y: ys[i]! / EPS_STEPS });
  const places = xs.map((_, i) => at(i));
  const grid = new Grid<number>(pointCell(places, 40));
  places.forEach((p, i) => grid.add(i, { ...p, w: 0, h: 0 }));
  const cache = new Map<number, readonly number[]>();
  const pad = (2 * PAIR_ON_SEGMENT) / EPS_STEPS;
  const inner = (u: number, v: number): readonly number[] => {
    const key = u * count + v;
    let out = cache.get(key);
    if (out) return out;
    const [dx, dy] = [xs[v]! - xs[u]!, ys[v]! - ys[u]!];
    const square = dx * dx + dy * dy;
    const limit = PAIR_ON_SEGMENT * Math.sqrt(square);
    const found: [number, number][] = [];
    grid.querySegment(at(u), at(v), pad, (w) => {
      if (w === u || w === v) return;
      const [ex, ey] = [xs[w]! - xs[u]!, ys[w]! - ys[u]!];
      const along = ex * dx + ey * dy;
      if (along > 0 && along < square && Math.abs(dx * ey - dy * ex) <= limit) found.push([along, w]);
    });
    out = found.sort((a, b) => a[0] - b[0]).map((f) => f[1]);
    cache.set(key, out);
    return out;
  };
  const split = paths.map((path) => {
    const out: number[] = path.slice(0, 1);
    for (let i = 1; i < path.length; i++) {
      out.push(...inner(path[i - 1]!, path[i]!), path[i]!);
    }
    return out;
  });
  return { xs, ys, paths: split };
}

/** This function counts the proper crossings of two different routes: each pair of crossing segments, times the routes on each segment. */
function properPairCrossings({ xs, ys, paths }: SnappedPaths, totals?: Float64Array): number {
  const count = xs.length;
  const index = new Map<number, number>();
  const atoms: { readonly u: number; readonly v: number; readonly routes: number[] }[] = [];
  paths.forEach((path, route) => {
    for (let i = 1; i < path.length; i++) {
      const [u, v] = path[i - 1]! < path[i]! ? [path[i - 1]!, path[i]!] : [path[i]!, path[i - 1]!];
      const key = u * count + v;
      let a = index.get(key);
      if (a === undefined) {
        a = atoms.length;
        index.set(key, a);
        atoms.push({ u, v, routes: [] });
      }
      atoms[a]!.routes.push(route);
    }
  });
  if (atoms.length < 2) return 0;
  const at = (i: number): Point => ({ x: xs[i]! / EPS_STEPS, y: ys[i]! / EPS_STEPS });
  const mean = atoms.reduce((s, a) => s + dist(at(a.u), at(a.v)), 0) / atoms.length;
  const grid = new Grid<number>(Math.max(20, mean));
  atoms.forEach((a, i) => grid.addSegment(i, at(a.u), at(a.v)));
  let total = 0;
  atoms.forEach((s, i) => {
    grid.querySegment(at(s.u), at(s.v), 0, (j) => {
      if (j <= i) return;
      const t = atoms[j]!;
      if (s.u === t.u || s.u === t.v || s.v === t.u || s.v === t.v) return;
      const relation = classifySegments(xs[s.u]!, ys[s.u]!, xs[s.v]!, ys[s.v]!, xs[t.u]!, ys[t.u]!, xs[t.v]!, ys[t.v]!).relation;
      if (relation !== "cross") return;
      total += s.routes.length * t.routes.length - shared(s.routes, t.routes);
      if (totals) credit(s.routes, t.routes, 1, totals);
    });
  });
  return total;
}

/** This function gives the pairs of one route on both sorted lists. Each route adds its count on the first list times its count on the second list. */
function shared(a: readonly number[], b: readonly number[]): number {
  let [i, j, sum] = [0, 0, 0];
  while (i < a.length && j < b.length) {
    if (a[i]! < b[j]!) i++;
    else if (a[i]! > b[j]!) j++;
    else {
      const route = a[i]!;
      let [n, m] = [0, 0];
      while (a[i] === route) (i++, n++);
      while (b[j] === route) (j++, m++);
      sum += n * m;
    }
  }
  return sum;
}

/**
 * This function adds the crossings of the pairs of two sorted lists of routes to each route of a pair, times the weight `w`.
 * A pair of one route with itself does not count. Thus the totals add up to two times the count of the pairs.
 */
function credit(a: readonly number[], b: readonly number[], w: number, totals: Float64Array): void {
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    const route = Math.min(i < a.length ? a[i]! : Infinity, j < b.length ? b[j]! : Infinity);
    let [n, m] = [0, 0];
    while (a[i] === route) (i++, n++);
    while (b[j] === route) (j++, m++);
    totals[route]! += w * (n * (b.length - m) + m * (a.length - n));
  }
}

/** A shared run that two routes cross. It has the vertices where the run starts and stops, and the vertices before it and after it on each route. */
interface CrossedRun {
  readonly join: number;
  readonly leave: number;
  readonly a: readonly [number, number];
  readonly b: readonly [number, number];
}

/**
 * This function counts the crossings of two different routes at the vertices that they share.
 * Each interior vertex of a route is one pass, with the vertex before it and the vertex after it. A route does not cross at its own end.
 * The function `visit` gets each crossed run. The caller gives it only for a few routes, because it gets each pair of routes by itself.
 */
function contactPairCrossings({ xs, ys, paths }: SnappedPaths, totals?: Float64Array, visit?: (run: CrossedRun) => void): { readonly total: number; readonly estimated: boolean } {
  const facing = (v: number, p: number, q: number): boolean => (xs[p]! - xs[v]!) * (xs[q]! - xs[v]!) + (ys[p]! - ys[v]!) * (ys[q]! - ys[v]!) > 0;
  const turn = (v: number, p: number, q: number): number => orient2dSign(xs[v]!, ys[v]!, xs[p]!, ys[p]!, xs[q]!, ys[q]!);
  // The side of the ray from `v` to `r`, for a path through `v`: 1 on the side from `out` to `back` in turn order, -1 on the other side, 0 on the path.
  const side = (back: number, v: number, out: number, r: number): number => {
    const a = turn(v, out, r);
    const b = turn(v, r, back);
    if ((a === 0 && facing(v, out, r)) || (b === 0 && facing(v, back, r))) return 0;
    const c = turn(v, out, back);
    if (c > 0) return a > 0 && b > 0 ? 1 : -1;
    if (c < 0) return a > 0 || b > 0 ? 1 : -1;
    if (facing(v, back, out)) return 0;
    return a > 0 ? 1 : -1;
  };
  // This function walks the shared stretch from the pass `i` of the route `a` and the pass `j` of the route `b`, which goes in the direction `way`.
  const stretch = (a: readonly number[], i: number, b: readonly number[], j: number, way: 1 | -1): number => {
    const first = side(a[i - 1]!, a[i]!, a[i + 1]!, b[j - way]!);
    if (first === 0) return 0;
    let t = 1;
    while (a[i + t + 1] !== undefined && a[i + t + 1] === b[j + way * (t + 1)]) t++;
    const [next, other] = [a[i + t + 1], b[j + way * (t + 1)]];
    if (next === undefined || other === undefined) return 0;
    const last = side(a[i + t - 1]!, a[i + t]!, next, other);
    if (last === 0 || last === first) return 0;
    visit?.({ join: a[i]!, leave: a[i + t]!, a: [a[i - 1]!, next], b: [b[j - way]!, other] });
    return 1;
  };

  interface Group {
    readonly back: number;
    readonly out: number;
    readonly routes: number[];
    readonly at: number[];
  }
  const count = xs.length;
  const groups = new Map<number, Map<number, Group>>();
  paths.forEach((path, route) => {
    for (let i = 1; i < path.length - 1; i++) {
      const [back, v, out] = [path[i - 1]!, path[i]!, path[i + 1]!];
      let of = groups.get(v);
      if (!of) groups.set(v, (of = new Map()));
      const key = back * count + out;
      let g = of.get(key);
      if (!g) of.set(key, (g = { back, out, routes: [], at: [] }));
      g.routes.push(route);
      g.at.push(i);
    }
  });

  const isStretch = (g: Group, h: Group): boolean => g.out === h.out || (g.back !== h.back && (g.out === h.back) !== (g.back === h.out));
  let reads = 0;
  for (const of of groups.values()) {
    const list = [...of.values()];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (isStretch(list[i]!, list[j]!)) reads += list[i]!.routes.length * list[j]!.routes.length;
      }
    }
  }
  const rate = reads > PAIR_LIMIT ? PAIR_LIMIT / reads : 1;
  const random = rng(reads);
  // This function adds the stretches of the groups `g` and `h`. The route of `g` is the route that the walk follows.
  const walk = (g: Group, h: Group, way: 1 | -1): number => {
    const one = (x: number, y: number, w: number): number => {
      const [ra, rb] = [g.routes[x]!, h.routes[y]!];
      // A stretch of two opposite routes shows at both of its ends, so the route with the lower number walks.
      if (ra === rb || (way === -1 && ra > rb)) return 0;
      const crossed = stretch(paths[ra]!, g.at[x]!, paths[rb]!, h.at[y]!, way);
      if (crossed && totals) {
        totals[ra]! += w * crossed;
        totals[rb]! += w * crossed;
      }
      return crossed;
    };
    const size = g.routes.length * h.routes.length;
    let sum = 0;
    if (rate === 1) {
      for (let x = 0; x < g.routes.length; x++) for (let y = 0; y < h.routes.length; y++) sum += one(x, y, 1);
      return sum;
    }
    const draws = Math.ceil(size * rate);
    for (let d = 0; d < draws; d++) sum += one(Math.floor(random() * g.routes.length), Math.floor(random() * h.routes.length), size / draws);
    return (sum * size) / draws;
  };

  let total = 0;
  for (const [v, of] of groups) {
    const list = [...of.values()];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [g, h] = [list[i]!, list[j]!];
        if (g.back === h.back) continue;
        if (g.out === h.out) total += walk(g, h, 1);
        else if (g.out === h.back && g.back === h.out) continue;
        else if (g.out === h.back) total += walk(g, h, -1);
        else if (g.back === h.out) total += walk(h, g, -1);
        else {
          const first = side(g.back, v, g.out, h.back);
          const last = side(g.back, v, g.out, h.out);
          if (first === 0 || last === 0 || first === last) continue;
          const crossed = g.routes.length * h.routes.length - shared(g.routes, h.routes);
          total += crossed;
          if (totals) credit(g.routes, h.routes, 1, totals);
          if (visit && crossed > 0) visit({ join: v, leave: v, a: [g.back, g.out], b: [h.back, h.out] });
        }
      }
    }
  }
  return { total: rate === 1 ? total : Math.round(total), estimated: rate !== 1 };
}

/**
 * This function counts the crossings between pairs of routes on the grid `EPS_STEPS`. `measureQuality` keeps one segment for each pair of ends, so its `crossings` counts two trunks once.
 * This count multiplies a crossing of two trunks by their routes. It also counts two routes that cross at a shared vertex, or that share a stretch and leave it on opposite sides.
 * A crossing of a route with itself does not count.
 *
 * The count of a set of routes is the sum of the counts of its pairs. So above `options.maxPoints`, the count of a uniform sample of `m` routes
 * times `n (n - 1) / (m (m - 1))` is an estimate with no bias, for `n` routes.
 *
 * The interval is the method `tight` of `uStatisticInterval` of `@mark1russell7/rigor-statistics`. Its input is the total of the pairs of each drawn route in the sample.
 * That method has no proof of its coverage. For 8 of 40 routes, the interval holds the full count for 192 of 200 seeds, with a Wilson interval of 0.923 to 0.980.
 * When each total is the same, the function uses the wider method `conservative`. So a sample with no crossing does not claim a count of exactly 0.
 */
export function routePairCrossings(routes: readonly { readonly points: readonly Point[] }[], options: RoutePairOptions = {}): RoutePairCrossings {
  const points = routes.reduce((sum, r) => sum + r.points.length, 0);
  const limit = options.maxPoints;
  if (limit !== undefined && points > limit && routes.length > 2) {
    const n = routes.length;
    const m = Math.min(n, Math.max(PAIR_MIN_SAMPLE, Math.floor((n * limit) / points)));
    const seed = options.seed ?? points;
    const totals = new Float64Array(m);
    const sample = sampleRoutes(routes, m, seed);
    const part = countRoutePairs(sample, totals);
    const scale = (n * (n - 1)) / (m * (m - 1));
    const [proper, contact] = [Math.round(part.proper * scale), Math.round(part.contact * scale)];
    const pairs = proper + contact;
    const interval = uStatisticInterval([...totals], { order: 2, population: n, method: "tight", range: [0, mostCrossings(sample, totals)] });
    const [low, high] = [Math.min(pairs, Math.floor(interval.low)), Math.max(pairs, Math.ceil(interval.high))];
    return { pairs, proper, contact, estimated: m < n || part.estimated, low, high, contactSampled: part.contactSampled };
  }
  return countRoutePairs(routes);
}

/** The least number of routes in a sample. The variance of a count over pairs needs one unit more than a pair has. */
const PAIR_MIN_SAMPLE = 3;

/**
 * This function gives a limit for the crossings of two routes of the sample: the product of the two largest counts of legs.
 * Two legs meet at one point or on one stretch, so a pair of legs gives one crossing or none.
 * A sample of the pairs at shared vertices gives a weight to each read, so a total can be above this product. Then the largest mean of a total is the limit.
 */
function mostCrossings(sample: readonly { readonly points: readonly Point[] }[], totals: Float64Array): number {
  const [first, second] = sample.map((r) => Math.max(1, r.points.length - 1)).sort((a, b) => b - a) as [number, number];
  return Math.max(first * second, Math.ceil(totals.reduce((most, t) => Math.max(most, t), 0) / (sample.length - 1)));
}

/** This function counts the crossings between pairs of the routes, with no sample of the routes. With `totals`, it adds the crossings of each pair to its two routes. */
function countRoutePairs(routes: readonly { readonly points: readonly Point[] }[], totals?: Float64Array): RoutePairCrossings {
  const paths = splitAtVertices(snapPaths(routes));
  const proper = properPairCrossings(paths, totals);
  const contact = contactPairCrossings(paths, totals);
  const pairs = proper + contact.total;
  return { pairs, proper, contact: contact.total, estimated: contact.estimated, low: pairs, high: pairs, contactSampled: contact.estimated };
}

/** This function gives a seeded uniform sample of `m` of the routes, with no route two times, in the order of the routes. */
function sampleRoutes<R>(routes: readonly R[], m: number, seed: number): R[] {
  const random = rng(seed);
  const order = routes.map((_, i) => i);
  for (let i = 0; i < m; i++) {
    const j = i + Math.floor(random() * (order.length - i));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order
    .slice(0, m)
    .sort((a, b) => a - b)
    .map((i) => routes[i]!);
}

/**
 * The painted crossings that the pair count can leave out (R1-PAIRS-RELATION).
 * The relation is `crossings - self - touch <= pairs`, for the routes of one result with no sample.
 */
export interface PaintedOutsidePairs {
  /** The painted crossings, with no sample. Up to 20 000 segments, this value equals `crossings` of `measureQuality`. */
  readonly crossings: number;
  /** The crossings of two segments that one route alone draws. The pair count leaves out a route that crosses itself. */
  readonly self: number;
  /** The other crossings that are not strict on the grid `EPS`. The pair count has each crossing of a shared run, so such a run is not in this class. */
  readonly touch: number;
}

/** This function tells if the vertex `w` lies on the open segment from `u` to `v`, by the rule of `splitAtVertices`. All values are grid steps. */
function onGridSegment(wx: number, wy: number, ux: number, uy: number, vx: number, vy: number): boolean {
  const [dx, dy] = [vx - ux, vy - uy];
  const [ex, ey] = [wx - ux, wy - uy];
  const along = ex * dx + ey * dy;
  const square = dx * dx + dy * dy;
  return along > 0 && along < square && Math.abs(dx * ey - dy * ex) <= PAIR_ON_SEGMENT * Math.sqrt(square);
}

/** This function tells if two segments cross strictly on the grid `EPS`, with no end of one on the other. */
function crossesOnGrid(s: readonly [Point, Point], t: readonly [Point, Point]): boolean {
  const [ax, ay, bx, by, cx, cy, dx, dy] = [s[0].x, s[0].y, s[1].x, s[1].y, t[0].x, t[0].y, t[1].x, t[1].y].map((v) => Math.round(v * EPS_STEPS)) as [number, number, number, number, number, number, number, number];
  if (classifySegments(ax, ay, bx, by, cx, cy, dx, dy).relation !== "cross") return false;
  return !onGridSegment(cx, cy, ax, ay, bx, by) && !onGridSegment(dx, dy, ax, ay, bx, by) && !onGridSegment(ax, ay, cx, cy, dx, dy) && !onGridSegment(bx, by, cx, cy, dx, dy);
}

/** This function reads each painted crossing and gives the two classes that the pair count can leave out. */
export function paintedOutsidePairs(routes: readonly { readonly points: readonly Point[] }[]): PaintedOutsidePairs {
  const { segs, owners } = paintedSegments(routes);
  const ownersOf = new Map(segs.map(([a, b], i) => [segmentKeyOf(a, b), owners[i]!]));
  let [crossings, self, touch] = [0, 0, 0];
  paintedCrossings(segs, routes, (a, b, c, d) => {
    crossings++;
    // A crossing of a shared run has the same first point in its two segments.
    if (a === c) return;
    const [p, q] = [ownersOf.get(segmentKeyOf(a, b))!, ownersOf.get(segmentKeyOf(c, d))!];
    if (p.length === 1 && q.length === 1 && p[0] === q[0]) self++;
    else if (!crossesOnGrid([a, b], [c, d])) touch++;
  });
  return { crossings, self, touch };
}
