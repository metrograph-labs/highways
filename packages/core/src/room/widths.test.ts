import { describe, expect, it } from "vitest";
import { CASES } from "../cases.ts";
import { sharedRouter } from "../routers/shared.ts";
import { openGaps, routeGaps } from "./index.ts";
import { strokeGaps, strokeLanes } from "./widths.ts";

describe("strokeLanes (NAT-013)", () => {
  it("adds the cubes of the widths at a fork", () => {
    for (const [a, b] of [[1, 1], [3, 5], [8, 19]] as const) expect(strokeLanes(a + b) ** 3).toBeCloseTo(strokeLanes(a) ** 3 + strokeLanes(b) ** 3, 9);
    expect(strokeLanes(8)).toBeCloseTo(2, 12);
  });

  it("gives one lane for each edge with the exponent 1, and nothing for no edge", () => {
    expect([strokeLanes(7, 1), strokeLanes(0), strokeLanes(1, 2), strokeLanes(9, 2)]).toEqual([7, 0, 1, 3]);
  });
});

describe("strokeGaps (NAT-013)", () => {
  const graph = CASES.find((c) => c.name === "case-many-groups")!.make();
  const result = sharedRouter({ name: "shared-all", rule: () => "all" }).route(graph);

  it("gives the gaps of one lane for each edge with the exponent 1", () => {
    const lanes = routeGaps(graph.nodes, result.routes.map((r) => r.points), { spacing: 4 });
    const own = strokeGaps(graph.nodes, result, { spacing: 4, exponent: 1 });
    expect(own.map((g) => g.lanes)).toEqual(lanes.map((g) => g.lanes));
  });

  it("asks for no more room than one lane for each edge in each gap, and for less in the gap with the most lanes", () => {
    const lanes = strokeGaps(graph.nodes, result, { spacing: 4, exponent: 1 });
    const strokes = strokeGaps(graph.nodes, result, { spacing: 4 });
    const widest = lanes.reduce((best, g, i) => (g.lanes > lanes[best]!.lanes ? i : best), 0);
    strokes.forEach((g, i) => expect(g.need).toBeLessThanOrEqual(lanes[i]!.need + 1e-9));
    expect(strokes[widest]!.need).toBeLessThan(lanes[widest]!.need);
    expect(openGaps(graph.nodes, strokes)).toHaveLength(graph.nodes.length);
  });
});
