import { describe, expect, it } from "vitest";
import { dist, frechet, type Point } from "../../geom.ts";
import { sampleCurve } from "../sample.ts";
import { curveSpace } from "../space.ts";
import { schematicCurve, schematicPath } from "./index.ts";

/** A route from the west to the east with small steps of 4. */
const steps: Point[] = [0, 1, 2, 3, 4, 5].flatMap((i) => [{ x: i * 40, y: i % 2 ? 4 : 0 }, { x: i * 40 + 40, y: i % 2 ? 4 : 0 }]);
/** A route at 30 degrees. */
const slope: Point[] = [{ x: 0, y: 0 }, { x: 173.2, y: 100 }];

/** This function gives the points of a polyline at steps of 1 unit or less. */
const dense = (p: readonly Point[]): Point[] => p.flatMap((q, i) => (i === 0 ? [q] : Array.from({ length: Math.ceil(dist(p[i - 1]!, q)) }, (_, k, n = Math.ceil(dist(p[i - 1]!, q))) => ({ x: p[i - 1]!.x + ((q.x - p[i - 1]!.x) * (k + 1)) / n, y: p[i - 1]!.y + ((q.y - p[i - 1]!.y) * (k + 1)) / n }))));

describe("schematicPath (EDA-027)", () => {
  it("removes small steps, and keeps the ends", () => {
    const path = schematicPath([...steps, { x: 240, y: 100 }], "8", 8)!;
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path[path.length - 1]).toEqual({ x: 240, y: 100 });
    expect(path.length).toBeLessThanOrEqual(4);
  });

  it("uses only the permitted directions, and stays near the route", () => {
    for (const [directions, step] of [["4", 90], ["6", 60], ["8", 45]] as const)
      for (const delta of [8, 16, 32]) {
        const path = schematicPath(slope, directions, delta)!;
        expect(path, directions).toBeDefined();
        for (let i = 1; i < path.length; i++) {
          const angle = (Math.atan2(path[i]!.y - path[i - 1]!.y, path[i]!.x - path[i - 1]!.x) * 180) / Math.PI;
          expect(Math.abs(angle / step - Math.round(angle / step)), `${directions} ${angle}`).toBeLessThan(1e-6);
        }
        expect(frechet(dense(path), dense(slope))).toBeLessThanOrEqual(delta * 1.5);
      }
  });

  it("has no more legs with a larger tolerance", () => {
    const legs = [4, 8, 16, 32, 64].map((d) => schematicPath(slope, "8", d)?.length ?? Infinity);
    for (let i = 1; i < legs.length; i++) expect(legs[i]).toBeLessThanOrEqual(legs[i - 1]!);
    expect(legs[4]).toBe(3);
  });
});

describe("the curve schematic (EDA-027)", () => {
  it("goes through no box that the route avoids", () => {
    // The box is in the notch of the route, and the tolerance permits a path through it.
    const notch: Point[] = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 14 }, { x: 120, y: 14 }, { x: 120, y: 0 }, { x: 200, y: 0 }];
    const space = curveSpace([{ x: 70, y: -10, w: 40, h: 18 }]);
    const free = sampleCurve(schematicCurve(notch, { delta: 16, safe: false }), 0.25);
    expect(space.addsHit(free, notch)).toBe(true);
    expect(space.addsHit(sampleCurve(schematicCurve(notch, { delta: 16, space }), 0.25), notch)).toBe(false);
  });

  it("gives a route of one point or two equal points as it is", () => {
    expect(schematicCurve([{ x: 1, y: 2 }])).toEqual([{ kind: "move", to: { x: 1, y: 2 } }]);
    expect(schematicCurve([{ x: 1, y: 2 }, { x: 1, y: 2 }])).toHaveLength(1);
    expect(schematicCurve([{ x: 0, y: 0 }, { x: 9, y: 0 }]).map((s) => s.to)).toEqual([{ x: 0, y: 0 }, { x: 9, y: 0 }]);
  });
});
