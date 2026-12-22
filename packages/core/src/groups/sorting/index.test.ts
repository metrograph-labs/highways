import { describe, expect, it } from "vitest";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { fixture, testGroupRule } from "../catalog.test-util.ts";
import { sortingEnergy, sortLabels } from "./index.ts";

testGroupRule("sorting");

describe("sortLabels (NAT-039)", () => {
  const near = Array.from({ length: 11 }, (_, i): [number, number] => [i, i + 1]);
  const w = { adhesion: 1, edge: 1, size: 0.1 };

  it("sorts two mixed groups into two whole groups", () => {
    const start = [0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1];
    const label = sortLabels(start, near, [], 2, w, 20);
    expect(label).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
  });

  it("never makes the energy larger, and never makes a group empty", () => {
    const edges: [number, number][] = [[0, 11], [1, 10], [2, 9], [3, 8]];
    for (let seed = 0; seed < 50; seed++) {
      const start = Array.from({ length: 12 }, (_, i) => (i < 3 ? i : ((seed + 1) * (i + 7) * 31) % 3));
      let last = sortingEnergy(start, near, edges, 3, w);
      for (let sweeps = 1; sweeps <= 6; sweeps++) {
        const label = sortLabels(start, near, edges, 3, w, sweeps);
        expect(new Set(label).size).toBe(3);
        const energy = sortingEnergy(label, near, edges, 3, w);
        expect(energy).toBeLessThanOrEqual(last + 1e-9);
        last = energy;
      }
    }
  });

  it("keeps more edges inside the groups with a larger edge weight", () => {
    const graph = fixture("small-clustered");
    const cut = (edge: number): number => {
      const tree = catalogOperators.sorting.run(graph, { edge });
      const owner = new Map<string, number>();
      tree.children.forEach((c, k) => c.nodes.forEach((i) => owner.set(graph.nodes[i]!.id, k)));
      return graph.edges.filter((e) => owner.get(e.source.node) !== owner.get(e.target.node)).length;
    };
    expect(cut(2)).toBeLessThanOrEqual(cut(0));
  });
});
