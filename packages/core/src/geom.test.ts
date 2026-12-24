import { describe, expect, it } from "vitest";
import { rng } from "./fixtures.ts";
import {
  bendCount,
  dropStraightStops,
  frechet,
  inflectionCount,
  pointSegmentDistance,
  polylineLength,
  segmentBoxDistance,
  segmentHitsBox,
  segmentsCross,
  turns,
  type Point,
} from "./geom.ts";

const P = (x: number, y: number): Point => ({ x, y });

describe("segmentsCross", () => {
  it("counts an X as a crossing", () => {
    expect(segmentsCross(P(0, 0), P(10, 10), P(0, 10), P(10, 0))).toBe(true);
  });
  it("does not count a shared end, a touch or a collinear overlap", () => {
    expect(segmentsCross(P(0, 0), P(10, 0), P(10, 0), P(10, 10))).toBe(false);
    expect(segmentsCross(P(0, 0), P(10, 0), P(5, 0), P(5, 10))).toBe(false);
    expect(segmentsCross(P(0, 0), P(10, 0), P(5, 0), P(15, 0))).toBe(false);
  });
  it("is symmetric (property, 2 000 random pairs)", () => {
    const R = rng(11);
    for (let i = 0; i < 2000; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map(() => P(R() * 100, R() * 100)) as [Point, Point, Point, Point];
      const x = segmentsCross(a, b, c, d);
      expect(segmentsCross(c, d, a, b)).toBe(x);
      expect(segmentsCross(b, a, d, c)).toBe(x);
    }
  });
});

describe("segmentHitsBox", () => {
  const box = { x: 10, y: 10, w: 20, h: 10 };
  it("finds a segment through the box and ignores one that only touches its side", () => {
    expect(segmentHitsBox(P(0, 15), P(40, 15), box)).toBe(true);
    expect(segmentHitsBox(P(0, 10), P(40, 10), box)).toBe(false);
    expect(segmentHitsBox(P(0, 0), P(5, 40), box)).toBe(false);
  });
  it("agrees with a dense sample of the segment (property)", () => {
    const R = rng(12);
    for (let i = 0; i < 1000; i++) {
      const a = P(R() * 40, R() * 30);
      const b = P(R() * 40, R() * 30);
      let inside = false;
      for (let k = 1; k < 400; k++) {
        const t = k / 400;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        if (x > box.x + 1e-3 && x < box.x + box.w - 1e-3 && y > box.y + 1e-3 && y < box.y + box.h - 1e-3) inside = true;
      }
      if (inside) expect(segmentHitsBox(a, b, box)).toBe(true);
      if (segmentBoxDistance(a, b, box) > 0.01) expect(segmentHitsBox(a, b, box)).toBe(false);
    }
  });
});

