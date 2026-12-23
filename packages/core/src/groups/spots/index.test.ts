import { describe, expect, it } from "vitest";
import { rng } from "../../fixtures.ts";
import { center, type Point } from "../../geom.ts";
import type { Node } from "../../model.ts";
import { allSections } from "../../sections.ts";
import { fixture, testGroupRule } from "../catalog.test-util.ts";
import { gridSpread, spotGroups, spotsOf } from "./index.ts";

testGroupRule("spots");

const sum = (v: Iterable<number>): number => [...v].reduce((a, b) => a + b, 0);

/** This function gives the distance of each point to its nearest other point. */
const nearest = (points: readonly Point[]): number[] => points.map((p, i) => Math.min(...points.filter((_, j) => j !== i).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));

describe("the grouping rule spots (NAT-040)", () => {
  it("spreads a grid with no loss and no value over the largest one", () => {
    const random = rng(40);
    for (let run = 0; run < 100; run++) {
      const [w, h] = [1 + Math.floor(random() * 9), 1 + Math.floor(random() * 9)];
      const v = Float64Array.from({ length: w * h }, () => random());
      const out = gridSpread(w, h, random() * 50)(Float64Array.from(v));
      expect(sum(out)).toBeCloseTo(sum(v), 9);
      expect(Math.max(...out)).toBeLessThanOrEqual(Math.max(...v) + 1e-9);
      expect(Math.min(...out)).toBeGreaterThanOrEqual(Math.min(...v) - 1e-9);
    }
  });

  it("spaces the spots of an even board, and no spot is a pair with another", () => {
    const box = { x: 0, y: 0, w: 320, h: 320 };
    const points = Array.from({ length: 1024 }, (_, i) => ({ x: (i % 32) * 10 + 5, y: Math.floor(i / 32) * 10 + 5 }));
    // One heavier cell starts the pattern. Without it, all cells stay equal and there is no spot.
    const spots = spotsOf([...points, points[330]!, points[330]!], box, 40, 500);
    expect(spots.length).toBeGreaterThanOrEqual(3);
    expect(Math.min(...nearest(spots))).toBeGreaterThan(80);
  });

  it("puts one spot on each of two far clusters", () => {
    const cluster = (x: number): Point[] => Array.from({ length: 25 }, (_, i) => ({ x: x + (i % 5) * 4, y: 92 + Math.floor(i / 5) * 4 }));
    const [a, b] = [cluster(0), cluster(184)];
    const spots = spotsOf([...a, ...b], { x: 0, y: 0, w: 200, h: 200 }, 40, 150);
    for (const group of [a, b]) {
      const mid = { x: sum(group.map((p) => p.x)) / 25, y: sum(group.map((p) => p.y)) / 25 };
      expect(Math.min(...spots.map((s) => Math.hypot(s.x - mid.x, s.y - mid.y)))).toBeLessThan(20);
    }
  });

  it("puts each node with its nearest hub, and gives one digit to each child", () => {
    const graph = fixture("small-clustered");
    const tree = spotGroups(graph);
    let checked = 0;
    for (const s of allSections(tree)) {
      expect(s.children.length).toBeLessThanOrEqual(8);
      expect(s.id.length).toBe(s.depth + 1);
      if (!s.children.every((c) => c.hub)) continue;
      for (const c of s.children)
        for (const i of c.nodes) {
          const p = center(graph.nodes[i]!.box);
          const far = (q: Point): number => Math.hypot(p.x - q.x, p.y - q.y);
          expect(far(c.hub!)).toBeLessThanOrEqual(Math.min(...s.children.map((o) => far(o.hub!))) + 1e-9);
          checked++;
        }
    }
    expect(checked).toBeGreaterThan(graph.nodes.length);
  });

  it("gives halves with no hub when each node is at one point", () => {
    const nodes: Node[] = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, box: { x: 0, y: 0, w: 10, h: 10 } }));
    const tree = spotGroups({ nodes, edges: [] });
    expect(tree.children.map((c) => c.nodes.length)).toEqual([10, 10]);
    expect(tree.children.every((c) => c.hub === undefined)).toBe(true);
  });
});
