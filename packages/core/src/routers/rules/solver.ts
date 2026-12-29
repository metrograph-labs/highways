import { choiceCrossings, type CrossingCountKind } from "../../bench/choice.ts";
import { checkProperties } from "../../bench/properties.ts";
import { SwapCrossings, drawnCrossings, routePairCrossings } from "../../bench/quality.ts";
import { rng } from "../../fixtures.ts";
import { segmentsCross, type Box, type Point } from "../../geom.ts";
import { Grid, pointCell } from "../../grid.ts";
import { withLaneRoom } from "../../lane-room.ts";
import { outerGraph, type Graph, type Result, type Route, type SharedRun } from "../../model.ts";
import { meanSide } from "../../room/bends.ts";
import { Obstacles } from "../../visibility.ts";
import type { RuleSet } from "./language.ts";
import { moveField, moveLimits, type Drawing } from "./moves.ts";
import { imageBounds, imageLoss, type ImageLossOptions } from "../image/loss.ts";
import { projector } from "./project.ts";
import { spreadSlopes } from "./spread.ts";
import { compileRules, reachOf, type LegRef, type Sample, type TermContext, type Variable, type VariableView } from "./terms.ts";

/** The methods that lower the energy of a rule file. */
export type Descent = "adam" | "gradient" | "covariant" | "projection";

/** The terms that the method `projection` can move its points onto. */
const PROJECTED: readonly string[] = ["hold", "spring", "gap"];

/** This function gives one text for each reason that a method cannot take a rule file. */
export function descentFaults(set: RuleSet, descent: Descent): string[] {
  if (descent !== "covariant" && descent !== "projection") return [];
  const faults = set.variable === "points" || set.variable === "bends" ? [] : [`The method "${descent}" needs the variable "points" or "bends".`];
  if (descent === "projection") for (const [i, r] of set.rules.entries()) if (!PROJECTED.includes(r.term)) faults.push(`Rule ${i}: the method "projection" has no term "${r.term}".`);
  return faults;
}

/** The options of the solver of a rule file. */
export interface SolverOptions {
  /** The first step size, in units of `clearance`. The step size falls to a tenth of it at the last step. */
  readonly eta: number;
  /** The number of other legs that each leg samples at each step. */
  readonly samples: number;
  /** The number of steps: the budget of the search. */
  readonly steps: number;
  /** The seed of the samples. The same seed gives the same routes. */
  readonly seed: number;
  /** The length that makes the energy a pure number, and the default distance of a term `gap`. */
  readonly clearance: number;
  /**
   * The method. The default is `adam`, with a sample of legs (RULE-020). The method `gradient` takes plain steps over all near legs (RULE-019).
   * `covariant` is `gradient` with a slope that spreads along the route (RULE-026). `projection` moves the points onto one rule at a time (RULE-022).
   * The methods `covariant` and `projection` need the variable `points` or `bends`.
   */
  readonly descent?: Descent;
  /** The spread of the slope along the route for the method `covariant`. The value 0 is the method `gradient`. The default is 4. */
  readonly smooth?: number;
  /** The count of the crossings that the guards read: the drawn crossings, or the pairs of routes that cross. The default is `drawn`. */
  readonly crossingCount?: CrossingCountKind;
  /** This function gets the outcome of the guards of one board. A record uses it, and the routes do not depend on it. */
  readonly report?: ((outcome: SolverOutcome) => void) | undefined;
  /** This function gets the points of each route after each step, before the guards of the whole board. A test uses it, and the routes do not depend on it. */
  readonly watch?: ((routes: readonly (readonly Point[])[]) => void) | undefined;
}

/** What the guards did on one board. */
export interface SolverOutcome {
  /** The number of variables of the board. */
  readonly variables: number;
  /** The number of moved routes before the last guard, which reads the whole board. */
  readonly routes: number;
  /** The reason that the last guard gave back the routes of the input, or `none`. */
  readonly dropped: "none" | "breaks" | "crossings";
  /** This value is true when the pass of crossings stopped at its cap with routes still going back. */
  readonly capped: boolean;
  /** The first points of each route. */
  readonly first: readonly (readonly Point[])[];
  /** The points of each route after the pass of crossings. */
  readonly afterPass: readonly (readonly Point[])[];
  /** The points of each route after the fix of hard rules. The last guard reads these points. */
  readonly final: readonly (readonly Point[])[];
  /** The routes that the pass of crossings sent back. */
  readonly passBack: number;
  /** The routes that the fix of hard rules sent back. */
  readonly fixBack: number;
  /** The routes that the guard `routes` sent back. */
  readonly sentBack: number;
  /** The counts of the board that the guard `routes` made. */
  readonly counts: number;
}

