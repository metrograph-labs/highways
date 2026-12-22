import { center, dist, pointBoxDistance, type Point } from "../geom.ts";
import { fixedPortPoint, nodeIndex, outerGraph, type Edge, type End, type Graph, type Node, type Result, type Route, type SharedRun } from "../model.ts";
import { placePlug } from "../plugs.ts";
import { wayOfEnds } from "../plugs/open.ts";
import { orderRoutes, reversePoints } from "../lane-order.ts";
import type { RunOrder } from "../segments.ts";
import { withLaneRoom } from "../lane-room.ts";
import { joinNote, markRoute } from "../through.ts";
import { WayFinder, type WayOptions } from "../ways.ts";
import { addWork, WORK, workCounts, workFrom, type WorkCounts } from "../work.ts";
import { pointAt, type Highway, type HighwayMember, type HighwayPlan, type LaneRule } from "./model.ts";

/** The options of `follow`. */
export interface FollowOptions extends WayOptions {
  /**
   * These routes are the routes of the base router. Each edge outside the plan keeps its route from them.
   * Without them, or for an edge without a route in them, `follow` routes the edge as the router `corners` does.
   */
  readonly routes?: Result;
  /** The lane order of the shared runs. The default is `bundle`. */
  readonly laneOrder?: RunOrder;
}

const SAME = 1e-6;

const dedupe = (p: readonly Point[]): Point[] => p.filter((q, i) => i === 0 || dist(q, p[i - 1]!) > SAME);

/** This function tells if a polyline holds the points of `part` in a row, in this order. */
function holdsInOrder(p: readonly Point[], part: readonly Point[]): boolean {
  for (let i = 0; i + part.length <= p.length; i++) {
    let ok = true;
    for (let j = 0; ok && j < part.length; j++) ok = dist(p[i + j]!, part[j]!) <= SAME;
    if (ok) return true;
  }
  return false;
}

/** This function tells if a polyline holds the points of `part` in a row, in either direction. */
const holds = (p: readonly Point[], part: readonly Point[]): boolean => holdsInOrder(p, part) || holdsInOrder(p, [...part].reverse());

/**
 * This function tells if a point of a spine can be the plug of an end. The point is on the box of the node.
 * When the end has a fixed plug, the point is at that plug.
 */
function plugAt(node: Node, end: End, p: Point): boolean {
  if (pointBoxDistance(p, node.box) > SAME) return false;
  const fixed = fixedPortPoint(node, end);
  return fixed === undefined || dist(fixed, p) <= SAME;
}

/** The stops of one spine: each point of the spine and each merge point and split point, by their place, in order. */
type Stops = readonly (readonly [at: number, point: Point])[];

/** This function gives the points of the stops from the place `on` to the place `off`. When `on` is larger than `off`, the points go backward. */
function slice(stops: Stops, on: number, off: number): Point[] {
  const lo = Math.min(on, off);
  const hi = Math.max(on, off);
  const out = stops.filter(([at]) => at >= lo && at <= hi).map(([, p]) => p);
  return on <= off ? out : out.reverse();
}

/**
 * This function gives the lane order of one run with the lane rule of the plan (NAT-009, WILD-039). The list `bundle` is the bundle order of the run.
 * With `plan`, the edges of the run take the order of `lanes` of the highway, and the other edges go last in the bundle order.
 * With `two-way`, the key of an edge is `weight × n × class + its bundle rank`, and the least key takes lane 0. The run goes along the spine.
 * With `right`, the edges that go backward have class 0 and the other edges class 1. With `left`, the classes change places.
 * With `outer`, the first half of the forward edges has class 0, the backward edges class 1, and the other forward edges class 2.
 */
export function ruleLanes(rule: LaneRule, h: Highway, bundle: readonly string[]): string[] {
  if (rule.order === "plan") {
    const rank = new Map(h.lanes.map((e, i) => [e, i]));
    const at = new Map(bundle.map((e, i) => [e, i]));
    return [...bundle].sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity) || at.get(a)! - at.get(b)!);
  }
  const forward = new Map(h.members.map((m) => [m.edge, m.on < m.off]));
  const n = bundle.length;
  const half = Math.ceil(bundle.filter((e) => forward.get(e) !== false).length / 2);
  let seen = 0;
  const cls = new Map<string, number>();
  for (const e of bundle) {
    const fwd = forward.get(e) !== false;
    if (rule.side === "outer") cls.set(e, fwd ? (seen++ < half ? 0 : 2) : 1);
    else cls.set(e, fwd === (rule.side === "right") ? 1 : 0);
  }
  const w = Math.max(0, Math.min(1, rule.weight));
  const key = new Map(bundle.map((e, i) => [e, w * n * cls.get(e)! + i]));
  return [...bundle].sort((a, b) => key.get(a)! - key.get(b)!);
}

