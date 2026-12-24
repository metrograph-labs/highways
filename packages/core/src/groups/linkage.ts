/**
 * The merge of the nodes from the bottom up. The grouping rules that join the most similar neighbours share this code.
 */
import type { Point } from "../geom.ts";
import type { Node } from "../model.ts";
import type { Section } from "../sections.ts";
import { MinHeap } from "../visibility.ts";
import { mergedSections } from "./merge.ts";
import { Joins, neighbourPairs, type NeighbourPair } from "./neighbours.ts";

/** This function gives the numbers of groups of the levels, from the most to the fewest: `n / r`, `n / r^2` and so on. The last number is 2 or more. */
export function levelCounts(n: number, ratio: number): number[] {
  const out: number[] = [];
  for (let k = n / ratio; Math.round(k) >= 2; k /= ratio) if (Math.round(k) < (out[out.length - 1] ?? n)) out.push(Math.round(k));
  return out;
}

/** This function gives the tree of sections of a list of merges. The levels cut the merge tree at each number of groups of `counts`, from the most groups to the fewest. */
export function treeOfMerges(nodes: readonly Node[], merges: readonly NeighbourPair[], counts: readonly number[]): Section {
  const joins = new Joins(nodes.length);
  const levels: Int32Array[] = [];
  let groups = nodes.length;
  for (const [a, b] of merges) {
    joins.join(a, b);
    groups--;
    if (groups === counts[levels.length]) levels.push(Int32Array.from(nodes, (_, i) => joins.root(i)));
  }
  return mergedSections(nodes, levels.reverse());
}

/**
 * This function gives the links of the Delaunay graph, where the points at one place make a path. In the graph, the first of these points has a link to each of the others.
 * Groups that merge along that star grow by one point at a time. Along a path, they merge in pairs, so a pile of boxes gives groups of near one size.
 */
export function mergePairs(points: readonly Point[]): NeighbourPair[] {
  const last = new Map<number, number>();
  return neighbourPairs(points, 0).map(([a, b]) => {
    if (points[a]!.x !== points[b]!.x || points[a]!.y !== points[b]!.y) return [a, b];
    const from = last.get(a) ?? a;
    last.set(a, b);
    return [from, b];
  });
}

/** The weight of the size of a merge against the similarity. It breaks ties only: of two equal pairs, the smaller groups merge first. */
const SIZE = 1e-6;

/**
 * This function gives the merges of the nodes in their order. The two groups with the highest similarity merge first, and only two groups that touch in `pairs` merge.
 * Of two equal pairs, the smaller groups merge first, and then the lower numbers. So a tie gives groups of near one size.
 * The function `similarity` reads two groups by their numbers. The function `join` adds the group `gone` to the group `kept`, so the caller keeps the sums of each group.
 */
export function mergeNeighbours(count: number, pairs: readonly NeighbourPair[], similarity: (a: number, b: number) => number, join: (kept: number, gone: number) => void): NeighbourPair[] {
  const touch = Array.from({ length: count }, () => new Set<number>());
  for (const [a, b] of pairs) {
    touch[a]!.add(b);
    touch[b]!.add(a);
  }
  const size = new Float64Array(count).fill(1);
  const stamp = new Int32Array(count);
  const alive = new Uint8Array(count).fill(1);
  const heap = new MinHeap();
  const list: (readonly [number, number, number])[] = [];
  const push = (a: number, b: number): void => {
    list.push([Math.min(a, b), Math.max(a, b), stamp[a]! + stamp[b]!]);
    heap.push(-similarity(a, b) + (SIZE * (size[a]! + size[b]!)) / count, list.length - 1);
  };
  for (const [a, b] of pairs) push(a, b);
  const out: NeighbourPair[] = [];
  while (heap.size > 0) {
    let [a, b, at] = list[heap.pop()]!;
    // The stamp of a group only grows, so an old pair never has the sum of the two stamps.
    if (!alive[a] || !alive[b] || at !== stamp[a]! + stamp[b]!) continue;
    out.push([a, b]);
    if (touch[a]!.size < touch[b]!.size) [a, b] = [b, a];
    join(a, b);
    touch[a]!.delete(b);
    for (const c of touch[b]!) {
      if (c === a) continue;
      touch[c]!.delete(b);
      touch[c]!.add(a);
      touch[a]!.add(c);
    }
    size[a]! += size[b]!;
    alive[b] = 0;
    stamp[a]!++;
    for (const c of touch[a]!) push(a, c);
  }
  return out;
}
