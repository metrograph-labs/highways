// The tests of the one lane width along a chain of ways, and of the leg that gives the offset at a join.
import { describe, expect, it } from "vitest";
import { sampleCurve } from "./curves/index.ts";
import { highwayCurves } from "./curves/highway/index.ts";
import { chainLanes } from "./lane-chain.ts";
import type { LaneRoom, Result } from "./model.ts";
import { laneOffset, laneRoutes, runKey, segmentsOf, type SegmentGraph } from "./segments.ts";

const A = { x: 0, y: 0 };
const B = { x: 100, y: 0 };
const C = { x: 200, y: 0 };
const D = { x: 300, y: 0 };

/** Three ways in a row with the edges `a`, `b` and `c`. `flip` turns the middle way around. Each way has its room. */
function row(rooms: readonly (LaneRoom | undefined)[], flip = false, ids = ["a", "b", "c"]): Result {
  const ways = [[A, B], flip ? [C, B] : [B, C], [C, D]];
  return {
    routes: ids.map((edge, i) => ({ edge, points: [{ x: -50, y: 40 * (i - 1) }, A, B, C, D, { x: 350, y: 40 * (i - 1) }] })),
    runs: ways.map((points, i) => ({ id: `w${i}`, key: `w${i}`, points, edges: flip && i === 1 ? [...ids].reverse() : ids, ...(rooms[i] === undefined ? {} : { room: rooms[i]! }) })),
  };
}
const openOf = (g: SegmentGraph): Set<string> => new Set(g.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges)));
/** This function gives the distance from the center to the outer lane on each side of each way. */
const sides = (g: SegmentGraph, width = 5): number[][] => g.segments.filter((s) => s.count > 1).map((s) => [laneOffset(s, 0, width).offset, -laneOffset(s, s.count - 1, width).offset]);

describe("chainLanes", () => {
  it("gives each way of a chain the smallest width of the chain, on each side alone", () => {
    const g = segmentsOf(row([undefined, { left: 3, right: 100 }, { left: 100, right: 4 }]));
    expect(sides(g)).toEqual([[5, 5], [2, 5], [5, 3]]);
    expect(sides(chainLanes(g, openOf(g), 5))).toEqual([[2, 3], [2, 3], [2, 3]]);
  });

  it("follows a side through a way that goes the other way", () => {
    const g = segmentsOf(row([undefined, { left: 3, right: 100 }, undefined], true));
    // The left side of the turned way is the right side of the two others.
    expect(sides(chainLanes(g, openOf(g), 5))).toEqual([[5, 2], [2, 5], [5, 2]]);
  });

  it("keeps the lanes at one distance from the center on the full chain", () => {
    const g = segmentsOf(row([undefined, { left: 3, right: 100 }, undefined]));
    const lane = laneRoutes(chainLanes(g, openOf(g), 5), openOf(g), 5).find((r) => r.edge === "a")!;
    expect(lane.points.slice(2, -2).map((p) => p.y)).toEqual([-2, -2, -2, -2]);
    // The control: without the chain, the lane steps in and out at the two joins.
    expect(new Set(laneRoutes(g, openOf(g), 5).find((r) => r.edge === "a")!.points.slice(2, -2).map((p) => p.y))).toEqual(new Set([-5, -2]));
  });

  it("never gives a larger room, and marks no lane out of its room that had room before", () => {
    // The middle way holds no lane at the least distance. The last way holds the lanes nearer than the least distance, at its `maxWidth`.
    const g = segmentsOf(row([{ left: 9, right: 9 }, { left: 0.5, right: 100 }, undefined]));
    const c = chainLanes(g, openOf(g), 5);
    c.segments.forEach((s, i) => {
      const old = g.segments[i]!;
      expect(s.room?.left ?? Infinity).toBeLessThanOrEqual(old.room?.left ?? Infinity);
      expect(s.room?.right ?? Infinity).toBeLessThanOrEqual(old.room?.right ?? Infinity);
      if (s.count > 1) for (let k = 0; k < s.count; k++) expect(laneOffset(s, k, 5).out).toBe(laneOffset(old, k, 5).out);
    });
    const narrow = chainLanes(g, openOf(g), 5, 0.5);
    narrow.segments.forEach((s, i) => expect(s).toBe(g.segments[i]));
  });

  it("keeps a closed way, a way that shares one edge, and the paths", () => {
    const g = segmentsOf(row([undefined, { left: 3, right: 3 }, undefined]));
    expect(chainLanes(g, new Set(), 5)).toBe(g);
    expect(chainLanes(g, openOf(g), 5).paths).toBe(g.paths);
    const one: Result = {
      routes: [
        { edge: "a", points: [A, B, C] },
        { edge: "b", points: [A, B, { x: 100, y: 50 }] },
        { edge: "c", points: [{ x: 100, y: -50 }, B, C] },
      ],
      runs: [
        { id: "x", key: "x", points: [A, B], edges: ["a", "b"] },
        { id: "y", key: "y", points: [B, C], edges: ["a", "c"], room: { left: 2, right: 2 } },
      ],
    };
    const h = segmentsOf(one);
    expect(sides(chainLanes(h, openOf(h), 5))).toEqual(sides(h));
  });

  it("takes a result, and gives the same graph a second time", () => {
    const r = row([undefined, { left: 3, right: 100 }, undefined]);
    const open = openOf(segmentsOf(r));
    const once = chainLanes(r, open, 5);
    expect(chainLanes(once, open, 5)).toEqual(once);
  });
});

describe("the leg that gives the offset at a join (highwayCurves)", () => {
  it("is the same leg for two lanes in opposite directions, so they do not cross", () => {
    const r = row([undefined, { left: 2, right: 2 }, undefined]);
    // The edge `b` goes from the right to the left, and the two others go from the left to the right.
    const both: Result = { ...r, routes: r.routes.map((x) => (x.edge === "b" ? { ...x, points: [...x.points].reverse() } : x)) };
    const at = (result: Result): Map<string, number> => {
      const g = segmentsOf(result);
      const curves = highwayCurves(g, openOf(g), 8, { radius: 4 });
      // The height of each lane at the join x = 100.
      return new Map(
        curves.map((c) => {
          const p = sampleCurve(c.segments, 0.01);
          const i = p.findIndex((q, k) => k > 0 && (q.x - B.x) * (p[k - 1]!.x - B.x) <= 0);
          return [c.edge, p[i]!.y];
        }),
      );
    };
    const [same, mixed] = [at(r), at(both)];
    for (const edge of ["a", "b", "c"]) expect(mixed.get(edge), edge).toBeCloseTo(same.get(edge)!, 2);
    // The middle way is the narrow one, so its lanes keep their distance of 1 at the join.
    expect(Math.abs(mixed.get("a")! - mixed.get("c")!)).toBeCloseTo(2, 2);
  });
});
