import { describe, expect, it } from "vitest";
import { pointBoxDistance, polylineLength, type Point } from "../../geom.ts";
import { arcCurve } from "../arc/index.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { bandAround, pegsCurve, type Peg } from "./index.ts";

const box = { x: 0, y: 0, w: 100, h: 60 };
/** A route around the top right corner of the box, 10 away from it. */
const around: Point[] = [{ x: 20, y: -40 }, { x: 110, y: -10 }, { x: 130, y: 90 }];

describe("bandAround (EDA-024)", () => {
  it("gives a band whose legs are tangent to the pegs", () => {
    const pegs: Peg[] = [
      { at: { x: 0, y: 0 }, radius: 0, side: 0 },
      { at: { x: 100, y: 20 }, radius: 10, side: 1 },
      { at: { x: 140, y: 120 }, radius: 10, side: -1 },
      { at: { x: 260, y: 160 }, radius: 0, side: 0 },
    ];
    const band = bandAround(pegs)!;
    expect(band).toHaveLength(4);
    for (const [peg, leg] of [[1, 0], [1, 1], [2, 1], [2, 2]] as const) {
      const a = band[leg]!;
      const b = band[leg + 1]!;
      const c = pegs[peg]!.at;
      const d = ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
      expect(d * pegs[peg]!.side).toBeCloseTo(10, 9);
    }
  });

  it("drops a peg that the tight band does not touch, and gives nothing for pegs in one place", () => {
    const end = (x: number): Peg => ({ at: { x, y: 0 }, radius: 0, side: 0 });
    expect(bandAround([end(0), { at: { x: 50, y: 40 }, radius: 5, side: 1 }, end(100)])).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    expect(bandAround([end(0), { at: { x: 2, y: 0 }, radius: 5, side: 1 }, end(100)])).toBeUndefined();
  });
});

describe("the curve pegs (EDA-024)", () => {
  const space = curveSpace([box]);

  it("goes tight around the corner at the clearance, and is shorter than the route", () => {
    const drawn = sampleCurve(pegsCurve(around, { space, clearance: 5 }), 0.05);
    expect(drawn[0]).toEqual(around[0]);
    expect(drawn[drawn.length - 1]).toEqual(around[2]);
    expect(Math.min(...drawn.map((q) => pointBoxDistance(q, box)))).toBeCloseTo(5, 1);
    expect(polylineLength(drawn)).toBeLessThan(polylineLength(sampleCurve(arcCurve(around, { radius: 5, space }), 0.05)));
  });

  it("keeps the first and the last leg with the normals of the plugs", () => {
    const route: Point[] = [{ x: 60, y: -40 }, { x: 60, y: -30 }, { x: 110, y: -10 }, { x: 110, y: 40 }, { x: 120, y: 40 }];
    const curve = pegsCurve(route, { space, startNormal: { x: 0, y: 1 }, endNormal: { x: -1, y: 0 } });
    const drawn = sampleCurve(curve, 0.05);
    expect(drawn[1]!.x).toBeCloseTo(60, 9);
    expect(drawn[drawn.length - 2]!.y).toBeCloseTo(40, 9);
  });

  it("is the curve arc without a box near its corners, and with a band that would hit a box", () => {
    expect(pegsCurve(around, { clearance: 7 })).toEqual(arcCurve(around, { radius: 7 }));
    // A second box is between the route and the peg, so the tight band goes through it.
    const both = curveSpace([box, { x: 101, y: -8, w: 6, h: 6 }]);
    const drawn = sampleCurve(pegsCurve(around, { space: both, clearance: 1, reach: 9 }), 0.05);
    expect(both.addsHit(drawn, around)).toBe(false);
  });
});
