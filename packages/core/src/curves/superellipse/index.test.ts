import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { curveJoints, g1Defect } from "../../bench/measures/curves.ts";
import type { Point } from "../../geom.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { superellipseCurve } from "./index.ts";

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

describe("the curve superellipse", () => {
  it("is on the superellipse of its exponent, in the tolerance", () => {
    for (const exponent of [2, 3, 4, 8]) {
      const drawn = sampleCurve(superellipseCurve(ell, { radius: 40, exponent }), 0.05);
      const corner = drawn.filter((p) => p.x > 60 && p.y < 40);
      expect(corner.length).toBeGreaterThan(4);
      for (const p of corner) {
        const [u, v] = [(p.x - 60) / 40, (40 - p.y) / 40];
        // The gradient of the implicit form turns the residual into a distance.
        const [au, av] = [Math.abs(u), Math.abs(v)];
        const f = au ** exponent + av ** exponent - 1;
        const g = (exponent / 40) * Math.hypot(au ** (exponent - 1), av ** (exponent - 1));
        expect(Math.abs(f / g)).toBeLessThan(0.35);
      }
    }
  });

  it("comes nearer to the vertex for a larger exponent", () => {
    const near = (exponent: number) => Math.min(...sampleCurve(superellipseCurve(ell, { radius: 40, exponent }), 0.05).map((p) => Math.hypot(p.x - 100, p.y)));
    expect(near(4)).toBeLessThan(near(2) - 5);
    expect(near(8)).toBeLessThan(near(4) - 2);
  });

  it("has no curvature at the ends of a corner, where the exponent 2 has a jump", () => {
    const jump = (exponent: number) => curveJoints(superellipseCurve(ell, { radius: 40, exponent }))[0]!.jump;
    expect(jump(4)).toBeLessThan(jump(2) / 2);
  });
});

describe("the rules of the curve superellipse", () => {
  it("keeps the two ends and one tangent at each joint", () => {
    for (const route of routes("superellipse")) {
      const curve = superellipseCurve(route);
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
    const big = superellipseCurve(ell, { space, radius: 48 });
    expect(space.addsHit(sampleCurve(big, space.tolerance), ell)).toBe(false);
    // The control: without the box, the same curve goes through it.
    expect(space.addsHit(sampleCurve(superellipseCurve(ell, { radius: 48 }), space.tolerance), ell)).toBe(true);
  });

  it("gives the polyline for two points and drops equal points", () => {
    const leg = ell.slice(0, 2);
    const line = [{ kind: "move", to: leg[0] }, { kind: "line", to: leg[1] }];
    expect(superellipseCurve(leg)).toEqual(line);
    expect(superellipseCurve([leg[0]!, leg[0]!, leg[1]!])).toEqual(line);
    expect(superellipseCurve([])).toEqual([]);
  });
});
