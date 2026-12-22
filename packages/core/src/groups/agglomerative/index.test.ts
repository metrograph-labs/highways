import { describe, expect, it } from "vitest";
import { rng } from "../../fixtures.ts";
import { center, type Point } from "../../geom.ts";
import type { Graph, Node } from "../../model.ts";
import { groupStrategies } from "../../strategies/builtins.ts";
import type { Section } from "../../sections.ts";
import { neighbourPairs, squared } from "../neighbours.ts";
import { AGGLOMERATIVE_DEFAULTS, agglomerativeGroups, type AgglomerativeOptions, type GroupLinkage } from "./index.ts";

const LINKAGES: readonly GroupLinkage[] = ["ward", "average", "single", "complete"];

const nodeAt = (p: Point, i: number): Node => ({ id: `n${i}`, box: { x: p.x - 5, y: p.y - 5, w: 10, h: 10 } });

/** This function gives a random board of `n` boxes with `m` edges. */
function board(n: number, m: number, seed: number): Graph {
  const random = rng(seed);
  const nodes = Array.from({ length: n }, (_, i) => nodeAt({ x: random() * 1000, y: random() * 700 }, i));
  const edges = Array.from({ length: m }, (_, i) => {
    const a = Math.floor(random() * n);
    const b = (a + 1 + Math.floor(random() * (n - 1))) % n;
    return { id: `e${i}`, source: { node: `n${a}` }, target: { node: `n${b}` } };
  });
  return { nodes, edges };
}

/** This function gives the groups of a depth of the tree, each sorted, in the order of the first node. A leaf stays for the depths below it. */
function groupsAt(tree: Section, depth: number): number[][] {
  let list: readonly Section[] = [tree];
  for (let d = 0; d < depth; d++) list = list.flatMap((s) => (s.children.length > 0 ? s.children : [s]));
  return list.map((s) => [...s.nodes].sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!);
}

/** The groups by the definition of each linkage: it reads all pairs of nodes for each pair of groups that touch. */
function bySearch(graph: Graph, o: Required<AgglomerativeOptions>, stop: number): number[][] {
  const at = graph.nodes.map((v) => center(v.box));
  const pairs = neighbourPairs(at, o.neighbours);
  const unit = pairs.reduce((s, [a, b]) => s + squared(at[a]!, at[b]!), 0) / pairs.length;
  const near = new Set(pairs.map(([a, b]) => `${a} ${b}`));
  const touches = (i: number, j: number): boolean => near.has(`${Math.min(i, j)} ${Math.max(i, j)}`);
  const linked = new Set(graph.edges.flatMap((e) => [`${e.source.node} ${e.target.node}`, `${e.target.node} ${e.source.node}`]));
  const place = (i: number, j: number): number => squared(at[i]!, at[j]!) / unit;
  const link = (i: number, j: number): number => (i === j || linked.has(`n${i} n${j}`) ? 0 : 1);
  const mean = (d: (i: number, j: number) => number, A: readonly number[], B: readonly number[]): number => A.reduce((s, i) => s + B.reduce((t, j) => t + d(i, j), 0), 0) / (A.length * B.length);
  const distance = (A: readonly number[], B: readonly number[]): number => {
    const of = (d: (i: number, j: number) => number, joined: (i: number, j: number) => boolean): number => {
      const all = A.flatMap((i) => B.map((j) => [i, j] as const));
      if (o.linkage === "single") return Math.min(...all.filter(([i, j]) => joined(i, j)).map(([i, j]) => d(i, j)));
      if (o.linkage === "complete") return Math.max(...all.map(([i, j]) => d(i, j)));
      if (o.linkage === "average") return mean(d, A, B);
      return ((A.length * B.length) / (A.length + B.length)) * (mean(d, A, B) - mean(d, A, A) / 2 - mean(d, B, B) / 2);
    };
    return (1 - o.alpha) * of(place, touches) + o.alpha * of(link, () => true);
  };
  const groups = at.map((_, i) => [i]);
  while (groups.length > stop) {
    let best: [number, number] = [0, 0];
    let low = Infinity;
    for (let a = 0; a < groups.length; a++)
      for (let b = a + 1; b < groups.length; b++) {
        if (!groups[a]!.some((i) => groups[b]!.some((j) => touches(i, j)))) continue;
        const d = distance(groups[a]!, groups[b]!);
        if (d < low) [low, best] = [d, [a, b]];
      }
    groups[best[0]]!.push(...groups.splice(best[1], 1)[0]!);
  }
  return groups.map((g) => g.sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!);
}

