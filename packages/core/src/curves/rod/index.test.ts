import { describe, expect, it } from "vitest";
import { bendingEnergy } from "../../bench/measures/curves.ts";
import { pointBoxDistance, type Point } from "../../geom.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { bendRod, ROD_DEFAULTS, rodCurve } from "./index.ts";

const ell: Point[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
/** The sum of the squared second differences of the samples: the energy that the descent lowers. */
const energy = (p: readonly Point[]): number => p.slice(2).reduce((s, q, i) => s + (p[i]!.x - 2 * p[i + 1]!.x + q.x) ** 2 + (p[i]!.y - 2 * p[i + 1]!.y + q.y) ** 2, 0);
const corner = [...Array.from({ length: 10 }, (_, i) => ({ x: i * 6, y: 0 })), ...Array.from({ length: 10 }, (_, i) => ({ x: 54, y: (i + 1) * 6 }))];

describe("bendRod (RULE-007)", () => {
  it("lowers the energy in each step, at the largest stiffness too", () => {
    let last = energy(corner);
    for (let r = 1; r <= 60; r++) {
      const next = energy(bendRod(corner, [], r, 1, 0));
      expect(next, String(r)).toBeLessThan(last);
      last = next;
    }
  });

  it("keeps the two samples at each end, and keeps a straight rod", () => {
    const bent = bendRod(corner, [], 50, 1, 0);
    for (const i of [0, 1, corner.length - 2, corner.length - 1]) expect(bent[i]).toEqual(corner[i]);
    expect(bendRod(corner.slice(0, 10), [], 50, 1, 0)).toEqual(corner.slice(0, 10));
  });

  it("puts each sample out of the clearance of a box", () => {
    const box = { x: 10, y: 6, w: 38, h: 60 };
    const near = (p: readonly Point[]): number => Math.min(...p.map((q) => pointBoxDistance(q, box)));
    expect(near(bendRod(corner, [box], 80, 1, 0))).toBeLessThan(4);
    expect(near(bendRod(corner, [box], 80, 1, 4))).toBeGreaterThanOrEqual(4 - 1e-9);
  });
});

describe("the curve rod (RULE-007)", () => {
  it("keeps the ends and has less bending energy than the route", () => {
    const curve = rodCurve(ell);
    expect(curve[0]).toEqual({ kind: "move", to: ell[0] });
    expect(curve[curve.length - 1]!.to).toEqual(ell[2]);
    expect(bendingEnergy(sampleCurve(curve, 0.25))).toBeLessThan(bendingEnergy(ell) / 2);
    expect(curve[1]!.to).toEqual({ x: ROD_DEFAULTS.lead, y: 0 });
  });

  it("gives the polyline for 0 rounds, and goes through no box that the route avoids", () => {
    expect(rodCurve(ell, { rounds: 0 }).map((s) => s.to)).toEqual(ell);
    const space = curveSpace([{ x: 30, y: 2, w: 68, h: 60 }]);
    expect(space.addsHit(sampleCurve(rodCurve(ell, { space, clearance: 0, rounds: 200 }), space.tolerance), ell)).toBe(false);
  });
});
