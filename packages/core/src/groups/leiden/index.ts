import { random as randomOf, type Random } from "@mark1russell7/rigor-generators";
import { center } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import { mergedSections } from "../merge.ts";
import { Joins, neighbourPairs, type NeighbourPair } from "../neighbours.ts";

/** The options of the grouping rule `leiden` (L2 and M3 of GRP-R). */
export interface LeidenOptions {
  /** The resolution of the modularity (`γ`). A larger value gives smaller groups. The default is 1. */
  readonly resolution?: number;
  /** The share of the weight that the pairs of near nodes get, from 0 to 1. The edges of the graph get the rest. With 0, the rule reads the edges only. The default is 0.3. */
  readonly spatial?: number;
  /** The number of nearest centers that are near a node (`κ`). With 0, the near nodes are the links of the Delaunay graph of the centers. The default is 8. */
  readonly neighbours?: number;
  /** With `true`, each group splits into its connected parts in the graph of near nodes. Thus each group is one region. The default is `true`. */
  readonly contiguous?: boolean;
  /** The seed of the order of the nodes. The default is 1. */
  readonly seed?: number;
  /** The number of seeds. With more than 1, the groups are the consensus of the runs of these seeds. The default is 1. */
  readonly runs?: number;
}

/** The default values of `LeidenOptions`. */
export const LEIDEN_DEFAULTS: Readonly<Required<LeidenOptions>> = Object.freeze({ resolution: 1, spatial: 0.3, neighbours: 8, contiguous: true, seed: 1, runs: 1 });

/** The smallest gain of modularity that moves a node. It stops moves that only the rounding makes. */
const GAIN = 1e-12;

/** Two levels differ by this factor in their number of groups, or more. A level with nearly the groups of its neighbour shows nothing new. */
const STEP = 2;

/** The most rounds of the consensus. */
const ROUNDS = 4;

/** A weighted graph. The sum of the strengths of the nodes is 1 for each graph of one run. */
interface Weighted {
  /** The weight of the link to each other node. */
  readonly links: readonly Map<number, number>[];
  /** The sum of the weights at each node. A link inside a merged node counts at both its ends. */
  readonly strength: Float64Array;
}

/** This function makes a weighted graph from weighted pairs, with a sum of 1 for the strengths. A graph without weight gives `undefined`. */
function weigh(n: number, pairs: readonly (readonly [number, number, number])[]): Weighted | undefined {
  const total = 2 * pairs.reduce((s, p) => s + p[2], 0);
  if (!(total > 0)) return undefined;
  const links = Array.from({ length: n }, () => new Map<number, number>());
  const strength = new Float64Array(n);
  for (const [a, b, weight] of pairs) {
    if (!(weight > 0)) continue;
    const w = weight / total;
    links[a]!.set(b, (links[a]!.get(b) ?? 0) + w);
    links[b]!.set(a, (links[b]!.get(a) ?? 0) + w);
    strength[a]! += w;
    strength[b]! += w;
  }
  return { links, strength };
}

/** This function gives the numbers of the groups as 0, 1, 2 and so on, in the order of their first member, and the count of the groups. */
function renumber(of: ArrayLike<number>): { of: Int32Array; count: number } {
  const ids = new Map<number, number>();
  const out = Int32Array.from(of, (g) => {
    let id = ids.get(g);
    if (id === undefined) ids.set(g, (id = ids.size));
    return id;
  });
  return { of: out, count: ids.size };
}

