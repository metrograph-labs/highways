import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { groupStability, leafGroups } from "../../bench/measures/groups.ts";
import { changeGraph } from "../../bench/measures/stability.ts";
import type { Graph } from "../../model.ts";
import { checkSections, type Section } from "../../sections.ts";
import { fixture, testGroupRule } from "../catalog.test-util.ts";
import { bestResponses, groupPotential, incumbentGroups, type GroupGame, type IncumbentGroups } from "./index.ts";

testGroupRule("incumbent");

/** This function gives the share of the edges between two leaves of the tree (G2 of the leaves). */
function cutShareOf(graph: Graph, tree: Section): number {
  const leaf = leafGroups(tree, graph.nodes.length);
  const of = new Map(graph.nodes.map((n, i) => [n.id, leaf[i]]));
  return graph.edges.filter((e) => of.get(e.source.node) !== of.get(e.target.node)).length / graph.edges.length;
}

describe("bestResponses (WILD-010)", () => {
  /** This function makes a random game of 12 nodes in a row, with 3 groups and an old group for most nodes. */
  function randomGame(seed: number): { start: number[]; game: GroupGame } {
    const R = mulberry32(seed);
    const int = (n: number): number => Math.floor(R() * n);
    const near = Array.from({ length: 11 }, (_, i): [number, number] => [i, i + 1]);
    const edges = Array.from({ length: 14 }, (): [number, number] => [int(12), int(12)]).filter(([a, b]) => a !== b);
    return { start: Array.from({ length: 12 }, (_, i) => (i < 3 ? i : int(3))), game: { near, edges, before: Array.from({ length: 12 }, () => int(4) - 1) } };
  }
  const w = { crowd: 0.1, bonus: 1 };

  it("raises the potential with each sweep that moves a node, and stops at a stable state", () => {
    for (let k = 0; k < 200; k++) {
      const { start, game } = randomGame(seedOf(`incumbent ${k}`));
      let label = start;
      for (let sweep = 0; sweep < 60; sweep++) {
        const next = bestResponses(label, game, 3, w, 1);
        expect(new Set(next).size, `game ${k}`).toBe(3);
        if (next.every((g, i) => g === label[i])) break;
        expect(groupPotential(next, game, w), `game ${k}`).toBeGreaterThan(groupPotential(label, game, w));
        label = next;
      }
      expect(bestResponses(label, game, 3, w, 1), `game ${k}`).toEqual(label);
      expect(bestResponses(start, game, 3, w, 60), `game ${k}`).toEqual(label);
    }
  });

  it("lets a node leave its old group only for a gain above the bonus", () => {
    // Node 2 has two edges into group 1 and none into its old group 0.
    const game: GroupGame = { near: [[0, 1], [1, 2], [2, 3], [3, 4]], edges: [[2, 3], [2, 4]], before: [0, 0, 0, 1, 1] };
    const start = [0, 0, 0, 1, 1];
    expect(bestResponses(start, game, 2, { crowd: 0.01, bonus: 1.5 }, 20)).toEqual([0, 0, 1, 1, 1]);
    expect(bestResponses(start, game, 2, { crowd: 0.01, bonus: 2.5 }, 20)).toEqual(start);
  });
});

describe("incumbentGroups with the old groups (G9)", () => {
  const nameOf = (graph: Graph): IncumbentGroups => ({ graph, tree: incumbentGroups(graph) });

  it.each(["small-clustered", "mid-clustered"])("keeps the groups of %s after a move of one node, at the same share of cut edges", (name) => {
    const old = nameOf(fixture(name));
    const n = old.graph.nodes.length;
    for (let seed = 1; seed <= 5; seed++) {
      const { graph } = changeGraph(old.graph, seed, { edges: false });
      const kept = incumbentGroups(graph, { previous: old });
      const plain = incumbentGroups(graph);
      expect(groupStability(old.tree, kept, n), `seed ${seed}`).toBeGreaterThanOrEqual(Math.max(0.95, groupStability(old.tree, plain, n)));
      expect(cutShareOf(graph, kept) - cutShareOf(graph, plain), `seed ${seed}`).toBeLessThan(0.02);
    }
  });

  it("keeps the groups along 60 edits, and the same rule without the old groups does not", () => {
    const run = (keep: boolean): { mean: number; cut: number } => {
      let old = nameOf(fixture("small-clustered"));
      let sum = 0;
      for (let i = 1; i <= 60; i++) {
        const { graph } = changeGraph(old.graph, i);
        const tree = incumbentGroups(graph, keep ? { previous: old } : {});
        sum += groupStability(old.tree, tree, graph.nodes.length);
        old = { graph, tree };
      }
      return { mean: sum / 60, cut: cutShareOf(old.graph, old.tree) };
    };
    const [kept, plain] = [run(true), run(false)];
    expect(kept.mean).toBeGreaterThan(0.99);
    expect(plain.mean).toBeLessThan(0.85);
    expect(kept.cut - plain.cut).toBeLessThan(0.02);
  });

  it("finds the old groups by the ids of the nodes, also when nodes come and go", () => {
    const old = nameOf(fixture("small-clustered"));
    const turned: Graph = { nodes: [...old.graph.nodes].reverse(), edges: old.graph.edges };
    const n = old.graph.nodes.length;
    const back = leafGroups(incumbentGroups(turned, { previous: old }), n).reverse();
    expect(new Set(back.map((g, i) => `${g} ${leafGroups(old.tree, n)[i]}`)).size).toBe(new Set(back).size);
    const gone = new Set(old.graph.nodes.slice(0, 5).map((v) => v.id));
    const next: Graph = {
      nodes: [...old.graph.nodes.filter((v) => !gone.has(v.id)), { id: "new", box: { x: 0, y: 0, w: 10, h: 10 } }],
      edges: old.graph.edges.filter((e) => !gone.has(e.source.node) && !gone.has(e.target.node)),
    };
    expect(() => checkSections(incumbentGroups(next, { previous: old }), next.nodes.length)).not.toThrow();
  });
});
