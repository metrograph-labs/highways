/**
 * The grouping rule `corridors` (WILD-007): the edges go first. Two nodes are similar when their edges use the same corridors of the board, and similar neighbours merge.
 */
import { center, dist, type Point } from "../../geom.ts";
import { levelLinks, type ItemPair } from "../../levels.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { levelCounts, mergeNeighbours, mergePairs, treeOfMerges } from "../linkage.ts";
import { mergedSections } from "../merge.ts";
import { squared } from "../neighbours.ts";

/** The options of the grouping rule `corridors`. */
export interface CorridorGroupOptions {
  /** The side of a cell of the board, in means of the short sides of the boxes. The default is 4. */
  readonly cell: number;
  /** The weight of the positions against the corridors. With 0, only the corridors count. The default is 0.5. */
  readonly place: number;
  /** The level ratio: each level has this many times fewer groups than the level below it. The default is 4. */
  readonly ratio: number;
}

/** The default options of the grouping rule `corridors`. */
export const CORRIDOR_GROUP_DEFAULTS: Readonly<CorridorGroupOptions> = Object.freeze({ cell: 4, place: 0.5, ratio: 4 });

/** The declarations of the options of the grouping rule `corridors` (WILD-007). */
export const CORRIDOR_GROUP_SCHEMA: OptionSchema<CorridorGroupOptions> = {
  cell: { type: "number", min: 2, max: 8, step: 1, marks: [2, 4, 8], default: 4, describe: "The side of a cell of the board, in means of the short sides of the boxes." },
  place: { type: "number", min: 0, max: 1, step: 0.1, marks: [0, 0.5, 1], default: 0.5, describe: "The weight of the positions against the corridors." },
  ratio: { type: "number", min: 2, max: 8, step: 0.5, marks: [2, 4, 8], default: 4, describe: "Each level has this many times fewer groups than the level below it." },
};

/** This function gives the keys of the cells that a polyline touches. It reads the polyline at steps of one half of a cell. */
export function touchedCells(points: readonly Point[], cell: number): Set<string> {
  const out = new Set<string>();
  const add = (x: number, y: number): unknown => out.add(`${Math.floor(x / cell)},${Math.floor(y / cell)}`);
  points.forEach((q, i) => {
    add(q.x, q.y);
    const p = points[i - 1];
    if (!p) return;
    const parts = Math.ceil((2 * dist(p, q)) / cell);
    for (let k = 1; k < parts; k++) add(p.x + ((q.x - p.x) * k) / parts, p.y + ((q.y - p.y) * k) / parts);
  });
  return out;
}

/**
 * This function gives the tree of sections of the grouping rule `corridors`. Each edge takes the way of `levelLinks` around the boxes of all nodes.
 * The vector of a node counts the cells that the ways of its edges touch. A cell that many nodes use has less weight: the weight is `1 - users / n`.
 * The similarity of two groups mixes the mean cosine of these vectors with the nearness of the centers. `mergeNeighbours` merges the best pair.
 */
export function corridorGroups(graph: Graph, options: Partial<CorridorGroupOptions> = {}): Section {
  const o = { ...CORRIDOR_GROUP_DEFAULTS, ...options };
  const { nodes } = graph;
  const n = nodes.length;
  const counts = levelCounts(n, Math.max(1.5, o.ratio));
  if (counts.length === 0) return mergedSections(nodes, []);
  const index = new Map(nodes.map((v, i) => [v.id, i]));
  const joined = new Map<string, ItemPair>();
  for (const e of graph.edges) {
    const [source, target] = [e.source.node, e.target.node];
    if (source === target || !index.has(source) || !index.has(target)) continue;
    const key = `${source}\u0000${target}`;
    joined.set(key, { source, target, count: (joined.get(key)?.count ?? 0) + 1 });
  }
  const side = (nodes.reduce((s, v) => s + Math.min(v.box.w, v.box.h), 0) / n) * o.cell || 1;
  const vectors: Map<string, number>[] = nodes.map(() => new Map());
  for (const l of levelLinks(nodes.map((v) => ({ id: v.id, box: v.box, nodes: [v.id] })), [...joined.values()]))
    for (const cell of touchedCells(l.points, side)) for (const id of [l.source, l.target]) vectors[index.get(id)!]!.set(cell, (vectors[index.get(id)!]!.get(cell) ?? 0) + l.count);
  const users = new Map<string, number>();
  for (const v of vectors) for (const cell of v.keys()) users.set(cell, (users.get(cell) ?? 0) + 1);
  for (const v of vectors) {
    for (const [cell, count] of v) v.set(cell, count * (1 - users.get(cell)! / n));
    const length = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));
    if (length > 0) for (const [cell, x] of v) v.set(cell, x / length);
  }
  const centers = nodes.map((v) => center(v.box));
  const pairs = mergePairs(centers);
  const unit = pairs.reduce((s, [a, b]) => s + squared(centers[a]!, centers[b]!), 0) / Math.max(1, pairs.length) || 1;
  // The sums of each group. The product of two sums of unit vectors, over the number of the pairs, is the mean cosine of the pairs.
  const size = new Array<number>(n).fill(1);
  const sum = centers.map((c) => ({ x: c.x, y: c.y }));
  const similarity = (a: number, b: number): number => {
    const [small, large] = vectors[a]!.size < vectors[b]!.size ? [vectors[a]!, vectors[b]!] : [vectors[b]!, vectors[a]!];
    let product = 0;
    for (const [cell, x] of small) product += x * (large.get(cell) ?? 0);
    const mean = (i: number): Point => ({ x: sum[i]!.x / size[i]!, y: sum[i]!.y / size[i]! });
    return ((1 - o.place) * product) / (size[a]! * size[b]!) + o.place / (1 + squared(mean(a), mean(b)) / unit);
  };
  const merges = mergeNeighbours(n, pairs, similarity, (kept, gone) => {
    if (vectors[kept]!.size < vectors[gone]!.size) [vectors[kept], vectors[gone]] = [vectors[gone]!, vectors[kept]!];
    for (const [cell, x] of vectors[gone]!) vectors[kept]!.set(cell, (vectors[kept]!.get(cell) ?? 0) + x);
    vectors[gone] = new Map();
    size[kept]! += size[gone]!;
    sum[kept] = { x: sum[kept]!.x + sum[gone]!.x, y: sum[kept]!.y + sum[gone]!.y };
  });
  return treeOfMerges(nodes, merges, counts);
}
