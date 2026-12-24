import { describe, expect, it } from "vitest";
import { rng } from "../../fixtures.ts";
import { center } from "../../geom.ts";
import type { Edge, Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import { groupStrategies } from "../../strategies/builtins.ts";
import { neighbourPairs } from "../neighbours.ts";
import { LEIDEN_DEFAULTS, leidenGroups } from "./index.ts";

/** This function gives a board with `count` planted groups of `size` nodes. A pair of nodes has an edge with the chance `inside` or `between`. The places are random when `mixed` is set, and each group has its own place otherwise. */
function planted(count: number, size: number, seed: number, mixed: boolean, inside = 0.5, between = 0.01): Graph {
  const random = rng(seed);
  const n = count * size;
  const nodes = Array.from({ length: n }, (_, i) => {
    const g = i % count;
    const [x, y] = mixed ? [random() * 1200, random() * 1200] : [(g % 3) * 500 + random() * 300, Math.floor(g / 3) * 500 + random() * 300];
    return { id: `n${i}`, box: { x, y, w: 10, h: 10 } };
  });
  const edges: Edge[] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (random() < (a % count === b % count ? inside : between)) edges.push({ id: `${a}-${b}`, source: { node: nodes[a]!.id }, target: { node: nodes[b]!.id } });
  return { nodes, edges };
}

/** This function gives the groups of the far view, sorted by their first node. */
const far = (tree: Section): number[][] => tree.children.map((c) => [...c.nodes].sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!);

/** This function gives the planted groups. */
const plants = (count: number, size: number): number[][] => Array.from({ length: count }, (_, g) => Array.from({ length: size }, (_, i) => i * count + g));

/** The modularity of groups by its definition (Newman, 2004), over the edges alone. */
function modularity(graph: Graph, groups: readonly (readonly number[])[]): number {
  const of = new Map<string, number>(groups.flatMap((g, k) => g.map((i) => [`n${i}`, k])));
  const m = graph.edges.length;
  const degree = new Float64Array(groups.length);
  let inside = 0;
  for (const e of graph.edges) {
    const a = of.get(e.source.node)!;
    const b = of.get(e.target.node)!;
    degree[a]!++;
    degree[b]!++;
    if (a === b) inside++;
  }
  return inside / m - degree.reduce((s, d) => s + (d / (2 * m)) ** 2, 0);
}

/** This function tells if the pairs join the nodes of the group. */
function connected(group: readonly number[], pairs: readonly (readonly [number, number])[]): boolean {
  const inside = new Set(group);
  const seen = new Set([group[0]!]);
  for (const i of seen) for (const [a, b] of pairs) if (inside.has(a) && inside.has(b)) if (a === i) seen.add(b); else if (b === i) seen.add(a);
  return seen.size === group.length;
}

const pairsOf = (graph: Graph): [number, number][] => graph.edges.map((e) => [Number(e.source.node.slice(1)), Number(e.target.node.slice(1))]);

describe("leidenGroups", () => {
  it("finds the planted groups, also when their nodes are mixed on the board", () => {
    for (const seed of [1, 2, 3]) {
      expect(far(leidenGroups(planted(6, 20, seed, false)))).toEqual(plants(6, 20));
      expect(far(leidenGroups(planted(6, 20, seed, true), { spatial: 0, contiguous: false }))).toEqual(plants(6, 20));
    }
  });

  it("gives more modularity than the quadtree", () => {
    for (const seed of [1, 2, 3]) {
      const graph = planted(5, 24, seed, true, 0.2, 0.05);
      const quads = far(groupStrategies.quadtree.run(graph, {}));
      expect(modularity(graph, far(leidenGroups(graph, { spatial: 0, contiguous: false })))).toBeGreaterThan(modularity(graph, quads) + 0.1);
    }
  });

  it("gives groups that are connected in the graph that it reads", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const graph = planted(4, 30, seed, true, 0.1, 0.03);
      const near = neighbourPairs(graph.nodes.map((v) => center(v.box)), LEIDEN_DEFAULTS.neighbours);
      for (const group of far(leidenGroups(graph))) expect(connected(group, near)).toBe(true);
      // Without the regions, the promise of Leiden stays: the edges join each group.
      for (const group of far(leidenGroups(graph, { spatial: 0, contiguous: false }))) expect(connected(group, pairsOf(graph))).toBe(true);
    }
  });

  it("gives more groups for a larger resolution", () => {
    const graph = planted(6, 20, 4, false, 0.2, 0.02);
    const counts = [0.2, 1, 5].map((resolution) => far(leidenGroups(graph, { resolution })).length);
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
  });

  it("gives a consensus that depends less on the seed than one run", () => {
    /** The number of pairs of nodes that are in one group in only one of two results. */
    const split = (a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number => {
      const [p, q] = [a, b].map((g) => new Map(g.flatMap((list, k) => list.map((i) => [i, k] as const)))) as [Map<number, number>, Map<number, number>];
      let count = 0;
      for (let i = 0; i < p.size; i++) for (let j = 0; j < i; j++) if ((p.get(i) === p.get(j)) !== (q.get(i) === q.get(j))) count++;
      return count;
    };
    const change = (runs: number): number =>
      [1, 2, 3, 4, 5, 6].reduce((s, k) => {
        const graph = planted(6, 20, k, true, 0.25, 0.04);
        const at = (seed: number): number[][] => far(leidenGroups(graph, { spatial: 0, contiguous: false, runs, seed }));
        return s + split(at(1), at(1000));
      }, 0);
    expect(change(12)).toBeLessThan(change(1) / 2);
  });

  it("gives the root alone when no pair has a weight", () => {
    const { nodes } = planted(4, 10, 6, false);
    expect(leidenGroups({ nodes, edges: [] }, { spatial: 0 }).children).toEqual([]);
    expect(leidenGroups({ nodes, edges: [] }).children.length).toBeGreaterThan(1);
  });

  it("has the same defaults as its strategy", () => {
    expect(groupStrategies.leiden.defaults).toEqual(LEIDEN_DEFAULTS);
  });
});
