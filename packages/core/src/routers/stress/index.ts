/**
 * The router strategy `stress` (RULE-008): stress majorization of the bends of `shared`.
 */
import { inflate, segmentHitsBox, type Point } from "../../geom.ts";
import { Grid } from "../../grid.ts";
import { nodeIndex, outerGraph, type Graph, type Node, type Result, type Route } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { keepRules, simplify } from "../physics.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";

/** The options of the router `stress`. */
export interface StressOptions {
  /** The number of passes over the bends. The value 0 keeps the routes of `shared`. The default is 20. */
  readonly passes: number;
  /** The exponent of the target distance in the weight of a pair, from -2 to 0. With -2, a short leg counts more than a long leg. The default is -2. */
  readonly exponent: number;
  /** The distance in units of the board that two bends keep, if the other terms let them. The value 0 turns the term off. The default is 4. */
  readonly gap: number;
  /** The distance in units of the board from a moved leg to each box. A leg that starts nearer to a box can stay there. The default is 2. */
  readonly clearance: number;
}

/** The default options of the router `stress`. */
export const STRESS_DEFAULTS: Readonly<StressOptions> = Object.freeze({ passes: 20, exponent: -2, gap: 4, clearance: 2 });

/** The declarations of the options of the router `stress` (RULE-008). */
export const STRESS_SCHEMA: OptionSchema<StressOptions> = {
  passes: { type: "integer", min: 0, max: 100, step: 5, marks: [10, 20, 50], default: 20, describe: "The number of passes over the bends." },
  exponent: { type: "number", min: -2, max: 0, step: 0.5, marks: [-2, -1, 0], default: -2, describe: "The exponent of the target distance in the weight of a pair." },
  gap: { type: "number", min: 0, max: 16, step: 1, marks: [0, 4, 8], default: 4, describe: "The distance that two bends keep, if the other terms let them." },
  clearance: { type: "number", min: 0, max: 16, step: 1, marks: [0, 2, 4], default: 2, describe: "The distance from a moved leg to each box." },
};

/**
 * The target distances, as a share of the distances on the straight line between the two ends. A share below 1 keeps the route taut.
 * With the share 1, the stress of a nearly straight route is almost flat, and the bends stop far from the line.
 */
const TAUT = 0.75;

/** The largest move of a bend in one pass, in units of the board. The search for near bends of a pass uses it. */
const REACH = 8;

/** The number of times that a refused move becomes half as long. */
const HALVES = 3;

/** The depth in a box up to which a leg does not go through it, as in the rule `no-pass-through` of `checkProperties`. */
const TOLERANCE = 0.5;

/** The largest distance in units of the board between a bend of a route and the polyline that the router gives. */
const SIMPLIFY = 0.25;

/** A pair of the stress model: the index of the other vertex, the target distance and the weight. */
interface Pair {
  readonly to: number;
  readonly distance: number;
  weight: number;
}

/** A leg from a bend to its neighbor on a route. `own` has the nodes that are an end of each edge on the leg. */
interface Leg {
  readonly to: number;
  own: Set<Node>;
}

/** A vertex of the stress model. An end of a route does not move. */
interface Vertex {
  x: number;
  y: number;
  readonly free: boolean;
  readonly pairs: Map<string, Pair>;
  readonly legs: Map<number, Leg>;
}

/** The stress model of some routes: its vertices, and the indices of the vertices of each route. */
interface Model {
  readonly vertices: readonly Vertex[];
  readonly routes: readonly (readonly number[])[];
}

/** This function gives `target^exponent`. The whole exponents use no `Math.pow`, so their weights are the same in each engine. */
const weightOf = (target: number, exponent: number): number =>
  exponent === -2 ? 1 / (target * target) : exponent === -1 ? 1 / target : exponent === 0 ? 1 : target ** exponent;