/** The cap of the rounds of the pass of crossings. */
const PASS_ROUNDS = 8;

/** The moment factors of Adam (Kingma and Ba 2015), as the record gives them. */
const BETA1 = 0.9;
const BETA2 = 0.999;
const EPS = 1e-8;

/** This function gives the crossings of the route `a` with itself and with the routes of `others`. It skips the route with the index `skip`. */
export function crossingsOf(a: readonly Point[], others: readonly (readonly Point[])[], skip: number): number {
  const [ax0, ay0, ax1, ay1] = boundsOf(a);
  let n = 0;
  for (let i = 1; i < a.length; i++) for (let k = i + 2; k < a.length; k++) if (segmentsCross(a[i - 1]!, a[i]!, a[k - 1]!, a[k]!)) n++;
  others.forEach((b, j) => {
    if (j === skip) return;
    const [bx0, by0, bx1, by1] = boundsOf(b);
    if (bx0 > ax1 || bx1 < ax0 || by0 > ay1 || by1 < ay0) return;
    for (let i = 1; i < a.length; i++) for (let k = 1; k < b.length; k++) if (segmentsCross(a[i - 1]!, a[i]!, b[k - 1]!, b[k]!)) n++;
  });
  return n;
}

/**
 * This function sends back moved routes until the count of the board is not above the count of `first` (RENDER-RULES). It changes `points`.
 * At each step it tries each moved route. It chooses the largest fall of the count, then the most crossings with other moved routes, then the lowest index.
 * The second key serves a pair of routes, where no single route lowers the count. The loop ends, because all routes sent back equal `first`.
 * A step tries each moved route. The count `drawn` then reads only the segments of that route (`SwapCrossings`), and the count `pairs` reads the board.
 * `kind` selects the count of the crossings.
 */
export function sendBack(points: (readonly Point[])[], first: readonly (readonly Point[])[], kind: CrossingCountKind = "drawn"): { readonly sent: number; readonly counts: number } {
  const pairsOf = (routes: readonly (readonly Point[])[]): number => routePairCrossings(routes.map((p, i) => ({ edge: String(i), points: p }))).pairs;
  const limit = kind === "pairs" ? pairsOf(first) : drawnCrossings(first);
  let count = kind === "pairs" ? pairsOf(points) : drawnCrossings(points);
  let counts = 2;
  let sent = 0;
  if (count <= limit) return { sent, counts };
  const board = kind === "pairs" ? undefined : new SwapCrossings(points, first);
  /** This function gives the count of the board with one route back at its first points. */
  const countWithout = (route: number): number => {
    if (board !== undefined) {
      board.swap(route);
      const trial = board.count();
      board.swap(route);
      return trial;
    }
    const keep = points[route]!;
    points[route] = first[route]!;
    const trial = pairsOf(points);
    points[route] = keep;
    return trial;
  };
  while (count > limit) {
    const moved = points.flatMap((p, i) => (p === first[i] ? [] : [i]));
    let best = -1;
    let bestCount = Infinity;
    let bestPair = -1;
    for (const route of moved) {
      const keep = points[route]!;
      const trial = countWithout(route);
      counts++;
      if (trial > bestCount) continue;
      const pair = crossingsOf(keep, moved.map((i) => points[i]!), moved.indexOf(route)) - crossingsOf(keep, [], 0);
      if (trial === bestCount && pair <= bestPair) continue;
      best = route;
      bestCount = trial;
      bestPair = pair;
    }
    points[best] = first[best]!;
    board?.swap(best);
    count = bestCount;
    sent++;
  }
  return { sent, counts };
}

