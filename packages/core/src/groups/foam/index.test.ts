import { describe, expect, it } from "vitest";
import { fixture, testGroupRule } from "../catalog.test-util.ts";
import { equalRuns, foamEnergy, foamGroups, foamLabels } from "./index.ts";

testGroupRule("foam");

describe("foamLabels (NAT-033)", () => {
  const graph = fixture("small-clustered");
  const points = graph.nodes.map((n) => ({ x: n.box.x + n.box.w / 2, y: n.box.y + n.box.h / 2 }));

  it("keeps the counts equal and lowers the energy with each round", () => {
    for (const k of [2, 4, 8]) {
      let last = foamEnergy(points, equalRuns(points, k), k);
      const first = last;
      for (let rounds = 1; rounds <= 10; rounds++) {
        const label = foamLabels(points, k, rounds);
        const sizes = Array.from({ length: k }, (_, g) => label.filter((l) => l === g).length);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        const energy = foamEnergy(points, label, k);
        expect(energy).toBeLessThanOrEqual(last + 1e-6);
        last = energy;
      }
      if (k === 4) expect(last).toBeLessThan(first);
    }
  });

  it("splits a section into groups of equal counts", () => {
    const tree = foamGroups(graph, { k: 5 });
    const sizes = tree.children.map((c) => c.nodes.length);
    expect(sizes).toHaveLength(5);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
});
