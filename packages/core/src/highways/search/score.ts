import { segmentsCross } from "@mark1russell7/layout-contract";
import { EXACT_CROSSINGS, nodePick } from "../../bench/measures/sample.ts";
import { quantile } from "../../bench/measures/stats.ts";
import { countCrossings, routePairCrossings, segmentContact, SharedRunRule } from "../../bench/quality.ts";
import { PAIR_BASE, PairIds } from "../../bench/pair-ids.ts";
import { dist, polylineLength, turns, type Point } from "../../geom.ts";
import { Grid } from "../../grid.ts";
import type { Graph, Route } from "../../model.ts";
import { WORK } from "../../work.ts";
import type { SearchOptions } from "./index.ts";

/** The measures of the routes of one plan that the score of `search` reads. */
export interface ScoreParts {
  /** The share of the ink that the routes save (B1). */
  readonly ink: number;
  /** The 0.95 quantile of the stretch against the first routes (B3). */
  readonly stretch: number;
  /** The ambiguity (B4), or 0 when its weight is 0. */
  readonly ambiguity: number;
  /** The largest merge angle (B6), divided by 180 degrees, or 0 when its weight is 0. */
  readonly angle: number;
  /** The crossings (R1), divided by the number of routes, or 0 when their weight is 0. */
  readonly cross: number;
  /** The mean total turn (R4), or 0 when its weight is 0. */
  readonly turn: number;
}

/** This function gives the score of the measures of a plan, with the weights of the options. Higher is better. */
export function scoreOfParts(p: ScoreParts, o: Readonly<SearchOptions>): number {
  const score = o.inkWeight * p.ink - o.stretchWeight * p.stretch - o.ambiguityWeight * p.ambiguity - o.angleWeight * p.angle - (o.crossingWeight ?? 0) * p.cross;
  // The turn term changes the score only when it is on. Thus the score of each other set of options does not change.
  const turnWeight = o.turnWeight ?? 0;
  return turnWeight > 0 ? score - turnWeight * p.turn : score;
}

/** The values of one route that do not depend on the other routes. */
interface RouteFacts {
  /** The number of the points of the route. */
  readonly points: number;
  readonly length: number;
  /** The length divided by the length of the first route. The value is `undefined` when the edge does not count in B3. */
  readonly stretch: number | undefined;
  /** The total turn, in half turns. The value is 0 when the score does not read it. */
  readonly turn: number;
  /** The number of the drawn segment of each leg, in the order of the points. A leg shorter than the grain of `segmentKey` has no entry. */
  readonly ids: Int32Array;
  /** The length of the leg of each entry of `ids`. */
  readonly lengths: Float64Array;
  /** The turn from the entry before to this entry, in degrees. */
  readonly angles: Float64Array;
  /** The number of the leg with its exact points, for the count of the crossings. The list is empty when the score does not read it. */
  readonly drawn: Int32Array;
  /** The distinct values of `ids`. */
  readonly own: readonly number[];
}

/** This function gives an array with room for `size` values, with the values of `from`. The other values are 0. */
function roomFor(from: Int32Array, size: number): Int32Array {
  if (from.length >= size) return from;
  const to = new Int32Array(Math.max(size, 2 * from.length));
  to.set(from);
  return to;
}

/**
 * A score keeper gives the score of the routes of many plans, and it calculates again only the parts that the changed routes touch.
 * The routes come from a `Follower`, so a route that did not change is the same object. Each plan has the same edges in the same order.
 *
 * - Each route keeps its length, its stretch, its turns and the numbers of its drawn segments.
 * - A drawn segment keeps the set of its edges. The ambiguity counts again only the nodes at the segments with a change.
 * - The count of the crossings loses the pairs of the removed segments and gets the pairs of the new segments.
 *   A pair with an end of one segment on the other stays in a list, and the routes of each plan decide it by the rule of a shared run.
 * - With `crossingCount` `pairs`, the count reads the routes of each plan again.
 *
 * Each sum adds the same numbers in the same order as the full measures, so each score has the same bits as `searchScore`.
 * The counter `score` of `work.ts` also gets the same count.
 */