const distance = (a: Point, b: Point): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** This function makes the stress model. The bends of all routes at one point are one vertex, so a shared way stays shared. */
function modelOf(graph: Graph, start: readonly Route[], exponent: number): Model {
  const byId = nodeIndex(graph);
  const ends = new Map(graph.edges.map((e) => [e.id, new Set([byId.get(e.source.node), byId.get(e.target.node)].filter((n) => n !== undefined))] as const));
  const vertices: Vertex[] = [];
  const known = new Map<string, number>();
  const vertexOf = (p: Point, free: boolean): number => {
    const key = `${free} ${p.x} ${p.y}`;
    let i = known.get(key);
    if (i === undefined) {
      known.set(key, (i = vertices.length));
      vertices.push({ x: p.x, y: p.y, free, pairs: new Map(), legs: new Map() });
    }
    return i;
  };
  const pair = (a: number, b: number, target: number): void => {
    if (a === b || !(target > 1e-9)) return;
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const key = `${to} ${target}`;
      const old = vertices[from]!.pairs.get(key);
      const weight = weightOf(target, exponent);
      if (old) old.weight += weight;
      else vertices[from]!.pairs.set(key, { to, distance: target, weight });
    }
  };
  const leg = (from: number, to: number, own: ReadonlySet<Node>): void => {
    const old = vertices[from]!.legs.get(to);
    if (old) old.own = new Set([...old.own].filter((n) => own.has(n)));
    else vertices[from]!.legs.set(to, { to, own: new Set(own) });
  };
  const routes = start.map(({ edge, points }) => {
    const ids = points.map((p, i) => vertexOf(p, i > 0 && i < points.length - 1));
    const own = ends.get(edge) ?? new Set<Node>();
    const legs = points.slice(1).map((p, i) => distance(points[i]!, p));
    const total = legs.reduce((s, l) => s + l, 0);
    // The targets are parts of the straight line between the two ends. Thus a route with no box in its way becomes straight.
    const scale = total > 0 ? TAUT * distance(points[0]!, points[points.length - 1]!) / total : 0;
    for (let i = 1; i < ids.length; i++) {
      pair(ids[i - 1]!, ids[i]!, scale * legs[i - 1]!);
      if (i > 1) pair(ids[i - 2]!, ids[i]!, scale * (legs[i - 2]! + legs[i - 1]!));
      leg(ids[i - 1]!, ids[i]!, own);
      leg(ids[i]!, ids[i - 1]!, own);
    }
    return ids;
  });
  return { vertices, routes };
}

/** The result of `stressBends`: the routes, and the stress of the model before the first pass and after each pass. */
export interface StressResult {
  readonly routes: readonly Route[];
  readonly stress: readonly number[];
}

/**
 * This function moves the bends of the routes `start` by stress majorization (RULE-008). The ends of the routes stay.
 * The stress is the sum of `weight * (distance - target)^2` over pairs of bends. The two bends of a pair are one or two legs apart on a route.
 * The target of a pair is 0.75 of its distance on the straight line between the two ends of the route. Its weight is `target^exponent`.
 * A target below the straight distance keeps the route taut.
 * Two bends nearer than `gap` also have a pair with the target `gap`.
 *
 * Each pass moves each bend to the least value of its majorant. The function refuses a move that brings a leg too near to a box, or that raises the stress.
 * A refused move becomes half as long, up to 3 times. So no pass raises the stress, and no moved leg goes through a box.
 * The order of the bends is their order on the board, so the order of the edges does not change the result.
 */
