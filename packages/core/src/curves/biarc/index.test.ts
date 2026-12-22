import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { g1Defect } from "../../bench/measures/curves.ts";
import type { Point } from "../../geom.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { arcCurve } from "../arc/index.ts";
import { biarc, biarcCurve } from "./index.ts";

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

describe("the curve biarc", () => {
  it("is the curve arc when each leg has room for the radius", () => {
    const a = sampleCurve(biarcCurve(ell, { radius: 12 }), 0.05);
    for (const p of a) {
      if (p.x > 88 && p.y < 12) expect(Math.hypot(p.x - 88, p.y - 12)).toBeCloseTo(12, 1);
    }
    const arc = sampleCurve(arcCurve(ell, { radius: 12 }), 0.05);
    expect(a[0]).toEqual(arc[0]);
    expect(a[a.length - 1]).toEqual(arc[arc.length - 1]);
  });

  it("keeps the long tangent on the long leg when the other leg is short", () => {
    // The second leg is 8 long, so `arc` gives a radius of 4 to the corner. The biarc starts 12 before the corner.
    const route: Point[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 8 }, { x: 200, y: 8 }];
    const start = (c: ReturnType<typeof biarcCurve>) => c[1]!.to.x;
    expect(start(arcCurve(route, { radius: 12 }))).toBeCloseTo(96, 9);
    expect(start(biarcCurve(route, { radius: 12 }))).toBeCloseTo(88, 9);
  });

  it("gives two arcs with one tangent at the joint, for the two joints", () => {
    const [t0, t1] = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
    for (const joint of ["equal", "incenter"] as const) {
      const b = biarc({ x: 0, y: 0 }, t0, { x: 20, y: 6 }, t1, joint);
      expect(b).toBeDefined();
      expect(b).toHaveLength(2);
      const curve = [{ kind: "move" as const, to: { x: 0, y: 0 } }, ...b!];
      expect(g1Defect(curve)).toBeLessThan(1e-6);
      expect(curve[curve.length - 1]!.to.x).toBeCloseTo(20, 9);
      expect(curve[curve.length - 1]!.to.y).toBeCloseTo(6, 9);
    }
  });
});

describe("the rules of the curve biarc", () => {
  it("keeps the two ends and one tangent at each joint", () => {
    for (const route of routes("biarc")) {
      const curve = biarcCurve(route);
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
    const big = biarcCurve(ell, { space, radius: 48 });
    expect(space.addsHit(sampleCurve(big, space.tolerance), ell)).toBe(false);
    // The control: without the box, the same curve goes through it.
    expect(space.addsHit(sampleCurve(biarcCurve(ell, { radius: 48 }), space.tolerance), ell)).toBe(true);
  });

  it("gives the polyline for two points and drops equal points", () => {
    const leg = ell.slice(0, 2);
    const line = [{ kind: "move", to: leg[0] }, { kind: "line", to: leg[1] }];
    expect(biarcCurve(leg)).toEqual(line);
    expect(biarcCurve([leg[0]!, leg[0]!, leg[1]!])).toEqual(line);
    expect(biarcCurve([])).toEqual([]);
  });
});
