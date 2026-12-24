import { dist, polylineLength, type Point } from "../geom.ts";
import { WayFinder } from "../ways.ts";
import { firstRoutes } from "./base.ts";
import { rootOf } from "./knee/root.ts";
import type { HighwayInput, HighwayPlan } from "./model.ts";
import { edgePlugs, sharedStretches, type KeyedWay } from "./stretches.ts";

/** The options that each tree strategy of a fan has. A fan is the set of the edges from one source node. */
export interface FanOptions {
  /** An edge rides the tree only when its path in the tree is this many times its first route or less. The default is 1.5. */
  readonly detour: number;
  /** A stretch of a tree with fewer edges than this number is not a highway. The default is 2. */
  readonly minSize: number;
}

/** One fan: the way finder of its board, the root of its tree and the end of each edge. */
export interface SourceFan {
  readonly finder: WayFinder;
  readonly root: Point;
  readonly goals: readonly Point[];
}

/**
 * This function gives the highways of one tree for each source node with two edges or more.
 * The root of a tree is the out point of the plug nearest the center of the targets. Each edge has a lead from its own plug to the root.
 * The function `paths` gives the path from the root to each goal, or `undefined` for an edge that takes no part.
 * Each edge takes its path in the tree when that path is short enough. The stretches that `minSize` edges or more share become highways.
 */
export function fanPlan(input: HighwayInput, o: Readonly<FanOptions>, paths: (fan: SourceFan) => readonly (readonly Point[] | undefined)[]): HighwayPlan {
  const finder = new WayFinder(input.graph.nodes);
  const first = firstRoutes(input);
  const groups = new Map<string, { edge: string; s: Point; t: Point; base: number }[]>();
  for (const p of edgePlugs(input.graph)) {
    const s = finder.out(p.ps);
    const t = finder.out(p.pt);
    const route = first.get(p.edge.id);
    const source = p.edge.source.node;
    const item = { edge: p.edge.id, s, t, base: route ? polylineLength(route) : dist(s, t) };
    const list = groups.get(source);
    if (list) list.push(item);
    else groups.set(source, [item]);
  }
  const ways: KeyedWay[] = [];
  for (const source of [...groups.keys()].sort()) {
    const list = groups.get(source)!;
    if (list.length < 2) continue;
    const goals = list.map((e) => e.t);
    const { root, leads } = rootOf(finder, list.map((e) => e.s), goals);
    const tails = paths({ finder, root, goals });
    list.forEach((e, i) => {
      const tail = tails[i];
      const lead = leads[i];
      if (!tail || !lead) return;
      const points = [...lead, ...tail.slice(1)];
      if (points.length < 2 || polylineLength(points) > o.detour * e.base) return;
      ways.push({ edge: e.edge, key: source, points });
    });
  }
  return sharedStretches(ways, { minSize: Math.max(2, Math.floor(o.minSize)) });
}
