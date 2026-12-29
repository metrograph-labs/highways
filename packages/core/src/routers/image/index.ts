import { checkProperties } from "../../bench/properties.ts";
import { measureQuality } from "../../bench/quality.ts";
import type { Point } from "../../geom.ts";
import { outerGraph, type Graph, type GroupRule, type Result, type Route, type Router } from "../../model.ts";
import { repairResult } from "../../repair/index.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { crossingsOf } from "../rules/solver.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { IMAGE_LOSS_DEFAULTS, imageBounds, imageCell, imageLoss, type ImageLoss, type ImageLossOptions } from "./loss.ts";

export { IMAGE_LOSS_DEFAULTS, imageBounds, imageCell, imageLoss, type ImageBounds, type ImageLoss, type ImageLossOptions } from "./loss.ts";

/** The options of the router `image` (RULE-027, RULE-029 and RULE-031): the loss of the image and the steps of the descent. */
export interface ImageOptions extends ImageLossOptions {
  /** The number of steps of the descent, from 0 to 500. The default is 40. */
  readonly steps: number;
  /** The first step size, in cells of the first level, from 0.05 to 2. It falls to a tenth of it at the last step. The default is 0.5. */
  readonly eta: number;
}

/** The default options of the router `image`. */
export const IMAGE_DEFAULTS: Readonly<ImageOptions> = Object.freeze({ ...IMAGE_LOSS_DEFAULTS, steps: 40, eta: 0.5 });

/** The declarations of the options of the router `image`. */
export const IMAGE_SCHEMA: OptionSchema<ImageOptions> = {
  side: { type: "integer", min: 32, max: 512, step: 32, marks: [64, 128, 256], default: 128, describe: "The number of cells along the longer side of the image." },
  kernel: { type: "number", min: 1, max: 4, step: 0.5, marks: [1, 2, 4], default: 2, describe: "The radius of a drawn line, in cells. It is the same at each level." },
  cap: { type: "number", min: 0, max: 8, step: 0.25, marks: [1, 1.5, 3], default: 1.5, describe: "The ink of a cell that costs nothing. One line gives the ink 1." },
  density: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the ink over the cap (RULE-027)." },
  boxInk: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 1, 4], default: 1, describe: "The weight of the ink over the boxes (RULE-027)." },
  clutter: { type: "number", min: 0, max: 8, step: 0.25, marks: [0, 0.5, 2], default: 0, describe: "The weight of the direction clutter (RULE-029)." },
  window: { type: "number", min: 1, max: 16, step: 1, marks: [2, 4, 8], default: 4, describe: "The radius of the window of the direction clutter, in cells." },
  symmetry: { type: "integer", min: 2, max: 4, step: 2, marks: [2, 4], default: 2, describe: "With 2, only parallel legs have a common direction. With 4, legs at right angles have it too." },
  levels: { type: "integer", min: 1, max: 4, step: 1, marks: [1, 2, 3], default: 1, describe: "The number of zoom levels in the sum (RULE-031). Each level has half the scale of the level before it." },
  steps: { type: "integer", min: 0, max: 500, step: 10, marks: [20, 40, 100], default: 40, describe: "The number of steps of the descent." },
  eta: { type: "number", min: 0.05, max: 2, step: 0.05, marks: [0.25, 0.5, 1], default: 0.5, describe: "The first step size, in cells. It falls to a tenth at the last step." },
};

/** What the descent on the image did: the loss before and after, and what happened to the routes. */
export interface ImageReport {
  /** The routes after the descent. They are the input routes when the descent gives no lower loss. */
  readonly result: Result;
  /** The loss of the input routes. */
  readonly before: ImageLoss;
  /** The loss of the routes of `result`, on the same image. */
  readonly after: ImageLoss;
  /** The number of points that the descent can move. */
  readonly free: number;
  /** The number of routes of `result` with other points than the input. */
  readonly moved: number;
  /** The number of moved routes that broke a hard rule, and that the repair step then made good (RULE-046). */
  readonly repaired: number;
  /** The number of moved routes that went back to their input points, for a crossing or a break of a hard rule. */
  readonly back: number;
}

/** The moment factors of Adam (Kingma and Ba 2015). */
const BETA1 = 0.9;
const BETA2 = 0.999;
const EPS = 1e-8;

/** The weight of the term that holds a point near its first place, against the square of the reach. */
const HOLD = 0.05;

/** A free point of a route. `ax` and `ay` are the direction of its one axis. Without them, the point moves in the plane. */
interface FreePoint {
  readonly route: number;
  readonly k: number;
  readonly axis?: Point;
}

