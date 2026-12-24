import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { g1Defect } from "../../bench/measures/curves.ts";
import type { Point } from "../../geom.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { hobbyCurve, hobbyVelocity } from "./index.ts";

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

/** Points on a circle with the radius 50, each 45 degrees. */
const ring = (count: number): Point[] => Array.from({ length: count }, (_, i) => ({ x: 50 * Math.cos((i * Math.PI) / 4), y: 50 * Math.sin((i * Math.PI) / 4) }));

describe("the curve hobby", () => {
  it("gives a circular arc through points on a circle", () => {
    for (const p of sampleCurve(hobbyCurve(ring(7)), 0.02)) expect(Math.abs(Math.hypot(p.x, p.y) - 50)).toBeLessThan(0.1);
  });

  it("goes through each point of the route", () => {
    const curve = hobbyCurve(ell);
    expect(curve.map((s) => s.to)).toEqual(ell);
  });

  it("has handles of a third of the leg on a straight piece, and the same handles for the mirrored piece", () => {
    expect(hobbyVelocity(0, 0)).toBeCloseTo(1 / 3, 12);
    expect(hobbyVelocity(0.5, 0.5)).toBeCloseTo(hobbyVelocity(-0.5, -0.5), 12);
  });

  it("has shorter handles for a larger tension", () => {
    const handle = (tension: number) => {
      const s = hobbyCurve(ell, { tension })[1]!;
      if (s.kind !== "cubic") throw new Error("the first piece is a cubic");
      return Math.hypot(s.c1.x, s.c1.y);
    };
    expect(handle(4)).toBeLessThan(handle(1) / 2);
  });

  it("leaves and comes in along the normals of the plugs", () => {
    const curve = hobbyCurve(ell, { startNormal: { x: 0, y: -1 }, endNormal: { x: 1, y: 0 } });
    const [first, last] = [curve[1]!, curve[2]!];
    if (first.kind !== "cubic" || last.kind !== "cubic") throw new Error("each piece is a cubic");
    expect(first.c1.x).toBeCloseTo(0, 9);
    expect(first.c1.y).toBeLessThan(0);
    expect(last.c2.y).toBeCloseTo(100, 9);
    expect(last.c2.x).toBeGreaterThan(100);
  });

  it("gives an end with no curvature for the curl 0", () => {
    const bend = (curl: number) => {
      const s = hobbyCurve(ell, { curl })[1]!;
      if (s.kind !== "cubic") throw new Error("the first piece is a cubic");
      // The cross product of the first two handles is in proportion to the curvature at the start.
      return Math.abs(s.c1.x * (s.c2.y - s.c1.y) - s.c1.y * (s.c2.x - s.c1.x)) / (s.c1.x * s.c1.x + s.c1.y * s.c1.y);
    };
    expect(bend(0)).toBeLessThan(bend(1) / 3);
  });
});

describe("the rules of the curve hobby", () => {
  it("keeps the two ends and one tangent at each joint", () => {
    for (const route of routes("hobby")) {
      const curve = hobbyCurve(route);
      expect(curve[0]).toEqual({ kind: "move", to: route[0] });
      const end = curve[curve.length - 1]!.to;
      expect(end.x).toBeCloseTo(route[route.length - 1]!.x, 9);
      expect(end.y).toBeCloseTo(route[route.length - 1]!.y, 9);
      expect(g1Defect(curve)).toBeLessThan(1e-3);
    }
  });

  it("goes through no box that the polyline avoids", () => {
    // A box on the outer side of the first leg, where the curve swings out.
    const space = curveSpace([{ x: 40, y: -40, w: 40, h: 38 }]);
    const big = hobbyCurve(ell, { space });
    expect(space.addsHit(sampleCurve(big, space.tolerance), ell)).toBe(false);
    // The control: without the box, the same curve goes through it.
    expect(space.addsHit(sampleCurve(hobbyCurve(ell), space.tolerance), ell)).toBe(true);
  });

  it("gives the polyline for two points and drops equal points", () => {
    const leg = ell.slice(0, 2);
    const line = [{ kind: "move", to: leg[0] }, { kind: "line", to: leg[1] }];
    expect(hobbyCurve(leg)).toEqual(line);
    expect(hobbyCurve([leg[0]!, leg[0]!, leg[1]!])).toEqual(line);
    expect(hobbyCurve([])).toEqual([]);
  });
});
