import { describe, expect, it } from "vitest";
import { dist, type Point } from "../../geom.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { branchCost, loadsOf } from "../fan-tree.ts";
import { commonTests, fan, flows, targetSets } from "../fixtures.test-util.ts";
import { VASCULAR_DEFAULTS, VASCULAR_ORDERS, vascularPlan, vascularTree } from "./index.ts";

const root: Point = { x: 0, y: 0 };

describe("the highway strategy vascular (NAT-014)", () => {
  it("never has more volume than one vessel for each target, in each order", () => {
    for (const goals of targetSets(60))
      for (const order of VASCULAR_ORDERS)
        for (const murray of [2, 3]) {
          const tree = vascularTree(root, goals, { ...VASCULAR_DEFAULTS, order, murray });
          const lines = goals.reduce((s, g) => s + dist(root, g), 0);
          expect(branchCost(tree, 2 / murray)).toBeLessThanOrEqual(lines + 1e-6);
          expect(loadsOf(tree)[0]).toBe(goals.length);
          tree.leaf.forEach((l, k) => expect(tree.points[l]).toEqual(goals[k]));
        }
  });

  it("gives one vessel for each target when the volume goes as the flow", () => {
    // With the exponent 2, a shared vessel has the volume of two vessels. A split then saves nothing.
    const goals = [{ x: 400, y: 200 }, { x: 400, y: -200 }];
    expect(vascularTree(root, goals, { ...VASCULAR_DEFAULTS, murray: 2 }).points).toHaveLength(3);
    expect(vascularTree(root, goals, VASCULAR_DEFAULTS).points).toHaveLength(4);
  });

  it("adds the targets in the order of the option", () => {
    const goals = [{ x: 900, y: 0 }, { x: 100, y: 0 }, { x: 500, y: 0 }];
    const placed = (order: "near" | "far"): number[] => {
      const { leaf } = vascularTree(root, goals, { ...VASCULAR_DEFAULTS, order });
      return leaf.map((_, k) => k).sort((a, b) => leaf[a]! - leaf[b]!);
    };
    expect(placed("near")).toEqual([1, 2, 0]);
    expect(placed("far")).toEqual([0, 2, 1]);
  });

  it("gives a highway for the edges of one source", () => {
    expect(vascularPlan({ graph: fan }, VASCULAR_DEFAULTS).highways.length).toBeGreaterThan(0);
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(catalogOperators.vascular, VASCULAR_DEFAULTS)).toEqual([]);
  });

  commonTests("vascular", VASCULAR_DEFAULTS, vascularPlan, [flows, fan]);
});