export class ScoreKeeper {
  readonly #o: Readonly<SearchOptions>;
  readonly #firstLength: number;
  readonly #first = new Map<string, number>();
  readonly #facts = new WeakMap<Route, RouteFacts>();
  readonly #grain = new PairIds();
  readonly #exact = new PairIds();
  /** The number of each drawn segment, by the numbers of its two rounded points. */
  readonly #segments = new Map<number, number>();
  /** The numbers of the edges on each drawn segment. */
  readonly #users: Set<number>[] = [];
  /** The number of the set of the edges on each drawn segment. Two segments with two edges or more have the same number only when they have the same edges. */
  #set: Int32Array = new Int32Array(1024);
  readonly #sets = new Map<string, number>();
  /** The numbers of the last plan that touched and painted each drawn segment. */
  #touched: Int32Array = new Int32Array(1024);
  #painted: Int32Array = new Int32Array(1024);
  #plan = 0;
  #before: RouteFacts[] = [];
  /** The sum of the sizes of the sets of `#users`. */
  #uses = 0;

  // The ambiguity.
  readonly #ends: (readonly [number, number] | undefined)[] = [];
  readonly #incident: number[][];
  readonly #adjacent: number[][];
  /** The number of times that the ambiguity examines each node: 1, or the count of the node in the sample. */
  readonly #times: Int32Array;
  /** The distinct end nodes of the edges on each drawn segment. */
  readonly #nodesOf: (readonly number[])[] = [];
  readonly #near: Int32Array;
  readonly #wrong: Int32Array;
  readonly #visits: Float64Array;
  readonly #nearStamp: Int32Array;
  readonly #linkStamp: Int32Array;
  #keyStamp: Int32Array = new Int32Array(1024);
  #stamp = 0;
  #all = 0;
  #wrongAll = 0;
  #visitAll = 0;

  // The crossings.
  readonly #drawnIds = new Map<number, number>();
  readonly #drawn: (readonly [Point, Point])[] = [];
  #grid: Grid<number> | undefined;
  #inGrid: Set<number> = new Set();
  #alive: Set<number> = new Set();
  /** The crossings of the pairs of live segments with no end on each other. */
  #crossings = 0;
  /** The pairs of live segments with an end of one on the other. The routes of each plan decide them. */
  #contacts = new Map<number, readonly [number, number]>();

  /** The number of the nodes that the ambiguity counted. A full count of each plan examines each node. */
  counted = 0;
  /** The number of the segments that the count of the crossings compared with the others. */
  compared = 0;

  /** This constructor takes the graph, the first routes, their total length and the options of the search. */
  constructor(graph: Graph, first: readonly Route[], firstLength: number, o: Readonly<SearchOptions>) {
    this.#o = o;
    this.#firstLength = firstLength;
    for (const r of first) this.#first.set(r.edge, polylineLength(r.points));
    const n = graph.nodes.length;
    const index = new Map(graph.nodes.map((v, i) => [v.id, i] as const));
    const ends = new Map<string, readonly [number, number]>();
    this.#incident = Array.from({ length: n }, () => []);
    this.#adjacent = Array.from({ length: n }, () => []);
    for (const e of graph.edges) {
      const s = index.get(e.source.node);
      const t = index.get(e.target.node);
      if (s === undefined || t === undefined) continue;
      ends.set(e.id, [s, t]);
      this.#adjacent[s]!.push(t);
      this.#adjacent[t]!.push(s);
    }
    first.forEach((r, i) => {
      const end = ends.get(r.edge);
      this.#ends.push(end);
      if (end === undefined) return;
      this.#incident[end[0]]!.push(i);
      this.#incident[end[1]]!.push(i);
    });
    this.#times = new Int32Array(n);
    for (const v of nodePick(n)) this.#times[v]!++;
    this.#near = new Int32Array(n);
    this.#wrong = new Int32Array(n);
    this.#visits = new Float64Array(n);
    this.#nearStamp = new Int32Array(n);
    this.#linkStamp = new Int32Array(n);
  }