/**
 * The depth of the result of a follower. The value `routes` gives only the routes, and `lanes` adds the lane order of the runs.
 * The value `all` gives the full result of `follow`.
 */
export type FollowDepth = "routes" | "lanes" | "all";

/** The way of one edge that the follower keeps: the pieces of the spines that gave it, the route, and the work of the route. */
interface KeptRoute {
  /** For each piece, the number of its points and then their coordinates. An edge outside the plan has an empty list. */
  readonly pieces: readonly number[];
  readonly route: Route;
  /** The route with the field `through`, as `markThrough` gives it. */
  readonly marked: Route;
  readonly work: WorkCounts;
}

/** The lane order of one run that the follower keeps. The value `edges` is not there when fewer than two routes hold the points of the run. */
interface KeptRun {
  readonly edges?: readonly string[];
  readonly work: WorkCounts;
  /** The number of the last plan that used the run. */
  used: number;
}

/** The number of routes that a follower keeps for each edge. A search compares a new plan with its current plan, so a few routes are sufficient. */
const KEPT_ROUTES = 4;

/** A follower drops the lane order of a run that the last plans, up to this number, did not use. */
const KEPT_PLANS = 4;

/** This function tells if two lists hold the same numbers. The values 0 and -0 are different, so an equal list gives the same bytes. */
function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
}

/**
 * A follower routes the edges of one graph along many plans, and it keeps the routes between the plans.
 * An edge goes again through the corner graph only when the pieces of its spines change. The other edges keep their route object.
 * The lane order of a run stays when its points and the routes on it stay.
 *
 * Each result equals the result of `follow` for the same plan. The counters of `work.ts` also get the same counts, except `sight`.
 * For a kept route, the follower adds the counts of its first search. Thus a work budget stops at the same plan as with no kept routes.
 *
 * A follower for one plan keeps nothing. On a dense board, the kept pieces, orders and keys of one plan are more than 50 MB.
 */
export class Follower {
  readonly #graph: Graph;
  readonly #options: FollowOptions;
  readonly #keep: boolean;
  readonly #ways: WayFinder;
  readonly #edges: readonly { readonly edge: Edge; readonly s: Node; readonly t: Node }[];
  readonly #base: ReadonlyMap<string, readonly Point[]>;
  readonly #kept: KeptRoute[][];
  readonly #runs = new Map<string, KeptRun>();
  readonly #serials = new WeakMap<Route, number>();
  #serial = 0;
  #plans = 0;
  /** The number of the edges that the follower routed. An edge with a kept route does not count. */
  routed = 0;
  /** The number of the runs that the follower ordered. A run with a kept order does not count. */
  ordered = 0;

