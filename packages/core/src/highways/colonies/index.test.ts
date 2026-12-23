import { describe, expect, it } from "vitest";
import { dist, type Point } from "../../geom.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { loadsOf } from "../fan-tree.ts";
import { commonTests, fan, flows, targetSets } from "../fixtures.test-util.ts";
import { COLONY_DEFAULTS, colonyPlan, colonyTree } from "./index.ts";

const root: Point = { x: 0, y: 0 };

describe("the highway strategy colonies (NAT-015)", () => {
  it("reaches each target one time, in steps of the same length", () => {
    for (const goals of targetSets(60)) {
      const { points, parent, leaf } = colonyTree(root, goals, COLONY_DEFAULTS);
      const step = COLONY_DEFAULTS.step * Math.max(...goals.map((g) => dist(root, g)));
      expect(new Set(leaf).size).toBe(goals.length);
      expect(loadsOf({ points, parent, leaf })[0]).toBe(goals.length);
      parent.forEach((p, i) => {
        if (p >= 0 && !leaf.includes(i)) expect(dist(points[i]!, points[p]!)).toBeCloseTo(step, 6);
      });
      leaf.forEach((l) => expect(dist(points[l]!, points[parent[l]!]!)).toBeLessThanOrEqual(COLONY_DEFAULTS.kill * step + 1e-9));
    }
  });

  it("ends for two opposite targets, which hold the root in place", () => {
    const goals = [{ x: 500, y: 0 }, { x: -500, y: 0 }];
    const { points, parent, leaf } = colonyTree(root, goals, COLONY_DEFAULTS);
    leaf.forEach((l, k) => expect(dist(points[parent[l]!]!, goals[k]!)).toBeLessThanOrEqual(25 + 1e-6));
  });

  it("joins a target from farther away with a larger reach", () => {
    const goals = [{ x: 1000, y: 0 }];
    const last = (kill: number): number => {
      const { points, parent, leaf } = colonyTree(root, goals, { ...COLONY_DEFAULTS, kill });
      return dist(points[parent[leaf[0]!]!]!, goals[0]!);
    };
    expect(last(1)).toBeCloseTo(50, 6);
    expect(last(4)).toBeCloseTo(200, 6);
  });

  it("gives a highway for the edges of one source", () => {
    expect(colonyPlan({ graph: fan }, COLONY_DEFAULTS).highways.length).toBeGreaterThan(0);
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(catalogOperators.colonies, COLONY_DEFAULTS)).toEqual([]);
  });

  commonTests("colonies", COLONY_DEFAULTS, colonyPlan, [flows, fan]);
});
