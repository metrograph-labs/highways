import { describe, expect, it } from "vitest";
import { curveSpace } from "../../curves/space.ts";
import { dist, nearestOnLine } from "../../geom.ts";
import type { Level } from "../../model.ts";
import { cornersRouter } from "../../routers/corners.ts";
import { buildSections } from "../../sections.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { anchorLevels } from "./index.ts";

testLevelStrategy("anchor");

/** This function gives the sum of the distances of the inner points of each link from the link of its parents, over the levels with groups. */
function apart(levels: readonly Level[]): number {
  let sum = 0;
  for (let i = 1; i < levels.length - 1; i++) {
    const parent = (id: string): string => levels[i - 1]!.items.find((p) => p.nodes.includes(levels[i]!.items.find((c) => c.id === id)!.nodes[0]!))!.id;
    for (const l of levels[i]!.links) {
      const line = levels[i - 1]!.links.find((k) => k.source === parent(l.source) && k.target === parent(l.target));
      if (line) for (const p of l.points.slice(1, -1)) sum += dist(p, nearestOnLine(line.points, p));
    }
  }
  return sum;
}

describe("the level strategy anchor (RULE-045)", () => {
  const graph = fixture("small-clustered");
  const input = { graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes };
  const base = depthLevels(input);

  it("gives the nearest point of a polyline", () => {
    const line = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(nearestOnLine(line, { x: 4, y: 3 })).toEqual({ x: 4, y: 0 });
    expect(nearestOnLine(line, { x: 20, y: 20 })).toEqual({ x: 10, y: 10 });
    expect(nearestOnLine([{ x: 1, y: 1 }, { x: 1, y: 1 }], { x: 5, y: 5 })).toEqual({ x: 1, y: 1 });
  });

  it("brings the links nearer to the links of the level before, and a larger weight brings them nearer still", () => {
    expect(apart(base)).toBeGreaterThan(0);
    expect(apart(anchorLevels(input))).toBeLessThan(0.9 * apart(base));
    expect(apart(anchorLevels(input, { mu: 10, kappa: 1 }))).toBeLessThan(apart(anchorLevels(input, { mu: 0.5, kappa: 1 })));
  });

  it("gives the levels of depths with the weight 0", () => {
    expect(anchorLevels(input, { mu: 0 })).toEqual(base);
  });

  it("keeps the items, the ends and the last level, and adds no box to a link", () => {
    const levels = anchorLevels(input);
    expect(levels.map((l) => l.items)).toEqual(base.map((l) => l.items));
    expect(levels.at(-1)).toEqual(base.at(-1));
    levels.forEach((level, i) => {
      const space = curveSpace(level.items.map((item) => item.box));
      level.links.forEach((l, j) => {
        const own = base[i]!.links[j]!;
        expect([l.points[0], l.points.at(-1)]).toEqual([own.points[0], own.points.at(-1)]);
        expect(space.addsHit(l.points, own.points)).toBe(false);
      });
    });
  });
});
