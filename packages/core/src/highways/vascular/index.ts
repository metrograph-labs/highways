/**
 * The highway strategy `vascular` (NAT-014): the constrained constructive optimization of Schreiner and Buxbaum (1993).
 * The tree grows one target at a time, as a model of arteries. Each target joins the segment where the new split adds the least volume.
 */
import { dist, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { fanPlan, type FanOptions } from "../fan-plan.ts";
import { junctionPoint, treePaths, type FanTree } from "../fan-tree.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";

/** The order of the targets: the nearest target first, or the farthest target first. */
export type VascularOrder = "near" | "far";

/** The values of `VascularOrder`. */
export const VASCULAR_ORDERS: readonly VascularOrder[] = Object.freeze(["near", "far"]);

/** The options of the highway strategy `vascular` (NAT-014). */
export interface VascularOptions extends FanOptions {
  /** The order of the targets by their distance from the root. The default is `near`. */
  readonly order: VascularOrder;
  /** The exponent of the law of Murray, from 2 to 3: the flow goes as the radius to this power. The default is 3. */
  readonly murray: number;
  /** Each target tries this number of the nearest segments, from 1 to 50. The default is 10. */
  readonly near: number;
}

/** The default options of the strategy `vascular`. */
export const VASCULAR_DEFAULTS: Readonly<VascularOptions> = Object.freeze({ order: "near", murray: 3, near: 10, detour: 1.5, minSize: 2 });

/** The declarations of the options of the highway strategy `vascular` (NAT-014). */
export const VASCULAR_SCHEMA: OptionSchema<VascularOptions> = {
  order: { type: "enum", values: VASCULAR_ORDERS, default: "near", describe: "The order of the targets: the nearest target first, or the farthest target first." },
  murray: { type: "number", min: 2, max: 3, step: 0.1, default: 3, describe: "The exponent of the law of Murray. The flow in a vessel goes as its radius to this power." },
  near: { type: "integer", min: 1, max: 50, step: 1, default: 10, describe: "Each target tries this number of the nearest segments." },
  detour: { type: "number", min: 1.1, max: 3, step: 0.1, default: 1.5, describe: "An edge rides the tree only when its path in the tree is this many times its first route or less." },
  minSize: { type: "integer", min: 2, max: 10, step: 1, default: 2, describe: "A stretch of a tree with fewer edges is not a highway." },
};

/** This function gives the distance from a point to a segment. */
function toSegment(p: Point, a: Point, b: Point): number {
  const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const u = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2)) : 0;
  return dist(p, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
}

/**
 * This function gives the vascular tree of a fan. The volume of a link is `load^(2 / murray) × length`, because its section goes as the square of its radius.
 * A new target also makes each vessel up to the root wider, and that volume counts too. A target can take its own line from the root.
 */
export function vascularTree(root: Point, goals: readonly Point[], o: Readonly<Pick<VascularOptions, "order" | "murray" | "near">>): FanTree {
  const alpha = 2 / o.murray;
  const count = Math.max(1, Math.floor(o.near));
  const points: Point[] = [root];
  const parent: number[] = [-1];
  const load: number[] = [0];
  const leaf = new Array<number>(goals.length).fill(0);
  const add = (at: Point, up: number, flow: number): number => {
    points.push(at);
    parent.push(up);
    load.push(flow);
    return points.length - 1;
  };
  /** This function gives the volume that one more unit of flow adds from the point `i` up to the root. */
  const wider = (i: number): number => {
    let sum = 0;
    for (let v = i; parent[v]! >= 0; v = parent[v]!) sum += ((load[v]! + 1) ** alpha - load[v]! ** alpha) * dist(points[v]!, points[parent[v]!]!);
    return sum;
  };
  const far = goals.map((g) => dist(root, g));
  const order = goals.map((_, k) => k).sort((a, b) => (o.order === "near" ? far[a]! - far[b]! : far[b]! - far[a]!) || a - b);
  for (const k of order) {
    const goal = goals[k]!;
    const segments = points
      .map((p, i) => ({ i, d: i === 0 ? Infinity : toSegment(goal, points[parent[i]!]!, p) }))
      .slice(1)
      .sort((a, b) => a.d - b.d || a.i - b.i)
      .slice(0, count);
    let best = { volume: far[k]!, i: 0, at: root };
    for (const { i } of segments) {
      const a = points[parent[i]!]!;
      const b = points[i]!;
      const q = load[i]!;
      const at = junctionPoint([a, b, goal], [(q + 1) ** alpha, q ** alpha, 1]);
      const volume = (q + 1) ** alpha * dist(a, at) + q ** alpha * (dist(at, b) - dist(a, b)) + dist(at, goal) + wider(parent[i]!);
      if (volume < best.volume - 1e-9) best = { volume, i, at };
    }
    let up = 0;
    if (best.i > 0) {
      up = add(best.at, parent[best.i]!, load[best.i]!);
      parent[best.i] = up;
    }
    leaf[k] = add(goal, up, 1);
    for (let v = up; v > 0; v = parent[v]!) load[v] = load[v]! + 1;
  }
  return { points, parent, leaf };
}

/** This function gives the highways of the vascular trees (NAT-014), with one tree for each source node. */
export function vascularPlan(input: HighwayInput, o: Readonly<VascularOptions>): HighwayPlan {
  return fanPlan(input, o, (fan) => treePaths(fan, vascularTree(fan.root, fan.goals, o)));
}
