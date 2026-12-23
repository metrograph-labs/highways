import { describe, expect, it } from "vitest";
import { bendingEnergy, curveDeviation } from "../../bench/measures/curves.ts";
import { polylineLength, type Point } from "../../geom.ts";
import { arcCurve } from "../arc/index.ts";
import { clothoidCurve } from "../clothoid/index.ts";
import { sampleCurve } from "../sample.ts";
import { smoothCurve } from "../smooth/index.ts";
import { curveSpace } from "../space.ts";
import { splineCurve } from "../spline/index.ts";
import { pickCurve, pickCurveType } from "./index.ts";

const zig: Point[] = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 50 }, { x: 150, y: 50 }, { x: 150, y: 140 }];
const all = [arcCurve(zig, { radius: 12 }), smoothCurve(zig, { radius: 12 }), clothoidCurve(zig, { radius: 12 }), splineCurve(zig)];

describe("the curve pick (WILD-044)", () => {
  it("gives the type with the least value when one measure has all the weight", () => {
    const bend = pickCurve(zig, { bend: 1, variation: 0, deviation: 0 });
    expect(bendingEnergy(sampleCurve(bend, 0.25))).toBe(Math.min(...all.map((c) => bendingEnergy(sampleCurve(c, 0.25)))));
    const step = polylineLength(zig) / 64;
    const near = pickCurve(zig, { bend: 0, variation: 0, deviation: 1 });
    expect(curveDeviation(sampleCurve(near, 0.25), zig, step)).toBe(Math.min(...all.map((c) => curveDeviation(sampleCurve(c, 0.25), zig, step))));
    expect(near).not.toEqual(bend);
  });

  it("gives the first type on a tie, and for a route with no corner", () => {
    expect(pickCurveType(zig, { bend: 0, variation: 0, deviation: 0 })).toEqual({ type: "arc", curve: all[0] });
    expect(pickCurveType(zig.slice(0, 2)).type).toBe("arc");
    expect(pickCurve([])).toEqual([]);
  });

  it("gives a curve that goes through no box that the route avoids", () => {
    const space = curveSpace([{ x: 5, y: 3, w: 53, h: 60 }, { x: 62, y: -20, w: 80, h: 68 }]);
    for (const bend of [0, 1]) expect(space.addsHit(sampleCurve(pickCurve(zig, { bend, deviation: 0, space }), space.tolerance), zig)).toBe(false);
  });
});