describe("agglomerativeGroups", () => {
  it.each(LINKAGES)("gives the groups that the definition of %s gives", (linkage) => {
    for (const seed of [1, 2, 3, 4]) {
      const graph = board(40, 60, seed);
      for (const o of [{}, { neighbours: 5 }, { alpha: 0.4 }] as AgglomerativeOptions[]) {
        // One edge can join more than one pair of a merge at the distance 0, so `single` and `complete` have ties on the edges alone. The positions break them.
        const all = { ...AGGLOMERATIVE_DEFAULTS, linkage, ...o };
        const tree = agglomerativeGroups(graph, all);
        expect(groupsAt(tree, 1), `${seed} ${JSON.stringify(o)}`).toEqual(bySearch(graph, all, 3));
        expect(groupsAt(tree, 2), `${seed} ${JSON.stringify(o)}`).toEqual(bySearch(graph, all, 10));
      }
    }
  });

  it("gives each level `ratio` times fewer groups than the level below it", () => {
    const graph = board(256, 0, 5);
    expect([1, 2, 3].map((d) => groupsAt(agglomerativeGroups(graph), d).length)).toEqual([4, 16, 64]);
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => groupsAt(agglomerativeGroups(graph, { ratio: 2 }), d).length)).toEqual([2, 4, 8, 16, 32, 64, 128]);
    expect(agglomerativeGroups(board(5, 0, 5)).children).toEqual([]);
  });

  it("makes each group one region of the graph of neighbours", () => {
    const graph = board(120, 200, 6);
    const pairs = neighbourPairs(graph.nodes.map((v) => center(v.box)), 0);
    for (const linkage of LINKAGES)
      for (const alpha of [0, 0.9])
        for (const group of [1, 2].flatMap((d) => groupsAt(agglomerativeGroups(graph, { linkage, alpha }), d))) {
          const inside = new Set(group);
          const seen = new Set([group[0]!]);
          for (const i of seen) for (const [a, b] of pairs) for (const [p, q] of [[a, b], [b, a]] as const) if (p === i && inside.has(q)) seen.add(q);
          expect(seen.size).toBe(group.length);
        }
  });

  it("finds a ring around a cluster with `single`, where the default cuts the ring", () => {
    // The group of a ring has a shape that no box and no line can cut out.
    const ring = Array.from({ length: 48 }, (_, i): Point => ({ x: 500 * Math.cos((i / 48) * 2 * Math.PI), y: 500 * Math.sin((i / 48) * 2 * Math.PI) }));
    const disc = Array.from({ length: 16 }, (_, i): Point => ({ x: 30 * (i % 4), y: 30 * Math.floor(i / 4) }));
    const graph: Graph = { nodes: [...ring, ...disc].map(nodeAt), edges: [] };
    const all = Array.from({ length: 64 }, (_, i) => i);
    expect(groupsAt(agglomerativeGroups(graph, { linkage: "single", ratio: 32 }), 1)).toEqual([all.slice(0, 48), all.slice(48)]);
    expect(groupsAt(agglomerativeGroups(graph, { ratio: 32 }), 1)).not.toEqual([all.slice(0, 48), all.slice(48)]);
  });

  it("reads the edges when `alpha` is larger than 0", () => {
    // A row of 16 boxes. The edges join the boxes in groups that start at the box 2, so a merge by position alone cuts them.
    const nodes = Array.from({ length: 16 }, (_, i) => nodeAt({ x: i * 20, y: 0 }, i));
    const parts = [[0, 1], [2, 3, 4, 5, 6, 7, 8], [9, 10, 11, 12, 13], [14, 15]];
    const edges = parts.flatMap((p) => p.flatMap((a, i) => p.slice(i + 1).map((b) => ({ id: `${a}-${b}`, source: { node: `n${a}` }, target: { node: `n${b}` } }))));
    expect(groupsAt(agglomerativeGroups({ nodes, edges }, { linkage: "average", alpha: 1 }), 1)).toEqual(parts);
    expect(groupsAt(agglomerativeGroups({ nodes, edges }, { linkage: "average" }), 1)).not.toEqual(parts);
  });

  it("has the same defaults as its strategy", () => {
    expect(groupStrategies.agglomerative.defaults).toEqual(AGGLOMERATIVE_DEFAULTS);
  });
});