export function stressBends(graph: Graph, start: readonly Route[], options: Partial<StressOptions> = {}): StressResult {
  const { passes, exponent, gap, clearance } = { ...STRESS_DEFAULTS, ...options };
  const { vertices, routes } = modelOf(graph, start, exponent);
  const free = vertices.flatMap((v, i) => (v.free ? [i] : [])).sort((a, b) => vertices[a]!.x - vertices[b]!.x || vertices[a]!.y - vertices[b]!.y);
  const boxes = new Grid<Node>(180);
  for (const n of graph.nodes) boxes.add(n, n.box);

  /** This function tells if a box is nearer to the leg from `q` to `p` than to the leg from `q` to `old`. */
  const blocked = (old: Point, p: Point, q: Point, own: ReadonlySet<Node>): boolean =>
    boxes.someSegment(p, q, clearance, (n) => {
      if (own.has(n)) return false;
      const near = inflate(n.box, clearance);
      if (!segmentHitsBox(p, q, near)) return false;
      const core = inflate(n.box, -TOLERANCE);
      return !segmentHitsBox(old, q, near) || (segmentHitsBox(p, q, core) && !segmentHitsBox(old, q, core));
    });

  const gapWeight = gap > 0 ? weightOf(gap, exponent) : 0;
  /** This function gives the part of the stress that the vertex `v` has at the place `p`. */
  const stressAt = (v: Vertex, p: Point, near: readonly number[]): number => {
    let sum = 0;
    for (const t of v.pairs.values()) sum += t.weight * (distance(p, vertices[t.to]!) - t.distance) ** 2;
    for (const i of near) sum += gapWeight * Math.max(0, gap - distance(p, vertices[i]!)) ** 2;
    return sum;
  };
  /** This function gives the place of the least value of the majorant of `v`: the mean of the places that its pairs ask for. */
  const target = (v: Vertex, near: readonly number[]): Point => {
    let [x, y, sum] = [0, 0, 0];
    const add = (q: Point, wanted: number, weight: number): void => {
      const d = distance(v, q);
      const k = d > 1e-9 ? wanted / d : 0;
      x += weight * (q.x + k * (v.x - q.x));
      y += weight * (q.y + k * (v.y - q.y));
      sum += weight;
    };
    for (const t of v.pairs.values()) add(vertices[t.to]!, t.distance, t.weight);
    for (const i of near) if (distance(v, vertices[i]!) < gap) add(vertices[i]!, gap, gapWeight);
    return sum > 0 ? { x: x / sum, y: y / sum } : v;
  };

  /** This function gives the free vertices that can come nearer than `gap` to each free vertex in one pass. */
  const nearOf = (): Map<number, readonly number[]> => {
    const out = new Map<number, readonly number[]>();
    if (gap <= 0) return out;
    const reach = gap + 2 * REACH;
    const grid = new Grid<number>(reach);
    for (const i of free) grid.add(i, { x: vertices[i]!.x, y: vertices[i]!.y, w: 0, h: 0 });
    for (const i of free) {
      const v = vertices[i]!;
      const near: number[] = [];
      grid.query({ x: v.x - reach, y: v.y - reach, w: 2 * reach, h: 2 * reach }, (j) => {
        if (j !== i && distance(v, vertices[j]!) < reach) near.push(j);
      });
      out.set(i, near.sort((a, b) => a - b));
    }
    return out;
  };
  /** This function gives the stress of the model. Each pair counts one time. */
  const total = (near: ReadonlyMap<number, readonly number[]>): number => {
    let sum = 0;
    vertices.forEach((v, i) => {
      for (const t of v.pairs.values()) if (t.to > i) sum += t.weight * (distance(v, vertices[t.to]!) - t.distance) ** 2;
      for (const j of near.get(i) ?? []) if (j > i) sum += gapWeight * Math.max(0, gap - distance(v, vertices[j]!)) ** 2;
    });
    return sum;
  };

  const stress = [total(nearOf())];
  for (let pass = 0; pass < passes; pass++) {
    const near = nearOf();
    let moved = false;
    for (const i of free) {
      const v = vertices[i]!;
      const list = near.get(i) ?? [];
      const to = target(v, list);
      const far = distance(v, to);
      if (far < 1e-3) continue;
      const before = stressAt(v, v, list);
      let share = Math.min(1, REACH / far);
      for (let h = 0; h <= HALVES; h++, share /= 2) {
        const p = { x: v.x + share * (to.x - v.x), y: v.y + share * (to.y - v.y) };
        if (stressAt(v, p, list) > before) continue;
        if ([...v.legs.values()].some((l) => blocked(v, p, vertices[l.to]!, l.own))) continue;
        v.x = p.x;
        v.y = p.y;
        moved = true;
        break;
      }
    }
    stress.push(total(nearOf()));
    if (!moved) break;
  }
  return { routes: start.map((r, k) => ({ edge: r.edge, points: routes[k]!.map((i) => ({ x: vertices[i]!.x, y: vertices[i]!.y })) })), stress };
}

/** The base router of `stress`: `shared` with the rule `byCollection`. */
const BASE = sharedRouter({ name: "shared", rule: byCollection });

/**
 * The router strategy `stress` (RULE-008). It is not a built-in router, so the benchmark and the default routes stay the same.
 * It routes with `shared`, and then `stressBends` moves the bends. `keepRules` gives an edge its route of `shared` when the new route breaks a hard rule.
 */
export const stressStrategy: Strategy<"router", StressOptions> = defineStrategy({
  step: "router",
  name: "stress",
  describe: "Stress majorization of the bends of `shared` (RULE-008). Each route pulls toward its straight line, the bends keep a gap, and no leg goes through a box.",
  defaults: { ...STRESS_DEFAULTS },
  schema: STRESS_SCHEMA,
  maxNodes: 10_000,
  run: (input: Graph, o: Readonly<StressOptions>): Result => {
    const graph = outerGraph(input);
    const base = BASE.route(graph).routes;
    const own = stressBends(graph, base, o).routes.map((r) => ({ edge: r.edge, points: simplify(r.points, SIMPLIFY) }));
    return { routes: keepRules(graph, own, base).routes };
  },
});
