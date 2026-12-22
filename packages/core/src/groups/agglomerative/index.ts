import { orient2dSign } from "@mark1russell7/predicates";
import { center, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import { MinHeap } from "../../visibility.ts";
import { mergedSections } from "../merge.ts";
import { Joins, neighbourPairs, squared } from "../neighbours.ts";

/** The distance of two groups of the rule `agglomerative`. */
export type GroupLinkage = "ward" | "average" | "single" | "complete";

/** The options of the grouping rule `agglomerative` (P2 and M2 of GRP-R). */
export interface AgglomerativeOptions {
  /**
   * The distance of two groups, from the squared distances of their nodes. The value `ward` is the growth of the sum of the squared distances to the mean.
   * The value `average` is the mean over the pairs, `single` is the nearest pair of neighbours, and `complete` is the farthest pair. The default is `ward`.
   */
  readonly linkage?: GroupLinkage;
  /**
   * The weight of the edges in the distance (`α`), from 0 to 1. Two nodes with an edge have the distance 0 on the edges, and two nodes without one have the distance 1.
   * With 0, the rule reads the positions only. The default is 0.
   */
  readonly alpha?: number;
  /**
   * The number of nearest centers that are the neighbours of each node (`κ`). With 0, the neighbours are the links of the Delaunay graph of the centers.
   * Only two groups that touch in this graph merge, so each group is one region. The default is 0.
   */
  readonly neighbours?: number;
  /** The level ratio (`r`): each level has this many times fewer groups than the level below it. The default is 4. */
  readonly ratio?: number;
}

/** The default values of `AgglomerativeOptions`. */
export const AGGLOMERATIVE_DEFAULTS: Readonly<Required<AgglomerativeOptions>> = Object.freeze({ linkage: "ward", alpha: 0, neighbours: 0, ratio: 4 });

/** This function gives the numbers of groups of the levels, from the most to the fewest: `n / r`, `n / r^2` and so on, while the number is 2 or more. */
function levelCounts(n: number, ratio: number): number[] {
  const out: number[] = [];
  for (let k = n / ratio; Math.round(k) >= 2; k /= ratio) if (Math.round(k) < (out[out.length - 1] ?? n)) out.push(Math.round(k));
  return out;
}

/**
 * This function gives the merges of the nodes in their order. Each merge is a pair of nodes: a node of each group.
 * The two groups with the lowest distance merge first, and the lower numbers win a tie. A group reads its sums only, so each distance costs `O(1)`.
 */
function merges(centers: readonly Point[], edges: readonly (readonly [number, number])[], o: Readonly<Required<AgglomerativeOptions>>): [number, number][] {
  const n = centers.length;
  const alpha = Math.min(1, Math.max(0, o.alpha));
  const pairs = neighbourPairs(centers, o.neighbours);
  // The unit of the squared distances is the mean over the graph of neighbours. Then `alpha` mixes two values of one size.
  const unit = pairs.reduce((s, [a, b]) => s + squared(centers[a]!, centers[b]!), 0) / Math.max(1, pairs.length) || 1;
  // The sums of each group: the number of nodes, the coordinates, the squared distances to the origin, and the edges inside.
  const size = new Float64Array(n).fill(1);
  const mid = { x: centers.reduce((s, c) => s + c.x, 0) / n, y: centers.reduce((s, c) => s + c.y, 0) / n };
  const sx = Float64Array.from(centers, (c) => c.x - mid.x);
  const sy = Float64Array.from(centers, (c) => c.y - mid.y);
  const sq = Float64Array.from(centers, (c) => squared(c, mid));
  const inside = new Float64Array(n);
  // The groups that touch each group, with the smallest squared distance of a pair of neighbours, and the number of edges to each other group.
  const touch: Map<number, number>[] = centers.map(() => new Map());
  const links: Map<number, number>[] = centers.map(() => new Map());
  const far: Point[][] = o.linkage === "complete" ? centers.map((c) => [c]) : [];
  for (const [a, b] of pairs) {
    const d = squared(centers[a]!, centers[b]!);
    touch[a]!.set(b, d);
    touch[b]!.set(a, d);
  }
  if (alpha > 0)
    for (const [a, b] of edges) {
      links[a]!.set(b, 1);
      links[b]!.set(a, 1);
    }

  const distance = (a: number, b: number): number => {
    const na = size[a]!;
    const nb = size[b]!;
    const w = links[a]!.get(b) ?? 0;
    let place: number;
    let link: number;
    if (o.linkage === "single") {
      place = touch[a]!.get(b)!;
      link = w > 0 ? 0 : 1;
    } else if (o.linkage === "complete") {
      place = 0;
      for (const p of far[a]!) for (const q of far[b]!) place = Math.max(place, squared(p, q));
      link = w === na * nb ? 0 : 1;
    } else {
      const dx = sx[a]! / na - sx[b]! / nb;
      const dy = sy[a]! / na - sy[b]! / nb;
      const means = dx * dx + dy * dy;
      const between = 1 - w / (na * nb);
      if (o.linkage === "average") {
        const spread = (i: number, k: number): number => Math.max(0, sq[i]! / k - (sx[i]! * sx[i]! + sy[i]! * sy[i]!) / (k * k));
        place = means + spread(a, na) + spread(b, nb);
        link = between;
      } else {
        // The criterion of Ward from the distances of the pairs: the mean between the groups less one half of the mean inside each group.
        const own = (i: number, k: number): number => (k * k - k - 2 * inside[i]!) / (k * k);
        const f = (na * nb) / (na + nb);
        place = f * means;
        link = f * (between - own(a, na) / 2 - own(b, nb) / 2);
      }
    }
    return (1 - alpha) * (place / unit) + alpha * link;
  };

  const heap = new MinHeap();
  const from: number[] = [];
  const to: number[] = [];
  const stamps: number[] = [];
  const stamp = new Int32Array(n);
  const alive = new Uint8Array(n).fill(1);
  const push = (a: number, b: number): void => {
    from.push(Math.min(a, b));
    to.push(Math.max(a, b));
    stamps.push(stamp[a]! + stamp[b]!);
    heap.push(distance(a, b), from.length - 1);
  };
  for (const [a, b] of pairs) push(a, b);
  /** This function moves the entries of the group `b` in the maps to the group `a`. The function `mix` joins two values of one group. */
  const move = (maps: Map<number, number>[], a: number, b: number, mix: (x: number, y: number) => number): void => {
    maps[a]!.delete(b);
    for (const [c, v] of maps[b]!) {
      if (c === a) continue;
      const own = maps[a]!.get(c);
      const both = own === undefined ? v : mix(own, v);
      maps[a]!.set(c, both);
      maps[c]!.delete(b);
      maps[c]!.set(a, both);
    }
    maps[b] = new Map();
  };
  const out: [number, number][] = [];
  while (heap.size > 0) {
    const at = heap.pop();
    let a = from[at]!;
    let b = to[at]!;
    // The stamp of a group only grows, so an old pair never has the sum of the two stamps.
    if (!alive[a] || !alive[b] || stamps[at] !== stamp[a]! + stamp[b]!) continue;
    out.push([a, b]);
    // The group with more neighbours stays, so each move is short.
    if (touch[a]!.size < touch[b]!.size) [a, b] = [b, a];
    inside[a]! += inside[b]! + (links[a]!.get(b) ?? 0);
    move(touch, a, b, Math.min);
    move(links, a, b, (x, y) => x + y);
    size[a]! += size[b]!;
    sx[a]! += sx[b]!;
    sy[a]! += sy[b]!;
    sq[a]! += sq[b]!;
    if (o.linkage === "complete") {
      far[a] = corners([...far[a]!, ...far[b]!]);
      far[b] = [];
    }
    alive[b] = 0;
    stamp[a]!++;
    for (const c of touch[a]!.keys()) push(a, c);
  }
  return out;
}

/** This function gives the points that can be the farthest from another point: the corners of the convex hull. */
function corners(points: Point[]): Point[] {
  if (points.length < 4) return points;
  const list = points.sort((p, q) => p.x - q.x || p.y - q.y);
  const half = (from: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of from) {
      for (let k = out.length; k >= 2; k--) {
        const a = out[k - 2]!;
        const b = out[k - 1]!;
        if (orient2dSign(a.x, a.y, b.x, b.y, p.x, p.y) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(list), ...half([...list].reverse())];
}

/**
 * This function gives the tree of sections of the grouping rule `agglomerative`: the contiguous merge of groups from the bottom up (P2 and M2 of GRP-R).
 * Each node starts as a group. The two nearest groups that touch in the graph of neighbours merge, again and again. The merge tree nests by its design.
 * The levels cut this tree at `n / ratio` groups, `n / ratio^2` groups and so on. A board that is too small for a level of two groups gives the root alone.
 *
 * Each group is one region of the graph of neighbours. The region has any shape, so the boxes of two groups can overlap (G5).
 */
export function agglomerativeGroups(graph: Graph, options: AgglomerativeOptions = {}): Section {
  const o: Required<AgglomerativeOptions> = { ...AGGLOMERATIVE_DEFAULTS, ...options };
  const nodes = graph.nodes;
  const counts = levelCounts(nodes.length, Math.max(1.5, o.ratio));
  if (counts.length === 0) return mergedSections(nodes, []);
  const index = new Map(nodes.map((v, i) => [v.id, i]));
  const edges: [number, number][] = [];
  for (const e of graph.edges) {
    const a = index.get(e.source.node);
    const b = index.get(e.target.node);
    if (a !== undefined && b !== undefined && a !== b) edges.push([a, b]);
  }
  const joins = new Joins(nodes.length);
  const levels: Int32Array[] = [];
  let groups = nodes.length;
  for (const [a, b] of merges(nodes.map((v) => center(v.box)), edges, o)) {
    joins.join(a, b);
    groups--;
    if (groups === counts[levels.length]) levels.push(Int32Array.from(nodes, (_, i) => joins.root(i)));
  }
  return mergedSections(nodes, levels.reverse());
}
