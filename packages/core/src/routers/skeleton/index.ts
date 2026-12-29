/**
 * The router strategy `skeleton` (RULE-059): the bends of `shared` move to the skeleton of the free space, the middle line between the boxes.
 */
import type { Box, Point } from "../../geom.ts";
import { nodeGrid } from "../../grid.ts";
import { outerGraph, type Graph, type Result, type Route } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { bendsOf, freeBends, legGuard, routesOf } from "../bends.ts";
import { keepRules, simplify } from "../physics.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";

/** The options of the router `skeleton`. */
export interface SkeletonOptions {
  /** The largest move of a bend, in units of the board. A bend whose nearest box is farther than this value also stays. The default is 48. */
  readonly reach: number;
  /** The share of the way to the skeleton, from 0 to 1. The value 0 keeps the routes of `shared`. The default is 1. */
  readonly share: number;
  /** The distance in units of the board from a moved leg to each box. A leg that starts nearer to a box can stay there. The default is 2. */
  readonly clearance: number;
  /** The work limit: the largest number of moves that the function tries, over all bends. The default is 100,000. */
  readonly moves: number;
}

/** The default options of the router `skeleton`. */
export const SKELETON_DEFAULTS: Readonly<SkeletonOptions> = Object.freeze({ reach: 48, share: 1, clearance: 2, moves: 100_000 });

/** The declarations of the options of the router `skeleton` (RULE-059). */
export const SKELETON_SCHEMA: OptionSchema<SkeletonOptions> = {
  reach: { type: "number", min: 0, max: 128, step: 4, marks: [16, 48, 96], default: 48, describe: "The largest move of a bend. A bend with no second box in this reach stays." },
  share: { type: "number", min: 0, max: 1, step: 0.1, marks: [0, 0.5, 1], default: 1, describe: "The share of the way to the skeleton." },
  clearance: { type: "number", min: 0, max: 16, step: 1, marks: [0, 2, 8], default: 2, describe: "The distance from a moved leg to each box." },
  moves: { type: "integer", min: 0, max: 10_000_000, step: 1000, marks: [10_000, 100_000], default: 100_000, describe: "The largest number of moves that the function tries." },
};

/** The number of times that a refused move becomes half as long. */
const HALVES = 3;

/** The number of the steps of the bisection. The place is then exact to `reach / 2^30`. */
const STEPS = 30;

/** The shortest move, in units of the board. */
const NEAR = 1e-3;

/** The largest distance in units of the board between a bend of a route and the polyline that the router gives. */
const SIMPLIFY = 0.25;

/** This function gives the point of the box `b` that is nearest to `p`. */
const nearestIn = (b: Box, p: Point): Point => ({ x: Math.max(b.x, Math.min(b.x + b.w, p.x)), y: Math.max(b.y, Math.min(b.y + b.h, p.y)) });

/** This function gives the distance from `p` to the box `b`. A point in the box has the distance 0. */
function distanceTo(b: Box, p: Point): number {
  const q = nearestIn(b, p);
  return Math.sqrt((p.x - q.x) ** 2 + (p.y - q.y) ** 2);
}

/**
 * This function gives the point of the skeleton that `p` moves to: straight away from its nearest box, until a second box is equally near.
 * The distance to the nearest box grows by the length of the move, and no distance to another box grows faster. Thus a bisection finds the first such point.
 * The function gives `undefined` when `p` touches a box, when its nearest box is farther than `reach`, and when the move is longer than `reach`.
 */
export function skeletonPoint(boxes: readonly Box[], p: Point, reach: number): Point | undefined {
  let first: Box | undefined;
  let least = Infinity;
  for (const b of boxes) {
    const d = distanceTo(b, p);
    if (d < least) [least, first] = [d, b];
  }
  if (first === undefined || !(least > NEAR) || least > reach) return undefined;
  const from = nearestIn(first, p);
  const ux = (p.x - from.x) / least;
  const uy = (p.y - from.y) / least;
  const at = (t: number): Point => ({ x: p.x + t * ux, y: p.y + t * uy });
  // This value is 0 or more when a second box is as near as the first box, or nearer.
  const excess = (t: number): number => {
    const q = at(t);
    let second = Infinity;
    for (const b of boxes) if (b !== first) second = Math.min(second, distanceTo(b, q));
    return least + t - second;
  };
  if (!(excess(reach) >= 0)) return undefined;
  let lo = 0;
  let hi = reach;
  for (let i = 0; i < STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (excess(mid) >= 0) hi = mid;
    else lo = mid;
  }
  return at(hi);
}

