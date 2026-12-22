import { incircleSign, orient2dSign } from "@mark1russell7/predicates";
import { describe, expect, it } from "vitest";
import { rng } from "../fixtures.ts";
import type { Point } from "../geom.ts";
import { delaunayPairs, Joins, nearestPairs, neighbourPairs, squared, type NeighbourPair } from "./neighbours.ts";

/** This function gives `n` seeded points. With a small `side`, the points are on a small grid, so many are on one line, on one circle or at one place. */
function scatter(seed: number, n: number, side: number): Point[] {
  const random = rng(seed);
  const at = (): number => (side > 0 ? Math.floor(random() * side) : random() * 1000);
  return Array.from({ length: n }, () => ({ x: at(), y: at() }));
}

/** This function counts the connected parts of the graph of the pairs. */
function parts(n: number, pairs: readonly NeighbourPair[]): number {
  const joins = new Joins(n);
  return pairs.reduce((k, [a, b]) => k - (joins.join(a, b) ? 1 : 0), n);
}

/** This function tells if a circle through `a` and `b` has no point inside it. That is the definition of a Delaunay link. */
function isDelaunay(points: readonly Point[], a: number, b: number): boolean {
  // The circles through the two points make a line of centers. Each other point forbids one side of a value on that line.
  const p = points[a]!;
  const q = points[b]!;
  const sign = (c: Point, d: Point): number => incircleSign(p.x, p.y, q.x, q.y, c.x, c.y, d.x, d.y);
  const left = points.filter((c) => orient2dSign(p.x, p.y, q.x, q.y, c.x, c.y) > 0);
  const right = points.filter((c) => orient2dSign(p.x, p.y, q.x, q.y, c.x, c.y) < 0);
  const between = points.some((c) => orient2dSign(p.x, p.y, q.x, q.y, c.x, c.y) === 0 && squared(c, p) > 0 && squared(c, q) > 0 && squared(c, p) < squared(p, q) && squared(c, q) < squared(p, q));
  if (between) return false;
  // The point of the left side whose circle holds no other point of the left side. No point of the right side is inside that circle.
  const best = left.reduce<Point | undefined>((m, c) => (m === undefined || sign(m, c) > 0 ? c : m), undefined);
  return best === undefined || right.every((c) => sign(best, c) <= 0);
}

const BOARDS: [string, Point[]][] = [];
for (let seed = 1; seed <= 12; seed++) {
  BOARDS.push([`free ${seed}`, scatter(seed, 40, 0)]);
  BOARDS.push([`grid ${seed}`, scatter(seed, 40, 7)]);
}

describe("the graphs of neighbours", () => {
  it("gives only Delaunay links, in a connected graph with the number of links of a triangulation", () => {
    for (const [name, points] of BOARDS) {
      const pairs = delaunayPairs(points);
      expect(parts(points.length, pairs), name).toBe(1);
      expect(new Set(pairs.map((p) => p.join())).size, name).toBe(pairs.length);
      for (const [a, b] of pairs) if (squared(points[a]!, points[b]!) > 0) expect(isDelaunay(points, a, b), `${name} ${a} ${b}`).toBe(true);
      // A triangulation of n points with h points on the hull has 3 n - 3 - h links. A board of free points has no two points at one place.
      if (name.startsWith("free")) {
        let hull = 0;
        points.forEach((p, i) => points.forEach((q, j) => (i !== j && points.every((c) => orient2dSign(p.x, p.y, q.x, q.y, c.x, c.y) >= 0) ? hull++ : 0)));
        expect(pairs, name).toHaveLength(3 * points.length - 3 - hull);
      }
    }
  });

  it("gives a path for points on one line, and joins the points at one place", () => {
    const line = [3, 0, 2, 1].map((x) => ({ x, y: 2 * x }));
    expect(delaunayPairs(line)).toEqual([
      [0, 2],
      [1, 3],
      [2, 3],
    ]);
    expect(delaunayPairs(line.map(() => ({ x: 5, y: 5 })))).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
    ]);
    expect(delaunayPairs([])).toEqual([]);
  });

  it("gives the nearest points of a full scan", () => {
    for (const [name, points] of BOARDS)
      for (const k of [1, 4, 60]) {
        const full = new Set<string>();
        points.forEach((p, i) => {
          const near = points.map((_, j) => j).filter((j) => j !== i).sort((a, b) => squared(points[a]!, p) - squared(points[b]!, p) || a - b);
          for (const j of near.slice(0, k)) full.add([Math.min(i, j), Math.max(i, j)].join());
        });
        expect(new Set(nearestPairs(points, k).map((p) => p.join())), `${name} ${k}`).toEqual(full);
      }
  });

  it("joins the parts of the graph of the nearest points with the shortest Delaunay links", () => {
    const two = [0, 1, 2, 100, 101, 103].map((x) => ({ x, y: 0 }));
    expect(parts(6, nearestPairs(two, 1))).toBe(2);
    expect(neighbourPairs(two, 1)).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ]);
    for (const [name, points] of BOARDS) expect(parts(points.length, neighbourPairs(points, 2)), name).toBe(1);
    expect(neighbourPairs([{ x: 0, y: 0 }], 4)).toEqual([]);
  });
});
