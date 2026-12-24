import { describe, expect, it } from "vitest";
import { dist, type Point } from "../../geom.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { branchCost } from "../fan-tree.ts";
import { commonTests, fan, flows, targetSets } from "../fixtures.test-util.ts";
import { BRANCHED_DEFAULTS, branchedPlan, branchedTree } from "./index.ts";

const root: Point = { x: 0, y: 0 };

/** Two goals on the right at equal distances from the root. */
const pair: Point[] = [
  { x: 400, y: 200 },
  { x: 400, y: -200 },
];

/** This function gives the angle in degrees between the two branches of the tree of `pair`. */
function split(alpha: number): number {
  const tree = branchedTree(root, pair, alpha);
  const at = tree.points[tree.parent[tree.leaf[0]!]!]!;
  const [a, b] = pair.map((g) => Math.atan2(g.y - at.y, g.x - at.x));
  return (Math.abs(a! - b!) * 180) / Math.PI;
}

describe("the highway strategy branched (NAT-012)", () => {
  it("splits at the angle of the law of Gilbert and Xia", () => {
    // For two equal loads, cos(θ) = 2^(2α - 1) - 1. The angle is 120° for α 0 and 90° for α 0.5.
    for (const alpha of [0, 0.25, 0.5, 0.7]) expect(split(alpha)).toBeCloseTo((Math.acos(2 ** (2 * alpha - 1) - 1) * 180) / Math.PI, 1);
  });

  it("merges nothing for alpha 1, because sharing gains nothing", () => {
    for (const goals of targetSets(20)) expect(branchedTree(root, goals, 1).points).toHaveLength(goals.length + 1);
  });

  it("never costs more than one line for each goal", () => {
    for (const goals of targetSets(60))
      for (const alpha of [0, 0.5, 0.8]) {
        const lines = goals.reduce((s, g) => s + dist(root, g), 0);
        expect(branchCost(branchedTree(root, goals, alpha), alpha)).toBeLessThanOrEqual(lines + 1e-6);
      }
  });

  it("gives a highway for the edges of one source", () => {
    expect(branchedPlan({ graph: fan }, BRANCHED_DEFAULTS).highways.length).toBeGreaterThan(0);
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(catalogOperators.branched, BRANCHED_DEFAULTS)).toEqual([]);
  });

  commonTests("branched", BRANCHED_DEFAULTS, branchedPlan, [flows, fan]);
});