  /** This method gives the score of the routes of a plan. The value equals `searchScore` for the same routes. */
  score(routes: readonly Route[]): number {
    const o = this.#o;
    this.#plan++;
    const facts = routes.map((r) => this.#factsOf(r));
    this.#change(facts);
    let points = 0;
    let total = 0;
    let turn = 0;
    const st: number[] = [];
    for (const f of facts) {
      points += f.points;
      total += f.length;
      turn += f.turn;
      if (f.stretch !== undefined) st.push(f.stretch);
    }
    const crossing = (o.crossingWeight ?? 0) > 0;
    const pairs = crossing && o.crossingCount === "pairs";
    const painted: number[] | undefined = crossing && !pairs ? [] : undefined;
    const ink = this.#ink(facts, painted);
    const length = o.inkBase === "first" ? this.#firstLength : total;
    const saved = length <= 0 ? 0 : o.inkBase === "first" ? 1 - ink / length : Math.max(0, 1 - ink / length);
    WORK.score += 2 * points;
    let ambiguity = 0;
    if (o.ambiguityWeight > 0) {
      facts.forEach((f, i) => {
        if (this.#ends[i] !== undefined) WORK.score += f.points;
      });
      WORK.score += this.#visitAll;
      ambiguity = this.#all ? this.#wrongAll / this.#all : 0;
    }
    let angle = 0;
    if (o.angleWeight > 0) {
      WORK.score += 2 * points + this.#uses;
      angle = this.#angle(facts) / 180;
    }
    return scoreOfParts(
      {
        ink: saved,
        stretch: st.length === 0 ? 1 : quantile(st, 0.95),
        ambiguity,
        angle,
        cross: !crossing ? 0 : (painted === undefined ? routePairCrossings(routes).pairs : this.#cross(painted, routes)) / Math.max(1, routes.length),
        turn: routes.length ? turn / routes.length : 0,
      },
      o,
    );
  }

  /** This method gives the values of a route. It calculates them one time for each route object. */
  #factsOf(route: Route): RouteFacts {
    const known = this.#facts.get(route);
    if (known !== undefined) return known;
    const p = route.points;
    const crossing = (this.#o.crossingWeight ?? 0) > 0;
    const ids: number[] = [];
    const lengths: number[] = [];
    const angles: number[] = [];
    const drawn: number[] = [];
    let ka = p.length > 0 ? this.#grain.id(Math.round(p[0]!.x * 8), Math.round(p[0]!.y * 8)) : 0;
    let prev = -1;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1]!, p[i]!];
      const kb = this.#grain.id(Math.round(b.x * 8), Math.round(b.y * 8));
      const from = ka;
      ka = kb;
      if (from === kb) continue;
      ids.push(this.#segment(from < kb ? from * PAIR_BASE + kb : kb * PAIR_BASE + from));
      lengths.push(dist(a, b));
      if (prev < 0) angles.push(0);
      else {
        const ux = p[prev]!.x - p[prev - 1]!.x;
        const uy = p[prev]!.y - p[prev - 1]!.y;
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        angles.push((Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180) / Math.PI);
      }
      prev = i;
      if (crossing) drawn.push(this.#drawnId(a, b));
    }
    const base = this.#first.get(route.edge);
    const length = polylineLength(p);
    let turn = 0;
    if ((this.#o.turnWeight ?? 0) > 0) for (const phi of turns(p)) turn += Math.abs(phi);
    const facts: RouteFacts = {
      points: p.length,
      length,
      stretch: base === undefined || base <= 1 || p.length < 2 ? undefined : length / base,
      turn: turn / Math.PI,
      ids: Int32Array.from(ids),
      lengths: Float64Array.from(lengths),
      angles: Float64Array.from(angles),
      drawn: Int32Array.from(drawn),
      own: [...new Set(ids)],
    };
    this.#facts.set(route, facts);
    return facts;
  }

  /** This method gives the number of a drawn segment, by the key of its two rounded points. */
  #segment(key: number): number {
    let id = this.#segments.get(key);
    if (id === undefined) {
      id = this.#users.length;
      this.#segments.set(key, id);
      this.#users.push(new Set());
      this.#nodesOf.push([]);
      this.#set = roomFor(this.#set, id + 1);
      this.#touched = roomFor(this.#touched, id + 1);
      this.#painted = roomFor(this.#painted, id + 1);
      this.#keyStamp = roomFor(this.#keyStamp, id + 1);
    }
    return id;
  }

  /** This method gives the number of a leg with its exact points and its direction. */
  #drawnId(a: Point, b: Point): number {
    const key = this.#exact.id(a.x, a.y) * PAIR_BASE + this.#exact.id(b.x, b.y);
    let id = this.#drawnIds.get(key);
    if (id === undefined) {
      id = this.#drawn.length;
      this.#drawnIds.set(key, id);
      this.#drawn.push([a, b]);
    }
    return id;
  }

  /** This method moves the state from the routes of the plan before to the routes of this plan. */
  #change(facts: RouteFacts[]): void {
    const touched: number[] = [];
    const nodes = new Set<number>();
    facts.forEach((f, i) => {
      const old = this.#before[i];
      if (old === f) return;
      for (const id of old?.own ?? []) {
        this.#users[id]!.delete(i);
        this.#touch(id, touched);
      }
      for (const id of f.own) {
        this.#users[id]!.add(i);
        this.#touch(id, touched);
      }
      this.#uses += f.own.length - (old?.own.length ?? 0);
      for (const v of this.#ends[i] ?? []) nodes.add(v);
    });
    this.#before = facts;
    for (const id of touched) {
      const users = this.#users[id]!;
      if (this.#o.angleWeight > 0) this.#set[id] = this.#setOf(users);
      if (this.#o.ambiguityWeight > 0) this.#renew(id, users, nodes);
    }
    if (this.#o.ambiguityWeight > 0) for (const v of nodes) this.#count(v);
  }

  #touch(id: number, touched: number[]): void {
    if (this.#touched[id] === this.#plan) return;
    this.#touched[id] = this.#plan;
    touched.push(id);
  }

  /** This method gives the number of a set of edges. A set of fewer than two edges gets 0, because a run has two edges or more. */
  #setOf(users: ReadonlySet<number>): number {
    if (users.size < 2) return 0;
    const key = [...users].sort((a, b) => a - b).join(",");
    let id = this.#sets.get(key);
    if (id === undefined) this.#sets.set(key, (id = this.#sets.size + 1));
    return id;
  }

  /** This method makes the end nodes of the edges of a segment again. When the nodes change, it adds the nodes from before and after the change to `nodes`. */
  #renew(id: number, users: ReadonlySet<number>, nodes: Set<number>): void {
    const before = this.#nodesOf[id]!;
    const after = new Set<number>();
    for (const e of users) for (const v of this.#ends[e] ?? []) after.add(v);
    if (after.size === before.length && before.every((v) => after.has(v))) return;
    for (const v of before) nodes.add(v);
    for (const v of after) nodes.add(v);
    this.#nodesOf[id] = [...after];
  }

  /** This method counts the near nodes and the false neighbours of one node again. The steps are the steps of `ambiguity` for the node. */
  #count(v: number): void {
    const times = this.#times[v]!;
    if (times === 0) return;
    this.counted++;
    const step = ++this.#stamp;
    const near = this.#nearStamp;
    const link = this.#linkStamp;
    const keys = this.#keyStamp;
    let all = 0;
    let wrong = 0;
    let visits = 0;
    for (const w of this.#adjacent[v]!) link[w] = step;
    near[v] = step;
    for (const e of this.#incident[v]!)
      for (const k of this.#before[e]!.own) {
        if (keys[k] === step) continue;
        keys[k] = step;
        const list = this.#nodesOf[k]!;
        visits += list.length;
        for (const w of list) {
          if (near[w] === step) continue;
          near[w] = step;
          all++;
          if (link[w] !== step) wrong++;
        }
      }
    this.#all += times * (all - this.#near[v]!);
    this.#wrongAll += times * (wrong - this.#wrong[v]!);
    this.#visitAll += times * (visits - this.#visits[v]!);
    this.#near[v] = all;
    this.#wrong[v] = wrong;
    this.#visits[v] = visits;
  }

  /** This method gives the length of the drawn segments, in the order of `drawnSegments`. It adds the exact leg of each segment to `painted`. */
  #ink(facts: readonly RouteFacts[], painted: number[] | undefined): number {
    const seen = this.#painted;
    const plan = this.#plan;
    let ink = 0;
    for (const { ids, lengths, drawn } of facts) {
      for (let j = 0; j < ids.length; j++) {
        const id = ids[j]!;
        if (seen[id] === plan) continue;
        seen[id] = plan;
        ink += lengths[j]!;
        painted?.push(drawn[j]!);
      }
    }
    return ink;
  }

  /** This method gives the largest merge angle, as `mergeAngle` does. Two legs with one edge each make no run, so their equal set number 0 does no harm. */
  #angle(facts: readonly RouteFacts[]): number {
    const set = this.#set;
    let max = 0;
    for (const { ids, angles } of facts) for (let j = 1; j < ids.length; j++) if (angles[j]! > max && set[ids[j - 1]!] !== set[ids[j]!]) max = angles[j]!;
    return max;
  }

  /** This method gives the number of the crossings of the painted segments, as `countCrossings` does with the routes. */
  #cross(painted: readonly number[], routes: readonly Route[]): number {
    const drawn = this.#drawn;
    if (painted.length > EXACT_CROSSINGS) {
      // Above this size, the count can be a sample. A sample depends on the order of all segments, so no part of it stays.
      this.#clear();
      return countCrossings(painted.map((id) => drawn[id]!), { routes })[0];
    }
    if (this.#inGrid.size > 2 * painted.length + 64) this.#clear();
    if (this.#grid === undefined) {
      const mean = painted.reduce((s, id) => s + dist(...drawn[id]!), 0) / Math.max(1, painted.length);
      this.#grid = new Grid(Math.max(20, mean));
    }
    const grid = this.#grid;
    const next = new Set(painted);
    for (const id of this.#alive) {
      if (next.has(id)) continue;
      this.#alive.delete(id);
      this.#crossings -= this.#crossingsOf(id, grid, false);
    }
    for (const id of painted) {
      if (this.#alive.has(id)) continue;
      this.#crossings += this.#crossingsOf(id, grid, true);
      this.#alive.add(id);
      if (!this.#inGrid.has(id)) grid.addSegment(id, ...drawn[id]!);
      this.#inGrid.add(id);
    }
    let crossings = this.#crossings;
    if (this.#contacts.size === 0) return crossings;
    const runs = new SharedRunRule(routes);
    for (const [i, j] of this.#contacts.values()) {
      const [a, b] = drawn[i]!;
      const [c, d] = drawn[j]!;
      if (!runs.add(a, b, c, d) && segmentsCross(a, b, c, d)) crossings++;
    }
    runs.visit(() => crossings++);
    return crossings;
  }

  #clear(): void {
    this.#grid = undefined;
    this.#inGrid = new Set();
    this.#alive = new Set();
    this.#crossings = 0;
    this.#contacts = new Map();
  }

  /**
   * This method gives the number of the live segments that cross one segment, without the contacts.
   * With `added`, it puts each contact in the list. Otherwise it takes each contact out of the list.
   */
  #crossingsOf(id: number, grid: Grid<number>, added: boolean): number {
    this.compared++;
    const [a, b] = this.#drawn[id]!;
    let count = 0;
    grid.querySegment(a, b, 0, (j) => {
      if (j === id || !this.#alive.has(j)) return;
      const [c, d] = this.#drawn[j]!;
      const contact = segmentContact(a, b, c, d);
      if (contact === "vertex") return;
      if (contact === "touch") {
        const key = Math.min(id, j) * PAIR_BASE + Math.max(id, j);
        if (added) this.#contacts.set(key, [id, j]);
        else this.#contacts.delete(key);
      } else if (segmentsCross(a, b, c, d)) count++;
    });
    return count;
  }
}