/** This function gives the free points of the routes. The ends stay, and so does each point of a run, of a trunk or of two routes. */
function freePoints(result: Result, lines: readonly (readonly Point[])[]): FreePoint[] {
  const pinned = new Set<string>();
  const keyOf = (p: Point): string => `${p.x},${p.y}`;
  for (const run of result.runs ?? []) for (const p of run.points) pinned.add(keyOf(p));
  for (const b of result.bundles ?? []) for (const p of b.trunk) pinned.add(keyOf(p));
  const owner = new Map<string, number>();
  lines.forEach((line, route) => {
    for (const p of line) {
      const k = keyOf(p);
      const first = owner.get(k);
      if (first === undefined) owner.set(k, route);
      else if (first !== route) pinned.add(k);
    }
  });
  const out: FreePoint[] = [];
  lines.forEach((line, route) => {
    const last = line.length - 1;
    for (let k = 1; k < last; k++) {
      const p = line[k]!;
      if (pinned.has(keyOf(p))) continue;
      // The point next to an end moves along its stub only, so the route keeps the angle at the plug.
      const end = k === 1 ? line[0]! : k === last - 1 ? line[last]! : undefined;
      if (!end) {
        out.push({ route, k });
        continue;
      }
      const len = Math.sqrt((p.x - end.x) ** 2 + (p.y - end.y) ** 2);
      // A route with one inner point has two stubs, so that point stays.
      if (last === 2 || len <= 1e-9) continue;
      out.push({ route, k, axis: { x: (p.x - end.x) / len, y: (p.y - end.y) / len } });
    }
  });
  return out;
}

/**
 * This function moves the free points of the routes of `input` down the gradient of the image loss (`imageLoss`), with the steps of Adam.
 * It keeps the step with the lowest loss. Each point stays within 2 line radii of its first place.
 *
 * Then the hard rules decide. A moved route that breaks a rule gets the repair step (RULE-046). A route that still breaks a rule, or that has more crossings, goes back to its first points.
 * The output is the input result when it has no lower loss, more crossings or more breaks. So the loss of the output is not larger.
 */
