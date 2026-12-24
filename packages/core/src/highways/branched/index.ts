/**
 * The highway strategy `branched` (NAT-012): the branched transport of Gilbert (1967) and Xia (2003).
 * A way with the load `w` costs `w^alpha` for each unit of length. So two ways merge into a Y junction, where the pulls of its three links balance.
 */
import { dist, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { diamondAngle } from "../bronchial/index.ts";
import { fanPlan, type FanOptions } from "../fan-plan.ts";
import { balanceJunctions, junctionPoint, treePaths, type FanTree } from "../fan-tree.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";

/** The options of the highway strategy `branched` (NAT-012). */
export interface BranchedOptions extends FanOptions {
  /** The exponent of the load in the cost of a way, from 0 to 1. With 0, the tree is as short as possible. With 1, no two ways merge. The default is 0.5. */
  readonly alpha: number;
}

/** The default options of the strategy `branched`. */
export const BRANCHED_DEFAULTS: Readonly<BranchedOptions> = Object.freeze({ alpha: 0.5, detour: 1.5, minSize: 2 });

/** The declarations of the options of the highway strategy `branched` (NAT-012). */
export const BRANCHED_SCHEMA: OptionSchema<BranchedOptions> = {
  alpha: { type: "number", min: 0, max: 1, step: 0.05, marks: [0, 0.5, 0.67, 1], default: 0.5, describe: "The exponent of the load in the cost of a way. With 0, the tree is as short as possible. With 1, no two ways merge." },
  detour: { type: "number", min: 1.1, max: 3, step: 0.1, default: 1.5, describe: "An edge rides the tree only when its path in the tree is this many times its first route or less." },
  minSize: { type: "integer", min: 2, max: 10, step: 1, default: 2, describe: "A stretch of a tree with fewer edges is not a highway." },
};

/** One part of the tree with no link to the root yet. It has its top point, the load of that point and the index of that point. */
interface Part {
  readonly at: Point;
  readonly load: number;
  readonly i: number;
}

/**
 * This function gives the branched transport tree of a fan. Each goal starts with its own line to the root.
 * The parts go in the order of their angles around the root. The two neighbours with the largest saving merge at their junction, until no merge saves cost.
 * The junctions then move to the points where their pulls balance.
 */
export function branchedTree(root: Point, goals: readonly Point[], alpha: number): FanTree {
  const points: Point[] = [root, ...goals];
  const parent: number[] = [-1, ...goals.map(() => 0)];
  const angle = goals.map((g) => diamondAngle(g.x - root.x, g.y - root.y));
  const parts: Part[] = goals.map((at, k) => ({ at, load: 1, i: k + 1 })).sort((a, b) => angle[a.i - 1]! - angle[b.i - 1]! || a.i - b.i);
  const merge = (a: Part, b: Part): { at: Point; saving: number } => {
    const wa = a.load ** alpha;
    const wb = b.load ** alpha;
    const w = (a.load + b.load) ** alpha;
    const at = junctionPoint([root, a.at, b.at], [w, wa, wb]);
    return { at, saving: wa * dist(root, a.at) + wb * dist(root, b.at) - w * dist(root, at) - wa * dist(at, a.at) - wb * dist(at, b.at) };
  };
  // The offer `k` is the merge of the part `k` with the next part around the root.
  const offerAt = (k: number): { at: Point; saving: number } => merge(parts[k]!, parts[(k + 1) % parts.length]!);
  const offers = parts.length > 1 ? parts.map((_, k) => offerAt(k)) : [];
  while (parts.length > 1) {
    let best = 0;
    for (let k = 1; k < parts.length; k++) if (offers[k]!.saving > offers[best]!.saving + 1e-9) best = k;
    const { at, saving } = offers[best]!;
    if (saving <= 1e-6) break;
    const other = (best + 1) % parts.length;
    const a = parts[best]!;
    const b = parts[other]!;
    const i = points.length;
    points.push(at);
    parent.push(0);
    parent[a.i] = i;
    parent[b.i] = i;
    parts[best] = { at, load: a.load + b.load, i };
    parts.splice(other, 1);
    offers.splice(other, 1);
    if (parts.length < 2) break;
    const k = other < best ? best - 1 : best;
    offers[k] = offerAt(k);
    const before = (k + parts.length - 1) % parts.length;
    offers[before] = offerAt(before);
  }
  return balanceJunctions({ points, parent, leaf: goals.map((_, k) => k + 1) }, alpha);
}

/** This function gives the highways of the branched transport trees (NAT-012), with one tree for each source node. */
export function branchedPlan(input: HighwayInput, o: Readonly<BranchedOptions>): HighwayPlan {
  return fanPlan(input, o, (fan) => treePaths(fan, branchedTree(fan.root, fan.goals, o.alpha)));
}
