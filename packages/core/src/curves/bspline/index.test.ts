import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { curveJoints, g1Defect } from "../../bench/measures/curves.ts";
import type { Point } from "../../geom.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { bsplineCurve, bsplineSpans } from "./index.ts";

/** A route with one corner: 100 east, then 100 south. */
const ell: Point[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
];

/** This function gives 200 seeded routes of 2 to 7 legs along the axes, each leg from 1 to 120 long. */
function routes(name: string): Point[][] {
  const random = mulberry32(seedOf(name));
  const pick = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  return Array.from({ length: 200 }, () => {
    const out: Point[] = [{ x: 0, y: 0 }];
    const legs = pick(2, 7);
    for (let i = 0; i < legs; i += 1) {
      const at = out[out.length - 1]!;
      const length = pick(1, 120);
      out.push(i % 2 === 0 ? { x: at.x + length, y: at.y } : { x: at.x, y: at.y + (random() < 0.5 ? -length : length) });
    }
    return out;
  });
}

describe("the curve bspline", () => {
  it("has no jump of the curvature with the degree 3, and a jump with the degree 2", () => {
    const jump = (degree: number) => curveJoints(bsplineCurve(ell, { degree })).reduce((m, j) => Math.max(m, j.jump), 0);
    expect(jump(3)).toBeLessThan(1e-3);
    expect(jump(2)).toBeGreaterThan(0.01);
  });

  it("gives one Bézier piece for each knot span, and the known de Boor points", () => {
    // Four control points of the degree 3 with clamped knots are one Bézier piece with the same points.
    const control = [[0, 0, 1], [0, 10, 1], [10, 10, 1], [10, 0, 1]] as const;
    expect(bsplineSpans(control, 3)).toEqual([control]);
    // With five points, the two pieces meet in the middle of the knots.
    const two = bsplineSpans([...control, [20, 0, 1]], 3);
    expect(two).toHaveLength(2);
    // At the inner knot of 0 0 0 0 1 2 2 2 2, two knot insertions give (P1 + 2 P2 + P3) / 4.
    const at = two[0]![3]!;
    expect(at[0]).toBeCloseTo((0 + 2 * 10 + 10) / 4, 9);
    expect(at[1]).toBeCloseTo((10 + 2 * 10 + 0) / 4, 9);
    expect(two[1]![0]).toEqual(at);
  });

  it("comes nearer to the vertex for a larger weight", () => {
    const near = (weight: number) => Math.min(...sampleCurve(bsplineCurve(ell, { weight }), 0.05).map((p) => Math.hypot(p.x - 100, p.y)));
    expect(near(4)).toBeLessThan(near(1));
    expect(near(1)).toBeLessThan(near(0.25));
  });
});

describe("the rules of the curve bspline", () => {
  it("keeps the two ends and one tangent at each joint", () => {
    for (const route of routes("bspline")) {
      const curve = bsplineCurve(route);
      expect(curve[0]).toEqual({ kind: "move", to: route[0] });
      const end = curve[curve.length - 1]!.to;
      expect(end.x).toBeCloseTo(route[route.length - 1]!.x, 9);
      expect(end.y).toBeCloseTo(route[route.length - 1]!.y, 9);
      expect(g1Defect(curve)).toBeLessThan(1e-3);
    }
  });

  it("goes through no box that the polyline avoids", () => {
    // A box in the inner side of the corner, near the vertex.
    const space = curveSpace([{ x: 30, y: 1, w: 69, h: 60 }]);
    const big = bsplineCurve(ell, { space, corner: 48 });
    expect(space.addsHit(sampleCurve(big, space.tolerance), ell)).toBe(false);
    // The control: without the box, the same curve goes through it.
    expect(space.addsHit(sampleCurve(bsplineCurve(ell, { corner: 48 }), space.tolerance), ell)).toBe(true);
  });

  it("gives the polyline for two points and drops equal points", () => {
    const leg = ell.slice(0, 2);
    const line = [{ kind: "move", to: leg[0] }, { kind: "line", to: leg[1] }];
    expect(bsplineCurve(leg)).toEqual(line);
    expect(bsplineCurve([leg[0]!, leg[0]!, leg[1]!])).toEqual(line);
    expect(bsplineCurve([])).toEqual([]);
  });
});
