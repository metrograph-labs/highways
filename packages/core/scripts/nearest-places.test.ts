import { readdirSync, readFileSync } from "node:fs";
import * as contract from "@mark1russell7/layout-contract";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { nearest } from "../src/bench/lane-bundles.ts";
import { dist, nearestOnLine, pointSegmentDistance, type Point } from "../src/geom.ts";
import { arcPlace, arcProjection, nearestPlace } from "../src/highways/base.ts";
import { clampedShares, NEAREST_PLACES } from "./nearest-places.ts";

const ROOT = new URL("../../../", import.meta.url);
const sourceOf = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");

/** The number of the seeded cases. */
const CASES = 20_000;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const dot = (p: Point, a: Point, b: Point): number => (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);

/** The formulas of highways before the move. They stay here only as the reference of the test. */
const OLD = {
  /** The share with the sum of two squares as the divisor. */
  squares: (p: Point, a: Point, b: Point): number => {
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    return len2 > 0 ? clamp(dot(p, a, b) / len2) : 0;
  },
  /** The share with the square of the rounded length as the divisor. */
  length: (p: Point, a: Point, b: Point): number => {
    const len = dist(a, b);
    return len > 0 ? clamp(dot(p, a, b) / (len * len)) : 0;
  },
  /** The share with the square of `Math.hypot` as the divisor. */
  hypot: (p: Point, a: Point, b: Point): number => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    return len === 0 ? 0 : clamp(dot(p, a, b) / (len * len));
  },
  segDist: (p: Point, a: Point, b: Point): number => {
    const u = OLD.squares(p, a, b);
    return Math.hypot(p.x - a.x - u * (b.x - a.x), p.y - a.y - u * (b.y - a.y));
  },
  legGap: (p: Point, a: Point, b: Point): number => {
    const u = OLD.squares(p, a, b);
    return Math.hypot(a.x + (b.x - a.x) * u - p.x, a.y + (b.y - a.y) * u - p.y);
  },
};

/**
 * This function walks a polyline with one of the old shares. It gives the place, the length to it, the distance and the point.
 * `first` is the distance of the start: the old `project` and `nearestOn` started from the first point. With `skip`, a leg of no length does not count, as in the old `nearest`.
 */
function oldWalk(line: readonly Point[], p: Point, share: (p: Point, a: Point, b: Point) => number, first = Infinity, skip = false): { place: number; at: number; d: number; point: Point } {
  let best = { place: 0, at: 0, d: first, point: line[0]! };
  let walked = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const u = share(p, a, b);
    const point = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    const d = dist(p, point);
    if (d < best.d && !(skip && dist(a, b) === 0)) best = { place: i - 1 + u, at: walked + u * dist(a, b), d, point };
    walked += dist(a, b);
  }
  return best;
}

/** The seeded cases: a point and a polyline of 2 to 7 points. The numbers are floats, whole numbers, numbers of a file, or a coarse grid with segments of no length. */
const cases = (() => {
  const random = mulberry32(20261225);
  return Array.from({ length: CASES }, (_, i) => {
    const raw = (): number => random() * 2000 - 1000;
    const number = [raw, () => Math.round(raw()), () => Math.round(raw() * 1000) / 1000, () => Math.round(raw() / 250) * 4][i % 4]!;
    const point = (): Point => ({ x: number(), y: number() });
    return { p: point(), line: Array.from({ length: 2 + Math.floor(random() * 6) }, point) };
  });
})();

/** This function gives the largest difference of two functions over the first segments of the cases, and the number of the cases with another result. */
function compare(old: (p: Point, a: Point, b: Point) => number, home: (p: Point, a: Point, b: Point) => number): { max: number; differ: number } {
  let max = 0;
  let differ = 0;
  for (const { p, line } of cases) {
    const [x, y] = [old(p, line[0]!, line[1]!), home(p, line[0]!, line[1]!)];
    if (!Object.is(x, y)) differ++;
    max = Math.max(max, Math.abs(x - y));
  }
  return { max, differ };
}