describe("the exact sign near zero", () => {
  /** This function gives the exact answer over integers: does the segment meet the inside of the box? The inputs are whole multiples of `2^-60`. */
  const exactMeets = (a: Point, b: Point, x0: number, y0: number, x1: number, y1: number): boolean => {
    const big = (v: number): bigint => {
      const whole = Math.floor(v);
      return (BigInt(whole) << 60n) + BigInt((v - whole) * 2 ** 60);
    };
    const [ax, ay, bx, by, l, t, r, m] = [a.x, a.y, b.x, b.y, x0, y0, x1, y1].map(big) as [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
    const out = (p: bigint, q: bigint, low: bigint, high: bigint): boolean => (p <= low && q <= low) || (p >= high && q >= high);
    if ((ax === bx && ay === by) || out(ax, bx, l, r) || out(ay, by, t, m)) return false;
    const sides = [[l, t], [r, t], [l, m], [r, m]].map(([x, y]) => (bx - ax) * (y! - ay) - (by - ay) * (x! - ax));
    return sides.some((s) => s > 0n) && sides.some((s) => s < 0n);
  };

  it("agrees with exact integers on segments through a corner of the box (property)", () => {
    const R = rng(21);
    let near = 0;
    for (let i = 0; i < 20_000; i++) {
      const box = { x: Math.round(R() * 1000) / 10, y: Math.round(R() * 1000) / 10, w: 1 + Math.round(R() * 100) / 10, h: 1 + Math.round(R() * 100) / 10 };
      const [x1, y1] = [box.x + box.w, box.y + box.h];
      const corner = P(R() < 0.5 ? box.x : x1, R() < 0.5 ? box.y : y1);
      const v = P(R() * 20 - 10, R() * 20 - 10);
      const [s, u] = [R() * 3, R() * 3];
      const a = P(corner.x + v.x * s + 100, corner.y + v.y * s + 100);
      const b = P(corner.x - v.x * u + 100, corner.y - v.y * u + 100);
      const far = { ...box, x: box.x + 100, y: box.y + 100 };
      const want = exactMeets(a, b, far.x, far.y, far.x + far.w, far.y + far.h);
      expect(segmentHitsBox(a, b, far, 0)).toBe(want);
      expect(segmentHitsBox(b, a, far, 0)).toBe(want);
      if (want && !segmentHitsBox(a, b, far, 1e-9)) near++;
    }
    // Some segments meet the inside with a part that is shorter than 1e-9.
    expect(near).toBeGreaterThan(100);
  });

  it("does not hit a box with a segment of no length, or with a value that is not a number", () => {
    const box = { x: 0, y: 0, w: 10, h: 10 };
    expect(segmentHitsBox(P(5, 5), P(5, 5), box, 0)).toBe(false);
    expect(segmentHitsBox(P(Number.NaN, 5), P(5, 5), box, 0)).toBe(false);
  });
});

describe("distances", () => {
  it("gives the distance of a point to a segment", () => {
    expect(pointSegmentDistance(P(5, 5), P(0, 0), P(10, 0))).toBe(5);
    expect(pointSegmentDistance(P(-3, 4), P(0, 0), P(10, 0))).toBe(5);
  });
  it("gives the distance of a segment to a box", () => {
    expect(segmentBoxDistance(P(0, 0), P(0, 30), { x: 10, y: 10, w: 5, h: 5 })).toBe(10);
    expect(segmentBoxDistance(P(0, 12), P(30, 12), { x: 10, y: 10, w: 5, h: 5 })).toBe(0);
  });
});

describe("turns, bends and inflections", () => {
  it("measures a straight line, an L and an S", () => {
    expect(bendCount([P(0, 0), P(5, 0), P(10, 0)])).toBe(0);
    expect(turns([P(0, 0), P(10, 0), P(10, 10)])[0]).toBeCloseTo(Math.PI / 2);
    expect(bendCount([P(0, 0), P(10, 0), P(10, 10)])).toBe(1);
    expect(inflectionCount([P(0, 0), P(10, 0), P(10, 10)])).toBe(0);
    expect(inflectionCount([P(0, 0), P(10, 0), P(10, 10), P(20, 10)])).toBe(1);
    expect(inflectionCount([P(0, 0), P(10, 0), P(10, 10), P(20, 10), P(20, 20)])).toBe(2);
  });
  it("skips repeated points", () => {
    expect(bendCount([P(0, 0), P(5, 0), P(5, 0), P(10, 0)])).toBe(0);
  });
  it("gives the length of a polyline", () => {
    expect(polylineLength([P(0, 0), P(3, 4), P(3, 10)])).toBe(11);
  });
});

describe("frechet", () => {
  it("is 0 for the same polyline and the offset for a shifted copy", () => {
    const a = [P(0, 0), P(10, 0), P(20, 5)];
    expect(frechet(a, a)).toBe(0);
    expect(frechet(a, a.map((p) => P(p.x, p.y + 3)))).toBeCloseTo(3);
  });
  it("is symmetric and at least the distance of the ends (property)", () => {
    const R = rng(13);
    for (let i = 0; i < 200; i++) {
      const a = Array.from({ length: 2 + Math.floor(R() * 6) }, () => P(R() * 50, R() * 50));
      const b = Array.from({ length: 2 + Math.floor(R() * 6) }, () => P(R() * 50, R() * 50));
      const f = frechet(a, b);
      expect(frechet(b, a)).toBeCloseTo(f);
      expect(f).toBeGreaterThanOrEqual(Math.hypot(a[0]!.x - b[0]!.x, a[0]!.y - b[0]!.y) - 1e-9);
    }
  });
});

describe("dropStraightStops with its options", () => {
  const p = (x: number, y: number): Point => ({ x, y });

  it("drops the tip of a turn back only with the option", () => {
    const line = [p(0, 0), p(9, 0), p(4, 0), p(4, 7)];
    expect(dropStraightStops(line)).toEqual(line);
    expect(dropStraightStops(line, { turnsBack: "drop" })).toEqual([p(0, 0), p(4, 0), p(4, 7)]);
    // The way comes back to a stop, so the tip and the repeated stop go.
    expect(dropStraightStops([p(0, 0), p(0, 5), p(6, 5), p(0, 5), p(0, 9)], { turnsBack: "drop" })).toEqual([p(0, 0), p(0, 9)]);
    // A way that ends where it starts keeps two points.
    expect(dropStraightStops([p(1, 1), p(6, 1), p(1, 1)], { turnsBack: "drop" })).toEqual([p(1, 1), p(1, 1)]);
  });

  it("takes two near points as one with the option same, and keeps the two ends", () => {
    const line = [p(0, 0), p(1e-7, 1e-7), p(5, 0), p(5, 4), p(5, 4 + 1e-7)];
    expect(dropStraightStops(line)).toHaveLength(4);
    expect(dropStraightStops(line, { same: 1e-6 })).toEqual([p(0, 0), p(5, 0), p(5, 4 + 1e-7)]);
  });

  it("gives the same stops at each scale (property, 200 polylines at 4 scales)", () => {
    const R = rng(47);
    for (let n = 0; n < 200; n++) {
      const pts = Array.from({ length: 2 + Math.floor(R() * 8) }, () => p(Math.floor(R() * 5), Math.floor(R() * 5)));
      for (const turnsBack of ["keep", "drop"] as const) {
        const one = dropStraightStops(pts, { turnsBack });
        for (const k of [2 ** -30, 2 ** -10, 2 ** 10, 2 ** 30]) {
          expect(dropStraightStops(pts.map((q) => p(q.x * k, q.y * k)), { turnsBack }), `polyline ${n} at ${k}`).toEqual(one.map((q) => p(q.x * k, q.y * k)));
        }
      }
    }
  });

  it("leaves no tip with the option drop, and gives the same polyline when it reads its own output (property, 200 polylines)", () => {
    const R = rng(53);
    for (let n = 0; n < 200; n++) {
      const pts = Array.from({ length: 2 + Math.floor(R() * 8) }, () => p(4 * Math.floor(R() * 4), 4 * Math.floor(R() * 4)));
      const out = dropStraightStops(pts, { turnsBack: "drop" });
      expect([out[0], out.at(-1)]).toEqual([pts[0], pts.at(-1)]);
      expect(dropStraightStops(out, { turnsBack: "drop" })).toEqual(out);
      for (const t of turns(out)) expect(Math.abs(Math.sin(t)), `polyline ${n}`).toBeGreaterThan(1e-9);
    }
  });
});

describe("dropStraightStops (INNER-STRAIGHT-STOPS)", () => {
  it("removes the repeated points and the stops on a straight line, and keeps the bends, the turns back and the two ends", () => {
    const p = (x: number, y: number): Point => ({ x, y });
    expect(dropStraightStops([p(0, 0), p(0, 0), p(5, 0), p(10, 0), p(10, 5), p(10, 5), p(10, 9)])).toEqual([p(0, 0), p(10, 0), p(10, 9)]);
    expect(dropStraightStops([p(0, 0), p(5, 0), p(2, 0)])).toEqual([p(0, 0), p(5, 0), p(2, 0)]);
    expect(dropStraightStops([p(3, 3), p(3, 3)])).toEqual([p(3, 3), p(3, 3)]);
    expect(dropStraightStops([p(1, 1)])).toEqual([p(1, 1)]);
    expect(dropStraightStops([p(0, 0), p(1e-7, 1e-7), p(2e-7, 2e-7)])).toEqual([p(0, 0), p(2e-7, 2e-7)]);
  });

  it("keeps the drawn line and the real turns of random polylines (property, 200 polylines)", () => {
    const R = rng(31);
    for (let n = 0; n < 200; n++) {
      // Points on a grid of 4, so that many stops lie on a straight line.
      const pts = Array.from({ length: 2 + Math.floor(R() * 8) }, () => ({ x: 4 * Math.floor(R() * 5), y: 4 * Math.floor(R() * 5) }));
      const out = dropStraightStops(pts);
      expect([out[0], out.at(-1)]).toEqual([pts[0], pts.at(-1)]);
      expect(bendCount(out, 0)).toBe(bendCount(pts, 0));
      expect(polylineLength(out)).toBeCloseTo(polylineLength(pts), 9);
      for (let i = 1; i + 1 < out.length; i++) {
        const [a, b, c] = [out[i - 1]!, out[i]!, out[i + 1]!];
        const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
        const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
        expect(cross !== 0 || dot < 0, `polyline ${n} stop ${i}`).toBe(true);
      }
    }
  });
});