  /** This constructor makes the corner graph of the graph. The options are the options of `follow`. With `keep` false, the follower keeps no route and no order. */
  constructor(input: Graph, options: FollowOptions = {}, keep = true) {
    const graph = outerGraph(input);
    const byId = nodeIndex(graph);
    this.#graph = graph;
    this.#options = options;
    this.#keep = keep;
    this.#ways = new WayFinder(graph.nodes, options);
    this.#base = new Map((options.routes?.routes ?? []).map((r) => [r.edge, r.points]));
    this.#edges = graph.edges.flatMap((edge) => {
      const s = byId.get(edge.source.node);
      const t = byId.get(edge.target.node);
      return s && t ? [{ edge, s, t }] : [];
    });
    this.#kept = this.#edges.map(() => []);
  }

  /**
   * This method gives the result of `follow` for the plan. With the depth `routes`, the result has no runs, and no lane order counts its work.
   * With the depth `lanes`, the runs have no field `room`.
   */
  follow(plan: HighwayPlan, depth: FollowDepth = "all"): Result {
    WORK.route += this.#graph.nodes.length + this.#graph.edges.length;
    this.#plans++;
    const lines: Stops[] = plan.highways.map((h) => {
      const stops = new Map<number, Point>(h.spine.map((p, i) => [i, p]));
      for (const m of h.members) for (const at of [m.on, m.off]) if (!stops.has(at)) stops.set(at, pointAt(h.spine, at));
      return [...stops].sort((a, b) => a[0] - b[0]);
    });
    const trips = new Map<string, { h: number; m: HighwayMember }[]>();
    plan.highways.forEach((h, hi) => {
      for (const m of h.members) {
        const list = trips.get(m.edge);
        if (list) list.push({ h: hi, m });
        else trips.set(m.edge, [{ h: hi, m }]);
      }
    });
    for (const list of trips.values()) list.sort((a, b) => a.m.seq - b.m.seq || a.h - b.h);

    const routes: Route[] = [];
    const marked: Route[] = [];
    this.#edges.forEach(({ edge }, i) => {
      const kept = this.#route(i, (trips.get(edge.id) ?? []).map(({ h, m }) => slice(lines[h]!, m.on, m.off)));
      routes.push(kept.route);
      marked.push(kept.marked);
    });
    const note = joinNote(this.#ways);
    if (depth === "routes") return { routes: marked, ...note };
    const runs = this.#runsOf(plan, lines, routes);
    if (runs.length === 0) return { routes: marked, ...note };
    return { routes: marked, runs: depth === "all" ? withLaneRoom(runs, this.#ways.obstacles) : runs, ...note };
  }

  /** This method gives the route of an edge along its pieces. It keeps the route for the next plans. */
  #route(i: number, pieces: readonly (readonly Point[])[]): Pick<KeptRoute, "route" | "marked"> {
    if (!this.#keep) return this.#newRoute(i, pieces);
    const key: number[] = [];
    for (const piece of pieces) {
      key.push(piece.length);
      for (const p of piece) key.push(p.x, p.y);
    }
    const list = this.#kept[i]!;
    const at = list.findIndex((k) => sameNumbers(k.pieces, key));
    if (at >= 0) {
      const kept = list[at]!;
      if (at > 0) list.unshift(...list.splice(at, 1));
      addWork(kept.work);
      return kept;
    }
    const from = workCounts();
    const made = this.#newRoute(i, pieces);
    this.#serials.set(made.route, this.#serial++);
    const kept: KeptRoute = { pieces: key, ...made, work: workFrom(from) };
    list.unshift(kept);
    if (list.length > KEPT_ROUTES) list.pop();
    return kept;
  }

  /** This method makes the route of an edge along its pieces, with its marks. */
  #newRoute(i: number, pieces: readonly (readonly Point[])[]): Pick<KeptRoute, "route" | "marked"> {
    const { edge, s, t } = this.#edges[i]!;
    const route: Route = { edge: edge.id, points: this.#points(edge, s, t, pieces) };
    this.routed++;
    return { route, marked: markRoute(route, this.#ways.obstacles, (id) => id === s.id || id === t.id) };
  }

  /** This method gives the points of the route of an edge. With no piece, the edge is outside the plan. */
  #points(e: Edge, s: Node, t: Node, pieces: readonly (readonly Point[])[]): readonly Point[] {
    const ways = this.#ways;
    if (pieces.length === 0) {
      const known = this.#base.get(e.id);
      if (known) return known;
      const ps = placePlug(s, e.source, center(t.box));
      const pt = placePlug(t, e.target, center(s.box));
      return wayOfEnds(ways, s, e.source, t, e.target, ps, pt);
    }
    const out: Point[] = [];
    let at: Point | undefined;
    for (const piece of pieces) {
      const first = piece[0]!;
      if (at === undefined) {
        if (!plugAt(s, e.source, first)) {
          const ps = placePlug(s, e.source, first);
          out.push(...(ways.fromPlug(ps, first) ?? [ps.point, first]));
        }
      } else if (dist(at, first) > SAME) {
        const way = ways.corners.path(at, first);
        out.push(...(way ? ways.corners.pull(way) : [at, first]));
      }
      out.push(...piece);
      at = piece[piece.length - 1]!;
    }
    if (at !== undefined && !plugAt(t, e.target, at)) {
      const pt = placePlug(t, e.target, at);
      out.push(...(ways.toPlug(at, pt) ?? [at, pt.point]));
    }
    return dedupe(out);
  }

  /** This method gives the runs. A run is a stretch of a spine with the same two edges or more on it, up to the stop where the edges change. */
  #runsOf(plan: HighwayPlan, lines: readonly Stops[], routes: readonly Route[]): SharedRun[] {
    const routeOf = new Map(routes.map((r) => [r.edge, r]));
    // Many runs read the same routes in reverse, so each route gets one list for the plan.
    const reversed = new Map<Route, readonly Point[]>();
    const reverse = (route: Route): readonly Point[] => {
      let list = reversed.get(route);
      if (list === undefined) reversed.set(route, (list = reversePoints(route)));
      return list;
    };
    const runs: SharedRun[] = [];
    plan.highways.forEach((h, hi) => {
      const stops = lines[hi]!;
      const usersOf = (k: number): string[] =>
        h.members
          .filter((m) => routeOf.has(m.edge) && Math.min(m.on, m.off) <= stops[k]![0] && Math.max(m.on, m.off) >= stops[k + 1]![0])
          .map((m) => m.edge)
          .sort();
      let k = 0;
      while (k < stops.length - 1) {
        const users = usersOf(k);
        let end = k + 1;
        while (end < stops.length - 1 && usersOf(end).join("\u0000") === users.join("\u0000")) end++;
        const points = dedupe(stops.slice(k, end + 1).map(([, p]) => p));
        k = end;
        if (users.length < 2 || points.length < 2) continue;
        const edges = this.#laneOrder(
          points,
          users.map((id) => routeOf.get(id)!),
          reverse,
        );
        if (edges === undefined) continue;
        runs.push({ id: `r${runs.length}`, key: h.key, points, edges: plan.laneRule !== undefined ? ruleLanes(plan.laneRule, h, edges) : this.#keep ? [...edges] : edges });
      }
    });
    for (const [key, run] of this.#runs) if (run.used <= this.#plans - KEPT_PLANS) this.#runs.delete(key);
    return runs;
  }

  /** This method gives the lane order of the routes that hold the points of a run, or `undefined` when fewer than two routes hold them. It keeps the order for the next plans. */
  #laneOrder(points: readonly Point[], users: readonly Route[], reverse: (route: Route) => readonly Point[]): readonly string[] | undefined {
    if (!this.#keep) return this.#newOrder(points, users, reverse);
    const key = `${points.map((p) => `${p.x},${p.y}`).join(";")}|${users.map((r) => this.#serials.get(r)).join(",")}`;
    const kept = this.#runs.get(key);
    if (kept !== undefined) {
      kept.used = this.#plans;
      addWork(kept.work);
      return kept.edges;
    }
    const from = workCounts();
    const edges = this.#newOrder(points, users, reverse);
    this.#runs.set(key, { ...(edges === undefined ? {} : { edges }), work: workFrom(from), used: this.#plans });
    return edges;
  }

  /** This method makes the lane order of a run, or `undefined` when fewer than two routes hold its points. */
  #newOrder(points: readonly Point[], users: readonly Route[], reverse: (route: Route) => readonly Point[]): readonly string[] | undefined {
    const mine = users.filter((r) => holds(r.points, points));
    this.ordered++;
    return mine.length < 2 ? undefined : orderRoutes(points, mine, this.#options.laneOrder ?? "bundle", reverse);
  }
}

/**
 * This function routes the edges along a highway plan.
 *
 * An edge of a highway goes from its source plug to its merge point. Then it goes along the spine to its split point, and to its target plug.
 * The ramps go around the boxes through the corner graph (`WayFinder.fromPlug` and `WayFinder.toPlug`).
 * A spine point on the box of the node is the plug itself. When the end has a fixed plug, the point is at that plug.
 *
 * An edge on several highways takes them in the order of `seq`.
 * A way through the corner graph goes from each split point to the next merge point.
 * An edge outside the plan keeps its route from `options.routes`, or goes as in the router `corners`.
 *
 * The result has a shared run for each stretch of a spine where the same two edges or more go. Each run holds the points of its routes in a row.
 * A plan with a lane rule gives each run the order of `ruleLanes`. The same graph, plan and options give the same result.
 */
export function follow(input: Graph, plan: HighwayPlan, options: FollowOptions = {}): Result {
  return new Follower(input, options, false).follow(plan);
}