/** The result of `skeletonBends`: the routes, the number of the moves that the function tried, and the counts of the bends. */
export interface SkeletonResult {
  readonly routes: readonly Route[];
  readonly tried: number;
  /** The bends that a move can change: each bend of a route that is not an end. */
  readonly free: number;
  /** The free bends that went the full way. With the share 1, these bends are on the skeleton. */
  readonly reached: number;
  /** The free bends with a point of the skeleton in reach, where the guard of the boxes refused each move. */
  readonly stopped: number;
}

/**
 * This function moves the bends of the routes `start` to the skeleton of the free space (RULE-059). The ends of the routes stay.
 * Each bend goes straight away from its nearest box to the point where a second box is equally near (`skeletonPoint`). A box that holds the bend is a frame, so it does not count.
 * The function refuses a move that brings a leg too near to a box. A refused move becomes half as long, up to 3 times.
 * The order of the bends is their order on the board, so the order of the edges does not change the result.
 */
export function skeletonBends(graph: Graph, start: readonly Route[], options: Partial<SkeletonOptions> = {}): SkeletonResult {
  const { reach, share, clearance, moves } = { ...SKELETON_DEFAULTS, ...options };
  const model = bendsOf(graph, start);
  const boxes = nodeGrid(graph.nodes);
  const blocked = legGuard(graph, clearance);
  const free = freeBends(model.bends);
  let [tried, reached, stopped] = [0, 0, 0];
  for (const i of reach > 0 && share > 0 ? free : []) {
    if (tried >= moves) break;
    const v = model.bends[i]!;
    // The nearest box is at most `reach` away, and the move is at most `reach`. So the second box is at most `3 * reach` from the bend.
    const near: Box[] = [];
    const r = 3 * reach;
    boxes.query({ x: v.x - r, y: v.y - r, w: 2 * r, h: 2 * r }, ({ box: b }) => {
      const holds = b.x < v.x && b.y < v.y && b.x + b.w > v.x && b.y + b.h > v.y;
      if (!holds) near.push(b);
    });
    // The grid gives the boxes in the order of its cells. The sort makes a tie of two boxes the same for each order of the nodes.
    near.sort((a, b) => a.x - b.x || a.y - b.y || a.w - b.w || a.h - b.h);
    const to = skeletonPoint(near, v, reach);
    if (to === undefined) continue;
    let part = Math.min(1, share);
    let refused = 0;
    for (let h = 0; h <= HALVES && tried < moves; h++, part /= 2) {
      const p = { x: v.x + part * (to.x - v.x), y: v.y + part * (to.y - v.y) };
      if ((p.x - v.x) ** 2 + (p.y - v.y) ** 2 < NEAR * NEAR) break;
      tried++;
      if ([...v.legs.values()].some((l) => blocked(v, p, model.bends[l.to]!, l.own))) {
        refused++;
        continue;
      }
      if (h === 0) reached++;
      v.x = p.x;
      v.y = p.y;
      break;
    }
    if (refused > HALVES) stopped++;
  }
  return { routes: routesOf(model, start), tried, free: free.length, reached, stopped };
}

/** The base router of `skeleton`: `shared` with the rule `byCollection`. */
const BASE = sharedRouter({ name: "shared", rule: byCollection });

/**
 * The router strategy `skeleton` (RULE-059). It is not a built-in router, so the benchmark and the default routes stay the same.
 * It routes with `shared`, and then `skeletonBends` moves the bends. `keepRules` gives an edge its route of `shared` when the new route breaks a hard rule.
 */
export const skeletonStrategy: Strategy<"router", SkeletonOptions> = defineStrategy({
  step: "router",
  name: "skeleton",
  describe: "The bends of `shared` move to the middle line between the boxes (RULE-059). A shared way stays shared, and no leg goes through a box.",
  defaults: { ...SKELETON_DEFAULTS },
  schema: SKELETON_SCHEMA,
  maxNodes: 10_000,
  run: (input: Graph, o: Readonly<SkeletonOptions>): Result => {
    const graph = outerGraph(input);
    const base = BASE.route(graph).routes;
    const own = skeletonBends(graph, base, o).routes.map((r) => ({ edge: r.edge, points: simplify(r.points, SIMPLIFY) }));
    return { routes: keepRules(graph, own, base).routes };
  },
});
