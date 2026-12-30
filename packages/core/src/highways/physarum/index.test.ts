import { describe, expect, it } from "vitest";
import { box, flows, rows } from "../fixtures.test-util.ts";
import type { Graph } from "../../model.ts";
import { WayFinder } from "../../ways.ts";
import { dist } from "../../geom.ts";
import { PHYSARUM_DEFAULTS, physarumPlan, tubes } from "./index.ts";

/** A wall with its center above the line between two points: the way below the wall is shorter. */
const wall: Graph = { nodes: [{ id: "w", box: box(200, -300, 40, 400) }], edges: [] };

describe("the highway strategy physarum (NAT-001)", () => {
  it("keeps the short way around a wall and kills the long way", () => {
    const { corners } = new WayFinder(wall.nodes);
    const [a, b] = [{ x: 0, y: 0 }, { x: 440, y: 0 }];
    const size = tubes(corners, [[a, b]], { ...PHYSARUM_DEFAULTS, steps: 60 });
    const M = corners.points.length;
    const best = [...size].toSorted((p, q) => q[1] - p[1])[0]!;
    const ends = [Math.floor(best[0] / M), best[0] % M].map((i) => corners.points[i]!);
    // The two corners at the lower side of the wall carry all of the flow.
    expect(ends.every((p) => p.y > 0)).toBe(true);
    expect(best[1]).toBeGreaterThan(0.4);
    const long = [...size].filter(([k]) => [Math.floor(k / M), k % M].every((i) => corners.points[i]!.y < 0 && dist(corners.points[i]!, a) > 0));
    expect(Math.max(...long.map(([, v]) => v))).toBeLessThan(0.01);
  });

  it("keeps fewer tubes with a larger power", () => {
    const { corners, ...finder } = new WayFinder(rows.nodes);
    expect(finder).toBeDefined();
    const pairs = [[{ x: 60, y: 10 }, { x: 580, y: 130 }], [{ x: 60, y: 130 }, { x: 580, y: 10 }]] as const;
    const count = (gamma: number): number => [...tubes(corners, pairs, { ...PHYSARUM_DEFAULTS, gamma, steps: 60 }).values()].filter((v) => v >= 0.05).length;
    expect(count(3)).toBeLessThanOrEqual(count(1));
  });

  it("gives the same plan each time", () => {
    expect(physarumPlan({ graph: flows }, PHYSARUM_DEFAULTS)).toEqual(physarumPlan({ graph: flows }, PHYSARUM_DEFAULTS));
  });
});
