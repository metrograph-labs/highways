import { describe, expect, it } from "vitest";
import { dist, type Point } from "../geom.ts";
import { WayFinder } from "../ways.ts";
import { balanceJunctions, branchCost, junctionPoint, loadsOf, treePaths, type FanTree } from "./fan-tree.ts";
import { box, targetSets } from "./fixtures.test-util.ts";

const at = (x: number, y: number): Point => ({ x, y });

/** A root, one junction and two goals. */
const fork: FanTree = { points: [at(0, 0), at(100, 0), at(200, 50), at(200, -50)], parent: [-1, 0, 1, 1], leaf: [2, 3] };

describe("the tree of a fan", () => {
  it("counts the goals behind each link", () => {
    expect(loadsOf(fork)).toEqual([2, 2, 1, 1]);
  });

  it("gives the length of the tree for alpha 0, and the sum of the paths for alpha 1", () => {
    const branch = Math.hypot(100, 50);
    expect(branchCost(fork, 0)).toBeCloseTo(100 + 2 * branch, 9);
    expect(branchCost(fork, 1)).toBeCloseTo(2 * (100 + branch), 9);
  });

  it("finds the point with the least weighted sum of the distances", () => {
    const sum = (p: Point, points: readonly Point[], w: readonly number[]): number => points.reduce((s, q, j) => s + w[j]! * dist(p, q), 0);
    const cases: [readonly Point[], readonly number[]][] = [
      [[at(0, 0), at(100, 80), at(100, -80)], [1, 1, 1]],
      [[at(0, 0), at(100, 80), at(100, -80)], [Math.SQRT2, 1, 1]],
      [[at(0, 0), at(300, 10), at(40, 90)], [1.5, 1.2, 1]],
    ];
    for (const [points, weights] of cases) {
      const p = junctionPoint(points, weights);
      const least = sum(p, points, weights);
      for (let k = 0; k < 16; k++) {
        const q = at(p.x + 0.5 * Math.cos((k * Math.PI) / 8), p.y + 0.5 * Math.sin((k * Math.PI) / 8));
        expect(sum(q, points, weights)).toBeGreaterThanOrEqual(least - 1e-6);
      }
    }
  });

  it("keeps the junction at an end whose weight is larger than the pull of the others", () => {
    expect(junctionPoint([at(0, 0), at(100, 80), at(100, -80)], [5, 1, 1])).toEqual(at(0, 0));
  });

  it("never raises the cost when the junctions move, and keeps the root and the goals", () => {
    let gained = 0;
    for (const goals of targetSets(40)) {
      // A chain: each junction is in the middle of the root and one goal.
      const points = [at(0, 0), ...goals, ...goals.map((g) => at(g.x / 2, g.y / 2))];
      const n = goals.length;
      const parent = [-1, ...goals.map((_, k) => 1 + n + k), ...goals.map((_, k) => (k === 0 ? 0 : n + k))];
      const tree: FanTree = { points, parent, leaf: goals.map((_, k) => k + 1) };
      for (const alpha of [0, 0.5, 1]) {
        const moved = balanceJunctions(tree, alpha);
        expect(branchCost(moved, alpha)).toBeLessThanOrEqual(branchCost(tree, alpha) + 1e-9);
        expect(moved.points.slice(0, n + 1)).toEqual(points.slice(0, n + 1));
        if (branchCost(moved, alpha) < branchCost(tree, alpha) - 1) gained++;
      }
    }
    expect(gained).toBeGreaterThan(100);
  });

  it("sends the paths around a box, and drops a junction that is in a box", () => {
    const wall = [{ id: "w", box: box(80, -30, 40, 60) }];
    const finder = new WayFinder(wall);
    const root = fork.points[0]!;
    const goals = fork.leaf.map((l) => fork.points[l]!);
    const paths = treePaths({ finder, root, goals }, fork);
    paths.forEach((p, k) => {
      expect(p![0]).toEqual(root);
      expect(p!.at(-1)).toEqual(goals[k]);
      expect(p!.length).toBeGreaterThan(2);
      expect(p).not.toContainEqual(at(100, 0));
      expect(finder.obstacles.clearPath(p!, finder.margin / 2)).toBe(true);
    });
  });

  it("keeps the junction in clear view, and both paths share the stem", () => {
    const finder = new WayFinder([{ id: "far", box: box(1000, 1000) }]);
    const goals = fork.leaf.map((l) => fork.points[l]!);
    expect(treePaths({ finder, root: at(0, 0), goals }, fork)).toEqual([
      [at(0, 0), at(100, 0), at(200, 50)],
      [at(0, 0), at(100, 0), at(200, -50)],
    ]);
  });
});