/** This function moves each node to the group with the largest gain of modularity, until no node has a move with a gain. It changes `group`. */
function moveNodes(graph: Weighted, group: Int32Array, gamma: number, random: Random): void {
  const n = group.length;
  const strength = new Float64Array(n);
  const members = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    strength[group[i]!]! += graph.strength[i]!;
    members[group[i]!]!++;
  }
  const empty: number[] = [];
  for (let g = 0; g < n; g++) if (members[g] === 0) empty.push(g);
  const queued = new Uint8Array(n);
  // A group that gets a node becomes worse for its other nodes, and only the neighbours of the node go back to the queue. Thus the passes stop only after one full pass without a move.
  for (let moved = true; moved; ) {
    moved = false;
    const queue = random.shuffle([...group.keys()]);
    queued.fill(1);
    for (let at = 0; at < queue.length; at++) {
      const i = queue[at]!;
      queued[i] = 0;
      const own = group[i]!;
      const d = graph.strength[i]!;
      const to = new Map<number, number>([[own, 0]]);
      for (const [j, w] of graph.links[i]!) to.set(group[j]!, (to.get(group[j]!) ?? 0) + w);
      strength[own]! -= d;
      members[own]!--;
      let best = own;
      let bestGain = to.get(own)! - gamma * d * strength[own]!;
      for (const [g, w] of to) {
        const gain = w - gamma * d * strength[g]!;
        if (gain > bestGain + GAIN) [best, bestGain] = [g, gain];
      }
      // A node with a loss in each group goes alone.
      if (bestGain < -GAIN && members[own]! > 0) best = empty.pop()!;
      else if (members[own] === 0 && best !== own) empty.push(own);
      group[i] = best;
      strength[best]! += d;
      members[best]!++;
      if (best === own) continue;
      moved = true;
      for (const j of graph.links[i]!.keys())
        if (group[j] !== best && !queued[j]) {
          queued[j] = 1;
          queue.push(j);
        }
    }
  }
}

/**
 * This function refines the groups (the step of Leiden that Louvain does not have). In each group, it starts with each node alone and merges nodes that are well connected.
 * Thus each part of the result is connected. The article takes a random merge with a gain. This function takes the best merge, so it needs no exponential function.
 */
function refine(graph: Weighted, group: Int32Array, gamma: number, random: Random): Int32Array {
  const n = group.length;
  const whole = new Float64Array(n);
  for (let i = 0; i < n; i++) whole[group[i]!]! += graph.strength[i]!;
  const part = Int32Array.from({ length: n }, (_, i) => i);
  const alone = new Uint8Array(n).fill(1);
  const strength = Float64Array.from(graph.strength);
  // The weight between each part and the rest of its group.
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) for (const [j, w] of graph.links[i]!) if (group[j] === group[i]) out[i]! += w;
  const connected = (p: number, g: number): boolean => out[p]! >= gamma * strength[p]! * (whole[g]! - strength[p]!) - GAIN;
  for (const i of random.shuffle([...group.keys()])) {
    const g = group[i]!;
    if (!alone[i] || !connected(i, g)) continue;
    const to = new Map<number, number>();
    for (const [j, w] of graph.links[i]!) if (group[j] === g) to.set(part[j]!, (to.get(part[j]!) ?? 0) + w);
    let best = -1;
    let bestGain = GAIN;
    for (const [p, w] of to) {
      const gain = w - gamma * strength[i]! * strength[p]!;
      if (gain > bestGain && connected(p, g)) [best, bestGain] = [p, gain];
    }
    if (best < 0) continue;
    out[best]! += out[i]! - 2 * to.get(best)!;
    strength[best]! += strength[i]!;
    part[i] = best;
    alone[best] = 0;
  }
  return part;
}

/**
 * This function gives the partitions of one run of Leiden (Traag, 2019), from the finest to the coarsest. Each partition nests in the next one.
 * Each pass gives its refined partition, and the next pass moves these parts as nodes. The last partition is the result of Leiden.
 */
function leiden(start: Weighted, gamma: number, seed: number): Int32Array[] {
  const random = randomOf(seed);
  const out: Int32Array[] = [];
  let graph = start;
  let group: Int32Array = Int32Array.from({ length: graph.links.length }, (_, i) => i);
  // The node of the graph of this pass that holds each node of the start.
  let at = group.slice();
  for (;;) {
    moveNodes(graph, group, gamma, random);
    const parts = renumber(refine(graph, group, gamma, random));
    if (parts.count === group.length) {
      out.push(at.map((i) => group[i]!));
      return out;
    }
    at = at.map((i) => parts.of[i]!);
    out.push(at);
    const links = Array.from({ length: parts.count }, () => new Map<number, number>());
    const strength = new Float64Array(parts.count);
    const above = new Int32Array(parts.count);
    parts.of.forEach((p, i) => {
      strength[p]! += graph.strength[i]!;
      above[p] = group[i]!;
      for (const [j, w] of graph.links[i]!) if (parts.of[j] !== p) links[p]!.set(parts.of[j]!, (links[p]!.get(parts.of[j]!) ?? 0) + w);
    });
    graph = { links, strength };
    group = renumber(above).of;
  }
}