/** This function gives the boxes in `reach` of the bounds of `points`. */
function boxesNear(boxes: readonly Box[], points: readonly Point[], reach: number): readonly Box[] {
  const x0 = Math.min(...points.map((p) => p.x)) - reach;
  const x1 = Math.max(...points.map((p) => p.x)) + reach;
  const y0 = Math.min(...points.map((p) => p.y)) - reach;
  const y1 = Math.max(...points.map((p) => p.y)) + reach;
  return boxes.filter((bx) => x0 <= bx.x + bx.w && x1 >= bx.x && y0 <= bx.y + bx.h && y1 >= bx.y);
}

/** This function gives one variable for each free leg of a route, along its normal. */
function legVariables(pts: readonly Point[], route: number, pinned: (p: Point) => boolean, boxes: readonly Box[], reach: number): Variable[] {
  const out: Variable[] = [];
  for (let k = 1; k + 2 < pts.length; k++) {
    const a = pts[k]!;
    const b = pts[k + 1]!;
    if (pinned(a) || pinned(b)) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len <= 1e-9) continue;
    out.push({ route, k, last: k + 1, nx: -dy / len, ny: dx / len, boxes: boxesNear(boxes, [a, b], reach) });
  }
  return out;
}

/** This function gives two variables for each free point of a route: one in x and one in y. */
function pointVariables(pts: readonly Point[], route: number, pinned: (p: Point) => boolean, boxes: readonly Box[], reach: number): Variable[] {
  const out: Variable[] = [];
  for (let k = 1; k + 1 < pts.length; k++) {
    if (pinned(pts[k]!)) continue;
    const near = boxesNear(boxes, [pts[k - 1]!, pts[k]!, pts[k + 1]!], reach);
    out.push({ route, k, last: k, nx: 1, ny: 0, boxes: near }, { route, k, last: k, nx: 0, ny: 1, boxes: near });
  }
  return out;
}

/**
 * This function gives two variables for each free bend of the drawing (`bends`). A bend is one place of the board, and each route through it is a copy.
 * An end of a route stays, and so does a point of the trunk of a bundle.
 */
function bendVariables(first: readonly (readonly Point[])[], trunks: ReadonlySet<string>, boxes: readonly Box[], reach: number): Variable[] {
  const places = new Map<string, LegRef[]>();
  const fixed = new Set(trunks);
  first.forEach((pts, route) =>
    pts.forEach((p, k) => {
      const key = `${p.x},${p.y}`;
      if (k === 0 || k === pts.length - 1) fixed.add(key);
      const list = places.get(key);
      if (list === undefined) places.set(key, [{ route, k }]);
      else list.push({ route, k });
    }),
  );
  const out: Variable[] = [];
  for (const [key, [head, ...copies]] of places) {
    if (fixed.has(key)) continue;
    const around = ({ route, k }: LegRef): string => {
      const [p, q] = [first[route]![k - 1]!, first[route]![k + 1]!];
      return p.x < q.x || (p.x === q.x && p.y < q.y) ? `${p.x},${p.y},${q.x},${q.y}` : `${q.x},${q.y},${p.x},${p.y}`;
    };
    const seen = new Set([around(head!)]);
    const views = copies.filter((c) => !seen.has(around(c)) && seen.add(around(c)));
    const near = boxesNear(boxes, [head!, ...views].flatMap(({ route, k }) => first[route]!.slice(k - 1, k + 2)), reach);
    const at = { ...head!, last: head!.k, boxes: near, copies, views };
    out.push({ ...at, nx: 1, ny: 0 }, { ...at, nx: 0, ny: 1 });
  }
  return out;
}

/** This function gives the runs after the bends moved from `first` to `now`. A run takes the new place of each of its points, and its free room again when the router gave it. */
function movedRuns(input: Graph, first: readonly (readonly Point[])[], now: readonly (readonly Point[])[], runs: readonly SharedRun[]): readonly SharedRun[] {
  const places = new Map<string, Point>();
  first.forEach((pts, route) =>
    pts.forEach((p, k) => {
      const q = now[route]![k]!;
      if (q.x !== p.x || q.y !== p.y) places.set(`${p.x},${p.y}`, q);
    }),
  );
  if (places.size === 0) return runs;
  const moved = runs.map((run) => ({ ...run, points: run.points.map((p) => places.get(`${p.x},${p.y}`) ?? p) }));
  if (runs.every((run) => run.room === undefined)) return moved;
  const { nodes } = outerGraph(input);
  return withLaneRoom(moved, new Obstacles(nodes, Math.max(20, meanSide(nodes))));
}