export function imageRoutes(input: Graph, result: Result, options: Partial<ImageOptions> = {}): ImageReport {
  const o = { ...IMAGE_DEFAULTS, ...options };
  const graph = outerGraph(input);
  const boxes = graph.nodes.map((n) => n.box);
  const first = result.routes.map((r) => r.points);
  const bounds = imageBounds(boxes, first);
  const lossOf = (lines: readonly (readonly Point[])[]): ImageLoss => imageLoss(boxes, lines, o, bounds);
  const before = lossOf(first);
  const free = freePoints(result, first);
  const same = (back: number): ImageReport => ({ result, before, after: before, free: free.length, moved: 0, repaired: 0, back });
  const steps = Math.max(0, Math.round(o.steps));
  if (free.length === 0 || steps === 0 || before.total === 0) return same(0);

  const cell = imageCell(bounds, o.side);
  const reach = 2 * o.kernel * cell;
  const shift = new Float64Array(2 * free.length);
  const m1 = new Float64Array(shift.length);
  const m2 = new Float64Array(shift.length);
  const lines: Point[][] = first.map((l) => [...l]);
  let best = lines.map((l) => [...l]);
  let least = before.total;
  let loss = before;
  let b1 = 1;
  let b2 = 1;
  for (let step = 0; step < steps; step++) {
    b1 *= BETA1;
    b2 *= BETA2;
    const eta = (o.eta * cell) / (1 + (9 * step) / Math.max(1, steps - 1));
    free.forEach((v, i) => {
      const g = loss.gradient[v.route]!;
      let gx = g[2 * v.k]! + (2 * HOLD * shift[2 * i]!) / (reach * reach);
      let gy = g[2 * v.k + 1]! + (2 * HOLD * shift[2 * i + 1]!) / (reach * reach);
      if (v.axis) {
        const along = gx * v.axis.x + gy * v.axis.y;
        gx = along * v.axis.x;
        gy = along * v.axis.y;
      }
      // One second moment for the two parts, so a point goes along its gradient and a stub keeps its direction.
      const n = 2 * i;
      m1[n] = BETA1 * m1[n]! + (1 - BETA1) * gx;
      m1[n + 1] = BETA1 * m1[n + 1]! + (1 - BETA1) * gy;
      m2[n] = BETA2 * m2[n]! + (1 - BETA2) * (gx * gx + gy * gy);
      const k = eta / (1 - b1) / (Math.sqrt(m2[n]! / (1 - b2)) + EPS);
      let sx = shift[n]! - k * m1[n]!;
      let sy = shift[n + 1]! - k * m1[n + 1]!;
      const p = first[v.route]![v.k]!;
      const far = Math.sqrt(sx * sx + sy * sy);
      let most = reach;
      if (v.axis && sx * v.axis.x + sy * v.axis.y < 0) {
        // A stub keeps at least half its length.
        const end = v.k === 1 ? first[v.route]![0]! : first[v.route]![first[v.route]!.length - 1]!;
        most = Math.min(reach, Math.sqrt((p.x - end.x) ** 2 + (p.y - end.y) ** 2) / 2);
      }
      if (far > most) {
        sx *= most / far;
        sy *= most / far;
      }
      shift[n] = sx;
      shift[n + 1] = sy;
      lines[v.route]![v.k] = { x: p.x + sx, y: p.y + sy };
    });
    loss = lossOf(lines);
    if (loss.total < least) {
      least = loss.total;
      best = lines.map((l) => [...l]);
    }
  }
  if (!(least < before.total)) return same(0);

  const routes = [...new Set(free.map((v) => v.route))];
  const touched = routes.filter((r) => best[r]!.some((p, k) => p.x !== first[r]![k]!.x || p.y !== first[r]![k]!.y));
  const points: (readonly Point[])[] = [...first];
  for (const r of touched) points[r] = best[r]!;
  const build = (): Result => ({ ...result, routes: result.routes.map((r, i): Route => (points[i] === r.points ? r : { ...r, points: points[i]! })) });
  const changed = (): number[] => touched.filter((r) => points[r] !== first[r]);
  const faulty = (): number[] => {
    const edges = new Set(checkProperties(input, build(), 1_000_000).map((v) => v.edge));
    return changed().filter((r) => edges.has(result.routes[r]!.edge));
  };
  let back = 0;
  const revert = (r: number): void => {
    points[r] = first[r]!;
    back++;
  };
  const broken = faulty();
  if (broken.length > 0) {
    const fixed = new Map(repairResult(input, build()).result.routes.map((r) => [r.edge, r.points] as const));
    for (const r of broken) points[r] = fixed.get(result.routes[r]!.edge) ?? first[r]!;
  }
  for (let round = 0; round < 8; round++) {
    const worse = changed().filter((r) => crossingsOf(points[r]!, points, r) > crossingsOf(first[r]!, points, r));
    if (worse.length === 0) break;
    worse.forEach(revert);
  }
  for (let round = 0; round < 3; round++) {
    const still = faulty();
    if (still.length === 0) break;
    still.forEach(revert);
  }
  const out = build();
  const after = lossOf(points);
  if (!(after.total < before.total)) return same(touched.length);
  if (checkProperties(input, out, 1_000_000).length > checkProperties(input, result, 1_000_000).length) return same(touched.length);
  if (measureQuality(input, out).crossings > measureQuality(input, result).crossings) return same(touched.length);
  const kept = changed();
  return { result: out, before, after, free: free.length, moved: kept.length, repaired: broken.filter((r) => kept.includes(r)).length, back };
}

/** This function makes the router `image`: the router `shared`, then the descent of `imageRoutes`. The runs and the bundles of `shared` stay. */
export function imageRouter(options: Partial<ImageOptions> & { readonly name: string; readonly rule?: GroupRule; readonly maxNodes?: number }): Router {
  const o = { ...IMAGE_DEFAULTS, ...options };
  const base = sharedRouter({ name: o.name, ...(o.rule === undefined ? {} : { rule: o.rule }), ...(o.maxNodes === undefined ? {} : { maxNodes: o.maxNodes }) });
  return {
    name: o.name,
    ...(o.maxNodes === undefined ? {} : { maxNodes: o.maxNodes }),
    route: (graph: Graph): Result => imageRoutes(graph, base.route(graph), o).result,
  };
}

/**
 * The router strategy `image` (RULE-027, RULE-029 and RULE-031), with the rule `byCollection` of `shared`. It is not a built-in router.
 * Its verdict is better on the crossings, and worse on the turn. The option `ink` of the router `energy` has the same loss with less turn.
 */
export const imageStrategy: Strategy<"router", ImageOptions> = defineStrategy({
  step: "router",
  name: "image",
  describe: "Descent on an image of the drawing (RULE-027). The free points of the routes of `shared` move to where the image has less ink over a cap and less ink over the boxes.",
  defaults: { ...IMAGE_DEFAULTS },
  schema: IMAGE_SCHEMA,
  maxNodes: 10_000,
  run: (graph: Graph, o: Readonly<ImageOptions>): Result => imageRouter({ ...o, name: "image", rule: byCollection }).route(graph),
});