/**
 * This function gives the consensus of the runs of `runs` seeds (Lancichinetti, 2012). Each round multiplies the weight of each pair by the share of the runs that keep the pair in one group.
 * A pair that fewer than half of the runs keep loses its weight. The rounds stop when the runs agree on each pair.
 */
function consensus(n: number, pairs: readonly (readonly [number, number, number])[], gamma: number, seed: number, runs: number): Int32Array | undefined {
  let list = pairs;
  let first: Int32Array | undefined;
  for (let round = 0; round < ROUNDS; round++) {
    const graph = weigh(n, list);
    if (!graph) return first;
    const found = Array.from({ length: runs }, (_, r) => leiden(graph, gamma, seed + round * runs + r).at(-1)!);
    first = found[0]!;
    const share = list.map(([a, b]) => found.filter((g) => g[a] === g[b]).length / runs);
    if (share.every((s) => s === 0 || s === 1)) return first;
    list = list.map(([a, b, w], k) => [a, b, share[k]! < 0.5 ? 0 : w * share[k]!] as const);
  }
  return first;
}

/** This function splits each group into its connected parts in the graph of near nodes. */
function regions(of: Int32Array, near: readonly NeighbourPair[]): Int32Array {
  const joins = new Joins(of.length);
  for (const [a, b] of near) if (of[a] === of[b]) joins.join(a, b);
  return of.map((_, i) => joins.root(i));
}

/**
 * This function gives the tree of sections of the grouping rule `leiden`: the communities of the graph with the edges and the pairs of near nodes (L2 and M3 of GRP-R).
 * The groups make the modularity large, so many edges are inside the groups and few links are between the items of a level.
 * The far view is the result of Leiden. Each level below it has the parts of an earlier pass, with twice the number of groups or more.
 *
 * With `contiguous`, each group is one region of the graph of near nodes. The region has any shape, so the boxes of two groups can overlap (G5).
 * A board without an edge and with `spatial` 0 gives the root alone.
 */
export function leidenGroups(graph: Graph, options: LeidenOptions = {}): Section {
  const o: Required<LeidenOptions> = { ...LEIDEN_DEFAULTS, ...options };
  const nodes = graph.nodes;
  const n = nodes.length;
  const spatial = Math.min(1, Math.max(0, o.spatial));
  const near = neighbourPairs(nodes.map((v) => center(v.box)), o.neighbours);
  const index = new Map(nodes.map((v, i) => [v.id, i]));
  const links: [number, number][] = [];
  for (const e of graph.edges) {
    const a = index.get(e.source.node);
    const b = index.get(e.target.node);
    if (a !== undefined && b !== undefined && a !== b) links.push([a, b]);
  }
  const pairs: (readonly [number, number, number])[] = [
    ...links.map(([a, b]) => [a, b, (1 - spatial) / links.length] as const),
    ...near.map(([a, b]) => [a, b, spatial / near.length] as const),
  ];
  const runs = Math.max(1, Math.floor(o.runs));
  const agreed = runs > 1 ? consensus(n, pairs, o.resolution, o.seed, runs) : undefined;
  // The consensus gives the far view. One more run inside its groups gives the levels below it.
  const mixed = weigh(n, agreed ? pairs.filter(([a, b]) => agreed[a] === agreed[b]) : pairs);
  if (!mixed) return mergedSections(nodes, []);
  const found = leiden(mixed, o.resolution, o.seed);
  if (agreed) found.push(agreed);
  const levels: Int32Array[] = [];
  let count = 1;
  for (const of of found.reverse()) {
    const level = renumber(o.contiguous ? regions(of, near) : of);
    if (levels.length === 0 ? level.count < 2 || level.count === n : level.count < STEP * count || STEP * level.count > n) continue;
    levels.push(level.of);
    count = level.count;
  }
  return mergedSections(nodes, levels);
}