/** The bounds of each polyline, once for each polyline object. */
const BOUNDS = new WeakMap<readonly Point[], readonly [number, number, number, number]>();

/** This function gives the bounds of a polyline: the least x and y, and the largest x and y. */
function boundsOf(p: readonly Point[]): readonly [number, number, number, number] {
  let b = BOUNDS.get(p);
  if (b) return b;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  }
  b = [x0, y0, x1, y1];
  BOUNDS.set(p, b);
  return b;
}

/**
 * This function gives the places of a variable that a term `gap` reads near boxes.
 * A leg reads its two ends and its middle. A point reads itself and the middles of its two legs, which move half as far.
 */
function samplesOf(v: Variable, a: Point, b: Point, mid: Point, pointOf: (route: number, k: number) => Point): readonly Sample[] {
  if (v.last > v.k) return [{ point: a, part: 1 }, { point: mid, part: 1 }, { point: b, part: 1 }];
  const before = pointOf(v.route, v.k - 1);
  const after = pointOf(v.route, v.k + 1);
  return [
    { point: { x: (before.x + a.x) / 2, y: (before.y + a.y) / 2 }, part: 0.5 },
    { point: a, part: 1 },
    { point: { x: (after.x + a.x) / 2, y: (after.y + a.y) / 2 }, part: 0.5 },
  ];
}