describe("the nearest point of a segment comes from the home (NEAREST-COPIES)", () => {
  it("has segments of no length in the cases", () => {
    expect(cases.filter(({ line }) => dist(line[0]!, line[1]!) === 0).length).toBeGreaterThan(10);
  });

  it("keeps the bytes of the share with the sum of two squares", () => {
    expect(compare(OLD.squares, contract.nearestShare)).toEqual({ max: 0, differ: 0 });
    expect(compare(OLD.legGap, pointSegmentDistance)).toEqual({ max: 0, differ: 0 });
  });

  it("moves only the last bits of the shares with a rounded length", () => {
    for (const old of [OLD.length, OLD.hypot]) {
      const { max, differ } = compare(old, contract.nearestShare);
      expect(max).toBeLessThan(1e-15);
      // The two formulas are not the same formula: a part of the cases has another last bit.
      expect(differ).toBeGreaterThan(CASES / 10);
    }
    expect(compare(OLD.segDist, pointSegmentDistance).max).toBeLessThan(1e-12);
  });

  it("gives the bytes of the old nearestPlace and of the old nearestOn on each polyline", () => {
    for (const { p, line } of cases) {
      expect(Object.is(nearestPlace(line, p), oldWalk(line, p, OLD.squares).place)).toBe(true);
      expect(nearestOnLine(line, p)).toEqual(oldWalk(line, p, OLD.squares, dist(line[0]!, p)).point);
    }
  });

  it("gives the distance of the old arcPlace, project and nearest to the last bits, and another place only for two legs at one distance", () => {
    const moved: number[] = [];
    for (const [i, { p, line }] of cases.entries()) {
      const arc = arcProjection(line, p);
      const arcOld = oldWalk(line, p, OLD.length, dist(line[0]!, p));
      const lane = nearest(p, line);
      const laneOld = oldWalk(line, p, OLD.hypot, Infinity, true);
      expect(arcPlace(line, p)).toBe(arc.at);
      expect(Math.abs(arc.d - arcOld.d)).toBeLessThan(1e-12);
      // A polyline with no length has no nearest leg, and the distance is then `Infinity` in the two functions.
      if (lane.d !== laneOld.d) expect(Math.abs(lane.d - laneOld.d)).toBeLessThan(1e-12);
      if (Math.abs(arc.at - arcOld.at) > 1e-9 || Math.abs(lane.s - laneOld.at) > 1e-9) moved.push(i);
    }
    // Two legs at one distance are a tie. The distances above are the same, so the last bit of the old share chose the leg. Such ties are only on the coarse grid.
    expect(moved.filter((i) => i % 4 !== 3)).toEqual([]);
    expect(moved.length).toBeLessThan(CASES / 500);
  });

  it("takes the first of two legs at one distance more often than the old share", () => {
    const first = { home: 0, old: 0 };
    for (const { p, line } of cases) {
      const legs = line.slice(1).map((b, i) => dist(p, contract.nearestOnSegment(p, line[i]!, b)));
      const least = Math.min(...legs);
      const leg = legs.findIndex((d) => d - least < 1e-9);
      const [home, old] = [arcProjection(line, p), oldWalk(line, p, OLD.length)];
      if (Math.abs(home.at - old.at) < 1e-9) continue;
      const from = line.slice(1, leg + 1).reduce((sum, b, i) => sum + dist(line[i]!, b), 0);
      const holds = (at: number): boolean => at > from - 1e-9 && at < from + dist(line[leg]!, line[leg + 1]!) + 1e-9;
      if (holds(home.at)) first.home++;
      if (holds(old.at)) first.old++;
    }
    expect(first.home).toBeGreaterThan(5 * first.old);
  });

  it("names a function of the home and its import for each place", () => {
    for (const place of NEAREST_PLACES) {
      const source = sourceOf(place.file);
      expect([place.name, new RegExp(`(function|const) ${place.name}\\b`).test(source)]).toEqual([place.name, true]);
      expect([place.name, new RegExp(`import \\{[^}]*\\b${place.uses}\\b[^}]*\\} from`).test(source)]).toEqual([place.name, true]);
      expect(typeof contract[place.uses]).toBe("function");
    }
  });

  it("has no file with its own formula", () => {
    const files = ["packages/core/src", "packages/site/src"].flatMap((folder) =>
      readdirSync(new URL(`${folder}/`, ROOT), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !/\.(test|test-util)\.ts$/.test(f)).map((f) => `${folder}/${f.replaceAll("\\", "/")}`),
    );
    expect(files.length).toBeGreaterThan(300);
    const found = files.map((file) => ({ file, count: clampedShares(sourceOf(file)) })).filter((f) => f.count > 0);
    expect(found).toEqual([]);
  });

  it("finds each form of the formula that the repository had", () => {
    expect(clampedShares("const u = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;")).toBe(1);
    expect(clampedShares("const t = l > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;")).toBe(1);
    expect(clampedShares("const t = len === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len));")).toBe(1);
    expect(clampedShares("const t = nearestShare(p, a, b);")).toBe(0);
    // A share of a length along a line is no nearest point.
    expect(clampedShares("const u = len > 0 ? Math.max(0, Math.min(1, (s - at[j - 1]!) / len)) : 0;")).toBe(0);
  });
});
