/**
 * The highway strategy `colonies` (NAT-015): the space colonization of Runions and others (2005, 2007), a model of the veins of a leaf.
 * The targets are attractors. The tree grows in small steps toward the mean direction of the attractors that each of its points holds.
 */
import { dist, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { fanPlan, type FanOptions } from "../fan-plan.ts";
import { treePaths, type FanTree } from "../fan-tree.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";

/** The options of the highway strategy `colonies` (NAT-015). */
export interface ColonyOptions extends FanOptions {
  /** The length of one step of growth, as a share of the distance from the root to the farthest target. The default is 0.05. */
  readonly step: number;
  /** A target joins the tree when a point of the tree is this many steps from it or nearer. The default is 1. */
  readonly kill: number;
}

/** The default options of the strategy `colonies`. */
export const COLONY_DEFAULTS: Readonly<ColonyOptions> = Object.freeze({ step: 0.05, kill: 1, detour: 1.5, minSize: 2 });

/** The declarations of the options of the highway strategy `colonies` (NAT-015). */
export const COLONY_SCHEMA: OptionSchema<ColonyOptions> = {
  step: { type: "number", min: 0.01, max: 0.25, step: 0.01, default: 0.05, describe: "The length of one step of growth, as a share of the distance from the root to the farthest target." },
  kill: { type: "number", min: 0.5, max: 4, step: 0.5, default: 1, describe: "A target joins the tree when a point of the tree is this many steps from it or nearer." },
  detour: { type: "number", min: 1.1, max: 3, step: 0.1, default: 1.5, describe: "An edge rides the tree only when its path in the tree is this many times its first route or less." },
  minSize: { type: "integer", min: 2, max: 10, step: 1, default: 2, describe: "A stretch of a tree with fewer edges is not a highway." },
};

/**
 * This function gives the space colonization tree of a fan. In each round, each target pulls the point of the tree nearest to it.
 * A point grows one step toward the mean direction of its targets. A target joins the tree at the point that comes near it.
 * Two opposite targets can hold a point in place. The point then grows toward its first target only, so each round makes progress.
 * The rounds have a limit. After it, each target that is left joins the nearest point of the tree.
 */
export function colonyTree(root: Point, goals: readonly Point[], o: Readonly<Pick<ColonyOptions, "step" | "kill">>): FanTree {
  const points: Point[] = [root];
  const parent: number[] = [-1];
  const leaf = new Array<number>(goals.length).fill(0);
  const step = Math.max(1e-3, o.step) * goals.reduce((m, g) => Math.max(m, dist(root, g)), 0);
  const near = goals.map(() => 0);
  const gap = goals.map((g) => dist(root, g));
  const live = new Set(goals.map((_, k) => k));
  const join = (k: number): void => {
    points.push(goals[k]!);
    parent.push(near[k]!);
    leaf[k] = points.length - 1;
    live.delete(k);
  };
  for (const k of [...live]) if (gap[k]! <= o.kill * step) join(k);
  const grown = new Set<string>();
  // A straight line to the farthest target takes `1 / step` rounds. The limit gives room for the turns and for targets on many sides.
  const limit = Math.ceil(8 / Math.max(1e-3, o.step));
  for (let round = 0; round < limit && live.size > 0; round++) {
    const held = new Map<number, number[]>();
    for (const k of live) {
      const list = held.get(near[k]!);
      if (list) list.push(k);
      else held.set(near[k]!, [k]);
    }
    const fresh: number[] = [];
    for (const [v, list] of held) {
      const from = points[v]!;
      const toward = (ks: readonly number[]): Point | undefined => {
        let x = 0;
        let y = 0;
        for (const k of ks) {
          x += (goals[k]!.x - from.x) / gap[k]!;
          y += (goals[k]!.y - from.y) / gap[k]!;
        }
        const n = Math.sqrt(x * x + y * y);
        return n < 1e-6 ? undefined : { x: from.x + (step * x) / n, y: from.y + (step * y) / n };
      };
      const key = (p: Point): string => `${String(v)}|${p.x.toFixed(6)}|${p.y.toFixed(6)}`;
      let to = toward(list);
      if (!to || grown.has(key(to))) to = toward([list[0]!]);
      if (!to || grown.has(key(to))) continue;
      grown.add(key(to));
      points.push(to);
      parent.push(v);
      fresh.push(points.length - 1);
    }
    if (fresh.length === 0) break;
    for (const k of [...live]) {
      for (const i of fresh) {
        const d = dist(points[i]!, goals[k]!);
        if (d < gap[k]!) [gap[k], near[k]] = [d, i];
      }
      if (gap[k]! <= o.kill * step) join(k);
    }
  }
  for (const k of [...live]) join(k);
  return { points, parent, leaf };
}

/** This function gives the highways of the space colonization trees (NAT-015), with one tree for each source node. */
export function colonyPlan(input: HighwayInput, o: Readonly<ColonyOptions>): HighwayPlan {
  return fanPlan(input, o, (fan) => treePaths(fan, colonyTree(fan.root, fan.goals, o)));
}
