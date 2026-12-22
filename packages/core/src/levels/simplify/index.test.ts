import { describe, expect, it } from "vitest";
import { curveSpace } from "../../curves/space.ts";
import type { Point } from "../../geom.ts";
import { buildSections } from "../../sections.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { simplifyLevels, simplifyLine } from "./index.ts";

testLevelStrategy("simplify");

const line: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 1 }, { x: 20, y: 0 }, { x: 30, y: 20 }, { x: 40, y: 0 }];

describe("simplifyLine (EDA-037)", () => {
  it("drops the small point and keeps the large one, with each method", () => {
    const kept = [line[0], line[2], line[3], line[4]];
    expect(simplifyLine(line, "vw", 5)).toEqual(kept);
    expect(simplifyLine(line, "vw", 1000)).toEqual([line[0], line[4]]);
    // Douglas and Peucker keep the farthest point 3 first. Then the points 1 and 2 are 5.6 and 11.1 from the chord to it.
    expect(simplifyLine(line, "dp", 6)).toEqual(kept);
    expect(simplifyLine(line, "dp", 1000)).toEqual([line[0], line[4]]);
    expect(simplifyLine(line, "vw", 0)).toEqual(line);
  });

  it("keeps a point when its removal is not safe", () => {
    const space = curveSpace([{ x: 28, y: 4, w: 4, h: 4 }]);
    const safe = (a: Point, v: Point, b: Point): boolean => !space.addsHitTriangle!(a, v, b);
    for (const method of ["vw", "dp"] as const) {
      // The box is below the peak, so the removal of the peak puts the box on the other side of the line.
      expect(simplifyLine(line, method, 1000)).toEqual([line[0], line[4]]);
      expect(simplifyLine(line, method, 1000, safe)).toEqual([line[0], line[3], line[4]]);
    }
  });
});

describe("the level strategy simplify (EDA-037)", () => {
  const graph = fixture("small-clustered");
  const input = { graph, root: buildSections(graph.nodes), routes: [] };
  const base = depthLevels(input);
  const count = (levels: typeof base): number => levels.slice(0, -1).reduce((s, l) => s + l.links.reduce((n, k) => n + k.points.length, 0), 0);

  it("gives the levels of depths with fewer points, and no link gets a new box", () => {
    for (const method of ["vw", "dp"] as const) {
      const levels = simplifyLevels(input, { method, eps: 1 });
      expect(count(levels)).toBeLessThan(count(base));
      expect(levels.at(-1)).toEqual(base.at(-1));
      levels.forEach((l, i) => {
        expect(l.items).toEqual(base[i]!.items);
        const space = curveSpace(l.items.map((item) => item.box));
        l.links.forEach((k, j) => expect(space.addsHit(k.points, base[i]!.links[j]!.points)).toBe(false));
      });
    }
  });

  it("gives the levels of depths with the tolerance 0", () => {
    expect(simplifyLevels(input, { eps: 0 })).toEqual(base);
  });
});
