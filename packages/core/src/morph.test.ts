import { random } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { dist, pointSegmentDistance, segmentHitsBox, type Point } from "./geom.ts";
import { morphLine, morphShare } from "./morph.ts";

const coarse: Point[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
const fine: Point[] = [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 0 }];
const hits = (p: readonly Point[], box: { x: number; y: number; w: number; h: number }): boolean => p.some((q, i) => i > 0 && segmentHitsBox(p[i - 1]!, q, box));

describe("morphShare (WILD-015)", () => {
  it("goes from 0 to 1 between the two scales, and it is flat at both", () => {
    expect([0, 1, 1.5, 2, 3].map((s) => morphShare(s, 1, 2))).toEqual([0, 0, 0.5, 1, 1]);
    expect(morphShare(1.01, 1, 2)).toBeLessThan(0.001);
    expect([0.9, 1, 1.1].map((s) => morphShare(s, 1, 1))).toEqual([0, 1, 1]);
  });
});

describe("morphLine (WILD-015)", () => {
  it("gives the exact coarse line at 0 and the exact fine line at 1", () => {
    expect(morphLine(coarse, fine, 0)).toEqual(coarse);
    expect(morphLine(coarse, fine, 1)).toEqual(fine);
  });

  it("gives the middle of the two lines at one half, with each corner of the two lines", () => {
    expect(morphLine(coarse, fine, 0.5)).toEqual([{ x: 0, y: 0 }, { x: 50, y: 25 }, { x: 100, y: 0 }]);
  });

  it("moves each point by the share times the distance of the lines, so a small step makes a small jump", () => {
    const rng = random(7);
    const line = (): Point[] => Array.from({ length: 6 }, () => ({ x: 400 * rng.next(), y: 400 * rng.next() }));
    for (let k = 0; k < 50; k++) {
      const [p, q] = [line(), line()];
      for (const t of [0.01, 0.3, 0.98]) {
        const next = morphLine(p, q, t + 0.01);
        for (const [i, a] of morphLine(p, q, t).entries()) expect(dist(a, next[i]!)).toBeLessThan(0.01 * 600);
      }
      // The first frame has more points than the coarse line, but each of them is near it.
      for (const a of morphLine(p, q, 0.001)) expect(Math.min(...p.slice(1).map((c, i) => pointSegmentDistance(a, p[i]!, c)))).toBeLessThan(0.001 * 600);
    }
  });

  it("goes around a box that the two lines pass on different sides, and not around a box of its own lines", () => {
    const box = { x: 40, y: 20, w: 20, h: 20 };
    const [above, below]: Point[][] = [[{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 60 }, { x: 100, y: 60 }, { x: 100, y: 0 }]];
    let crossed = 0;
    for (let t = 0; t <= 1; t += 0.05) {
      if (hits(morphLine(above!, below!, t), box)) crossed++;
      const clear = morphLine(above!, below!, t, { clear: [box] });
      expect(hits(clear, box), `t ${t}`).toBe(false);
      expect([clear[0], clear.at(-1)]).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    }
    expect(crossed).toBeGreaterThan(0);
    const own = { x: 45, y: -5, w: 10, h: 10 };
    expect(morphLine(coarse, fine, 0.2, { clear: [own] })).toEqual(morphLine(coarse, fine, 0.2));
  });

  it("keeps clear of one box for random lines", () => {
    const rng = random(11);
    const box = { x: 160, y: 170, w: 80, h: 40 };
    let crossed = 0;
    for (let k = 0; k < 3000 && crossed < 100; k++) {
      const line = (): Point[] => Array.from({ length: 4 }, () => ({ x: 400 * rng.next(), y: 400 * rng.next() }));
      const [p, q, t] = [line(), line(), rng.next()];
      if (hits(p, box) || hits(q, box) || !hits(morphLine(p, q, t), box)) continue;
      const ends = [morphLine(p, q, t)[0]!, morphLine(p, q, t).at(-1)!];
      if (ends.some((e) => e.x > 158 && e.x < 242 && e.y > 168 && e.y < 212)) continue;
      crossed++;
      expect(hits(morphLine(p, q, t, { clear: [box] }), box), `line ${k}`).toBe(false);
    }
    expect(crossed).toBeGreaterThan(20);
  });
});
