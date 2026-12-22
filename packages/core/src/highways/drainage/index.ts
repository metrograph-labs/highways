/**
 * The highway strategy `drainage` (NAT-011): the optimal channel networks of Rinaldo and others (1992), a model of river basins.
 * The channels are links of the corner graph. A channel with the flow `Q` costs `Q^gamma` for each unit of length, so heavy flows merge into trunks.
 */
import { dist, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { MinHeap, type CornerGraph } from "../../visibility.ts";
import { fanPlan, type FanOptions } from "../fan-plan.ts";
import { treePaths, type FanTree } from "../fan-tree.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";

/** The options of the highway strategy `drainage` (NAT-011). */
export interface DrainageOptions extends FanOptions {
  /** The exponent of the flow in the cost of a channel, from 0 to 1. With 1, the shortest ways are the best ones. The default is 0.5. */
  readonly gamma: number;
  /** The most passes over the points of the network, from 0 to 50. With 0, the network keeps the shortest ways. The default is 20. */
  readonly sweeps: number;
}

/** The default options of the strategy `drainage`. */
export const DRAINAGE_DEFAULTS: Readonly<DrainageOptions> = Object.freeze({ gamma: 0.5, sweeps: 20, detour: 1.5, minSize: 2 });

/** The declarations of the options of the highway strategy `drainage` (NAT-011). */
export const DRAINAGE_SCHEMA: OptionSchema<DrainageOptions> = {
  gamma: { type: "number", min: 0, max: 1, step: 0.05, default: 0.5, describe: "The exponent of the flow in the cost of a channel. With 1, the shortest ways are the best ones." },
  sweeps: { type: "integer", min: 0, max: 50, step: 5, default: 20, describe: "The most passes over the points of the network. With 0, the network keeps the shortest ways." },
  detour: { type: "number", min: 1.1, max: 3, step: 0.1, default: 1.5, describe: "An edge rides the tree only when its path in the tree is this many times its first route or less." },
  minSize: { type: "integer", min: 2, max: 10, step: 1, default: 2, describe: "A stretch of a tree with fewer edges is not a highway." },
};

/** The network of one fan: the next point of each point on its way to the outlet, and the flow of each point. The next point of the outlet is -1, and of a point with no way -2. */
export interface Drainage {
  readonly next: Int32Array;
  readonly flow: Float64Array;
}

/** This function gives the energy of a network: the sum of `flow^gamma × length` over its channels. */
export function drainageEnergy(corners: CornerGraph, d: Drainage, gamma: number): number {
  let sum = 0;
  d.next.forEach((n, i) => {
    if (n >= 0 && d.flow[i]! > 0) sum += d.flow[i]! ** gamma * dist(corners.points[i]!, corners.points[n]!);
  });
  return sum;
}

/**
 * This function gives the drainage network of the corner graph with one outlet, where each corner of `sources` gives one unit of flow.
 * The network starts with the shortest ways. A local move changes the next point of one point and takes its whole flow along.
 * Each move takes the next point with the least energy, and only a move that lowers the energy counts. The sweeps stop when no point moves.
 */
export function drainageNetwork(corners: CornerGraph, outlet: number, sources: readonly number[], o: Readonly<Pick<DrainageOptions, "gamma" | "sweeps">>): Drainage {
  const n = corners.points.length;
  const far = new Float64Array(n).fill(Infinity);
  const next = new Int32Array(n).fill(-2);
  const flow = new Float64Array(n);
  const length = (i: number, j: number): number => dist(corners.points[i]!, corners.points[j]!);
  const done = new Uint8Array(n);
  const heap = new MinHeap();
  far[outlet] = 0;
  next[outlet] = -1;
  heap.push(0, outlet);
  while (heap.size > 0) {
    const i = heap.pop();
    if (done[i]) continue;
    done[i] = 1;
    for (const j of corners.neighbours(i)) {
      const g = far[i]! + length(i, j);
      if (done[j] || g >= far[j]!) continue;
      far[j] = g;
      next[j] = i;
      heap.push(g, j);
    }
  }
  const send = (from: number, q: number): void => {
    for (let v = from; next[v]! >= 0; v = next[v]!) flow[v] = flow[v]! + q;
  };
  for (const s of sources) if (next[s] !== -2) send(s, 1);
  for (let sweep = 0; sweep < o.sweeps; sweep++) {
    let moved = false;
    for (let v = 0; v < n; v++) {
      const q = flow[v]!;
      if (q <= 0) continue;
      const old = next[v]!;
      send(v, -q);
      /** This function gives the energy that the flow of `v` adds when `v` drains to `first`. It is infinite when that way comes back to `v`. */
      const energy = (first: number): number => {
        let sum = q ** o.gamma * length(v, first);
        for (let u = first; next[u]! >= 0; u = next[u]!) {
          if (u === v) return Infinity;
          sum += ((flow[u]! + q) ** o.gamma - flow[u]! ** o.gamma) * length(u, next[u]!);
        }
        return sum;
      };
      let best = old;
      let least = energy(old);
      for (const j of corners.neighbours(v)) {
        if (j === old || next[j] === -2) continue;
        const e = energy(j);
        if (e < least - 1e-9) [best, least] = [j, e];
      }
      next[v] = best;
      send(v, q);
      if (best !== old) moved = true;
    }
    if (!moved) break;
  }
  return { next, flow };
}

/** This function gives the drainage tree of a fan. Each goal drains from the corner nearest to it to the corner nearest to the root. */
export function drainageTree(corners: CornerGraph, root: Point, goals: readonly Point[], o: Readonly<Pick<DrainageOptions, "gamma" | "sweeps">>): FanTree {
  const points: Point[] = [root];
  const parent: number[] = [-1];
  const outlet = corners.nearest(root);
  const sources = goals.map((g) => corners.nearest(g));
  const at = new Map<number, number>();
  const next = outlet < 0 ? undefined : drainageNetwork(corners, outlet, sources.filter((s) => s >= 0), o).next;
  /** This function gives the point of the tree for a corner, and adds the channel from that corner to the outlet first. */
  const pointOf = (corner: number): number => {
    const way: number[] = [];
    let v = corner;
    while (v >= 0 && !at.has(v)) {
      way.push(v);
      v = next![v]!;
    }
    let up = v >= 0 ? at.get(v)! : 0;
    for (const c of way.reverse()) {
      points.push(corners.points[c]!);
      parent.push(up);
      at.set(c, (up = points.length - 1));
    }
    return up;
  };
  const leaf = goals.map((g, k) => {
    const s = sources[k]!;
    const up = next && s >= 0 && next[s] !== -2 ? pointOf(s) : 0;
    points.push(g);
    parent.push(up);
    return points.length - 1;
  });
  return { points, parent, leaf };
}

/** This function gives the highways of the drainage networks (NAT-011), with one network for each source node. */
export function drainagePlan(input: HighwayInput, o: Readonly<DrainageOptions>): HighwayPlan {
  return fanPlan(input, o, (fan) => treePaths(fan, drainageTree(fan.finder.corners, fan.root, fan.goals, o)));
}