/** This function gives a function that makes the grid of each leg of `routes` one time, at its first use. With `once`, a leg that several routes draw is in the grid one time. */
function lazyGrid(routes: readonly (readonly Point[])[], cell: number, once: boolean): () => Grid<LegRef> {
  let grid: Grid<LegRef> | undefined;
  return () => {
    if (grid === undefined) {
      const made = new Grid<LegRef>(pointCell(routes.flat(), Math.max(1, 4 * cell)));
      const seen = new Set<string>();
      routes.forEach((pts, route) => {
        for (let k = 0; k + 1 < pts.length; k++) {
          if (once) {
            const [a, b] = [`${pts[k]!.x},${pts[k]!.y}`, `${pts[k + 1]!.x},${pts[k + 1]!.y}`];
            const key = a < b ? `${a},${b}` : `${b},${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
          }
          made.addSegment({ route, k }, pts[k]!, pts[k + 1]!);
        }
      });
      grid = made;
    }
    return grid;
  };
}

/** This function gives the variables that the rule file `set` moves on the routes of `result`. */
export function freeVariables(input: Graph, result: Result, set: RuleSet, clearance: number): readonly Variable[] {
  const first = result.routes.map((r) => r.points);
  if (set.variable === "bends") {
    const trunks = new Set((result.bundles ?? []).flatMap((b) => b.trunk.map((p) => `${p.x},${p.y}`)));
    return bendVariables(first, trunks, outerGraph(input).nodes.map((n) => n.box), 3 * reachOf(set, clearance));
  }
  const pinned = new Set<string>();
  const keyOf = (p: Point): string => `${p.x},${p.y}`;
  for (const run of result.runs ?? []) for (const p of run.points) pinned.add(keyOf(p));
  for (const b of result.bundles ?? []) for (const p of b.trunk) pinned.add(keyOf(p));
  // A point of two routes or more stays, so two routes that share a leg keep it as one drawn leg.
  const owners = new Map<string, number>();
  first.forEach((pts, route) => {
    for (const p of pts) {
      const k = keyOf(p);
      const o = owners.get(k);
      if (o === undefined) owners.set(k, route);
      else if (o !== route) pinned.add(k);
    }
  });
  const boxes = outerGraph(input).nodes.map((n) => n.box);
  const isPinned = (p: Point): boolean => pinned.has(keyOf(p));
  const reach = 3 * reachOf(set, clearance);
  const variableOf = set.variable === "points" ? pointVariables : legVariables;
  return first.flatMap((pts, route) => variableOf(pts, route, isPinned, boxes, reach));
}

/**
 * This function gives each place of one bend the sum of the slopes at all its places.
 * A leg of `m` routes draws one line, and each route has the part `1 / m` of its ink. So one route has only a part of the slope of a shared bend.
 */
function shareSlope(gradient: readonly Float64Array[], places: readonly Int32Array[]): void {
  const sums = new Map<number, [number, number]>();
  places.forEach((ids, route) =>
    ids.forEach((id, k) => {
      const sum = sums.get(id) ?? [0, 0];
      sum[0] += gradient[route]![2 * k]!;
      sum[1] += gradient[route]![2 * k + 1]!;
      sums.set(id, sum);
    }),
  );
  places.forEach((ids, route) => ids.forEach((id, k) => gradient[route]!.set(sums.get(id)!, 2 * k)));
}

/**
 * This function moves the variables of `result` down the energy of the rule file `set` (RULE-036).
 * The rule file names the variable. A hard rule is not a term. A route that breaks one goes back to its first points, and so does a route with more crossings.
 */
export function solveRules(input: Graph, result: Result, set: RuleSet, o: Readonly<SolverOptions>): Result {
  const terms = compileRules(set);
  const descent = o.descent ?? "adam";
  const faults = descentFaults(set, descent);
  if (faults.length > 0) throw new Error(faults.join(" "));
  if (set.variable === "bends") {
    // One bend has the terms of several routes, so the order of the sums counts. The order of the ids makes the output the same for each order of the edges.
    const order = result.routes.map((_, i) => i).sort((a, b) => (result.routes[a]!.edge < result.routes[b]!.edge ? -1 : 1));
    if (order.some((from, i) => from !== i)) {
      const sorted = solveRules(input, { ...result, routes: order.map((i) => result.routes[i]!) }, set, o);
      const routes: Route[] = [];
      order.forEach((from, i) => (routes[from] = sorted.routes[i]!));
      return { ...sorted, routes };
    }
  }
  const c = Math.max(1e-6, o.clearance);
  const first = result.routes.map((r) => r.points);
  const variables = freeVariables(input, result, set, c);
  if (variables.length === 0) {
    o.report?.({ variables: 0, routes: 0, dropped: "none", capped: false, first, afterPass: first, final: first, passBack: 0, fixBack: 0, sentBack: 0, counts: 0 });
    return result;
  }
  const shift = new Float64Array(variables.length);
  const m1 = new Float64Array(variables.length);
  const m2 = new Float64Array(variables.length);
  // The variables that move each point of each route. Each step reads this list for each point, so it has no text key.
  const movers = first.map((pts) => new Array<number[] | undefined>(pts.length).fill(undefined));
  variables.forEach((v, i) => {
    const at = movers[v.route]!;
    for (let k = v.k; k <= v.last; k++) (at[k] ??= []).push(i);
    for (const { route, k } of v.copies ?? []) (movers[route]![k] ??= []).push(i);
  });
  const bends = set.variable === "bends";
  // The points at this step. All slopes of a step read the same shifts, so one pass for each step gives each point one time.
  const now: Point[][] = first.map((pts) => [...pts]);
  const refresh = (): void => {
    movers.forEach((points, route) =>
      points.forEach((list, k) => {
        if (list === undefined) return;
        let { x, y } = first[route]![k]!;
        for (const i of list) {
          x += shift[i]! * variables[i]!.nx;
          y += shift[i]! * variables[i]!.ny;
        }
        now[route]![k] = { x, y };
      }),
    );
  };
  const pointOf = (route: number, k: number): Point => now[route]![k]!;
  // Each leg of each route, as the pairs of the sample: the free legs and the fixed legs.
  const all: { route: number; k: number }[] = [];
  first.forEach((pts, route) => {
    for (let k = 0; k + 1 < pts.length; k++) all.push({ route, k });
  });
  const random = rng(Math.max(0, Math.floor(o.seed)));
  const steps = Math.max(1, Math.floor(o.steps));
  const gradient = descent !== "adam";
  // A leg moves by 2 c at most, and a point moves with two legs. So two legs farther apart than this distance stay out of reach at each step.
  const reach = reachOf(set, c) + 8 * c;
  const legGrid = lazyGrid(first, c, bends);
  const nearLegs = new Map<string, readonly LegRef[]>();
  const nearOf = (route: number, k: number): readonly LegRef[] => {
    const key = `${route}:${k}`;
    let list = nearLegs.get(key);
    if (list === undefined) {
      const near: LegRef[] = [];
      legGrid().querySegment(first[route]![k]!, first[route]![k + 1]!, reach, (other) => {
        if (other.route !== route) near.push(other);
      });
      list = near;
      nearLegs.set(key, list);
    }
    return list;
  };
  // The image covers the boxes and the first routes at each step, so the losses of two steps can be compared. The solver draws it only for a term `image`.
  const boxes = set.rules.some((r) => r.term === "image") ? outerGraph(input).nodes.map((n) => n.box) : [];
  const bounds = imageBounds(boxes, first);
  const drawn = new Map<Partial<ImageLossOptions>, readonly Float64Array[]>();
  const imageOf: TermContext["imageOf"] = (options) => {
    let gradient = drawn.get(options);
    if (gradient === undefined) {
      gradient = imageLoss(boxes, first.map((pts, route) => pts.map((_, k) => pointOf(route, k))), options, bounds).gradient;
      if (bends) shareSlope(gradient, places);
      drawn.set(options, gradient);
    }
    return gradient;
  };
  const context: TermContext = { clearance: c, samples: gradient ? 0 : Math.max(1, Math.floor(o.samples)), random, all, pointOf, countOf: (route) => first[route]!.length, nearOf, imageOf };
  // The guard `moves` limits each step. A point has two variables at most, and each one stays in 2 c, so no point leaves its first place by more than 4 c.
  // The points of the drawing: the routes at one place that stay, or that move as one bend, have one point there.
  const places = first.map((pts) => new Int32Array(pts.length));
  const drawing = (): Drawing => {
    const points: Point[] = [];
    const free: boolean[] = [];
    const legs: [number, number][] = [];
    const ids = new Map<string, number>();
    const drawnLegs = new Set<string>();
    first.forEach((pts, route) =>
      pts.forEach((p, k) => {
        const moves = movers[route]![k] !== undefined;
        const key = moves && !bends ? `${route}:${k}` : `${p.x},${p.y}`;
        let id = ids.get(key);
        if (id === undefined) {
          id = points.length;
          ids.set(key, id);
          points.push(p);
          free.push(moves);
        }
        places[route]![k] = id;
        const from = places[route]![k - 1];
        if (from === undefined || from === id) return;
        const leg = from < id ? `${from},${id}` : `${id},${from}`;
        if (drawnLegs.has(leg)) return;
        drawnLegs.add(leg);
        legs.push([from, id]);
      }),
    );
    return { points, free, legs };
  };
  const field = set.guard === "moves" ? moveField(drawing(), boxes.length > 0 ? boxes : outerGraph(input).nodes.map((n) => n.box), 4 * c, c / 2) : undefined;
  /** This function shortens the step from `before` to `shift`, so no point of it goes over its limit. The points of `now` are those of `before`. */
  const keepTopology = (before: Float64Array): void => {
    if (field === undefined) return;
    movers.forEach((points, route) =>
      points.forEach((list, k) => {
        if (list === undefined) return;
        field.x[places[route]![k]!] = now[route]![k]!.x;
        field.y[places[route]![k]!] = now[route]![k]!.y;
      }),
    );
    const limits = moveLimits(field);
    const share = new Float64Array(variables.length).fill(1);
    movers.forEach((points, route) =>
      points.forEach((list, k) => {
        if (list === undefined) return;
        let length = 0;
        for (const i of list) length += Math.abs(shift[i]! - before[i]!);
        const limit = limits[places[route]![k]!]!;
        if (length <= limit) return;
        for (const i of list) share[i] = Math.min(share[i]!, limit / length);
      }),
    );
    for (let i = 0; i < variables.length; i++) if (share[i]! < 1) shift[i] = before[i]! + share[i]! * (shift[i]! - before[i]!);
  };
  const project = descent === "projection" ? projector({ routes: first, variables, clearance: c, nearOf }, set) : undefined;
  let b1 = 1;
  let b2 = 1;
  for (let t = 0; t < steps; t++) {
    if (project !== undefined) {
      const before = shift.slice();
      project(shift);
      for (let i = 0; i < shift.length; i++) shift[i] = Math.max(-2 * c, Math.min(2 * c, shift[i]!));
      keepTopology(before);
      refresh();
      o.watch?.(now);
      continue;
    }
    drawn.clear();
    b1 *= BETA1;
    b2 *= BETA2;
    const eta = (o.eta * c) / (1 + (9 * t) / Math.max(1, steps - 1));
    const grads = new Float64Array(variables.length);
    const slopeAt = (variable: Variable, shiftOf: number): number => {
      const a = pointOf(variable.route, variable.k);
      const b = pointOf(variable.route, variable.last);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const view: VariableView = { variable, shift: shiftOf, a, b, mid, samples: samplesOf(variable, a, b, mid, pointOf) };
      let g = 0;
      for (const term of terms) g = term(view, context, g);
      return g;
    };
    variables.forEach((variable, i) => {
      let g = slopeAt(variable, shift[i]!);
      const views = variable.views ?? [];
      for (const { route, k } of views) g += slopeAt({ ...variable, route, k, last: k }, shift[i]!);
      grads[i] = views.length === 0 ? g : g / (views.length + 1);
    });
    if (descent === "covariant") spreadSlopes(grads, variables, Math.max(0, o.smooth ?? 4));
    const before = field === undefined ? shift : shift.slice();
    for (let i = 0; i < variables.length; i++) {
      const g = grads[i]!;
      if (gradient) {
        shift[i] = Math.max(-2 * c, Math.min(2 * c, shift[i]! - eta * c * g));
        continue;
      }
      m1[i] = BETA1 * m1[i]! + (1 - BETA1) * g;
      m2[i] = BETA2 * m2[i]! + (1 - BETA2) * g * g;
      const mh = m1[i]! / (1 - b1);
      const vh = m2[i]! / (1 - b2);
      shift[i] = Math.max(-2 * c, Math.min(2 * c, shift[i]! - (eta * mh) / (Math.sqrt(vh) + EPS)));
    }
    keepTopology(before);
    refresh();
    o.watch?.(now);
  }
  const moved = new Set(variables.flatMap((v) => [v.route, ...(v.copies ?? []).map((copy) => copy.route)]));
  const points = first.map((pts, route) => (moved.has(route) ? pts.map((_, k) => pointOf(route, k)) : pts));
  // A moved route with more crossings than its first points, against the other routes as they are, goes back to its first points.
  // The guard `moves` keeps the crossings of the whole board, so one route back among moved routes could add a crossing. It has no such pass.
  let capped = false;
  let passBack = 0;
  for (let round = 0; round < (field === undefined ? PASS_ROUNDS : 0); round++) {
    let back = 0;
    for (const route of moved) {
      if (points[route] === first[route] || crossingsOf(points[route]!, points, route) <= crossingsOf(first[route]!, points, route)) continue;
      points[route] = first[route]!;
      back++;
    }
    if (back === 0) break;
    passBack += back;
    capped = round === PASS_ROUNDS - 1;
  }
  const afterPass = [...points];
  const runs = bends && result.runs !== undefined ? { runs: movedRuns(input, first, now, result.runs) } : {};
  const build = (pts: readonly (readonly Point[])[]): Result => ({ ...result, ...runs, routes: result.routes.map((r, i): Route => (pts[i] === r.points ? r : { ...r, points: pts[i]! })) });
  let out = build(points);
  let fixBack = 0;
  // With `bends`, a route back alone would leave its shared way. The last guard then reads the whole board.
  for (let round = 0; round < (bends ? 0 : 3); round++) {
    const faulty = new Set(checkProperties(input, out, 1_000_000).map((v) => v.edge));
    const fix = result.routes.map((r, i) => (faulty.has(r.edge) && points[i] !== first[i] ? i : -1)).filter((i) => i >= 0);
    if (fix.length === 0) break;
    for (const i of fix) points[i] = first[i]!;
    fixBack += fix.length;
    out = build(points);
  }
  const guarded = set.guard === "routes" ? sendBack(points, first, o.crossingCount) : { sent: 0, counts: 0 };
  if (guarded.sent > 0) out = build(points);
  // The output keeps the routes of `shared` when it has a break of a hard rule, or more crossings, after the fixes.
  const breaks = checkProperties(input, out, 1).length > checkProperties(input, result, 1).length;
  const crossings = !breaks && choiceCrossings(input, out.routes, o.crossingCount) > choiceCrossings(input, result.routes, o.crossingCount);
  o.report?.({ variables: variables.length, routes: points.filter((p, i) => p !== first[i]).length, dropped: breaks ? "breaks" : crossings ? "crossings" : "none", capped, first, afterPass, final: points, passBack, fixBack, sentBack: guarded.sent, counts: guarded.counts });
  return breaks || crossings ? result : out;
}
