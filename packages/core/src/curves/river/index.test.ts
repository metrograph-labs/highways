import { randomInt } from "@mark1russell7/layout-contract";
import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { measureHighways } from "../../bench/curves.ts";
import { measureMerges, type MergeMeasures } from "../../bench/merges.ts";
import { CASES, denseGroupsBoard } from "../../cases.ts";
import type { Point } from "../../geom.ts";
import { sharedRouter } from "../../routers/index.ts";
import { laneRoutes, runKey, segmentsOf, type SegmentGraph } from "../../segments.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { arcCurve } from "../arc/index.ts";
import { curveSpace, sampleCurve } from "../index.ts";
import { tracedHighwayCurves } from "../highway/index.ts";
import { riverHalf, riverShape, riversOf, type RiverLane } from "../highway/river.ts";
import { riverCurve } from "./index.ts";

type Int = (min: number, max: number) => number;
function each(name: string, count: number, check: (int: Int, at: number) => void): void {
  const random = mulberry32(seedOf(name));
  for (let at = 0; at < count; at++) check((min, max) => randomInt(random, min, max), at);
}
const P = (x: number, y: number): Point => ({ x, y });
const router = sharedRouter({ name: "shared-all" });
const lanesOf = (n: number): string[] => Array.from({ length: n }, (_, i) => `e${i}`);

/** A bundle that comes to (0, 0), where the first `on` lanes go straight on and the others turn down. */
function split(on: number, off: number): SegmentGraph {
  const all = lanesOf(on + off);
  const [go, leave] = [all.slice(0, on), all.slice(on)];
  const seg = (id: string, points: Point[], edges: string[]): SegmentGraph["segments"][number] => ({ id, points, edges, count: edges.length });
  return {
    segments: [seg("trunk", [P(-400, 0), P(0, 0)], all), seg("on", [P(0, 0), P(400, 0)], go), seg("off", [P(0, 0), P(0, 400)], leave)],
    paths: all.map((edge, lane) => ({
      edge,
      segments: [{ segment: "trunk", reverse: false, lane }, lane < on ? { segment: "on", reverse: false, lane } : { segment: "off", reverse: false, lane: lane - on }],
    })),
  };
}
const openOf = (graph: SegmentGraph): Set<string> => new Set(graph.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges)));

/** This function gives lanes in the same order at the two ends that all shift to one side. */
function randomRiver(int: Int): RiverLane[] {
  const side = int(0, 1) === 0 ? 1 : -1;
  const [a, b] = [int(1, 8) / 2, int(1, 8) / 2];
  const n = int(1, 8);
  const far = (n * Math.abs(a - b) + int(1, 60) / 2) * side;
  return Array.from({ length: n }, (_, i) => ({ from: i * a, to: i * b + far }));
}

describe("the shape of a river (EDA-016)", () => {
  it("has the same two centers for all its lanes, and each lane goes on a line that touches its two arcs", () => {
    each("river centers", 300, (int, at) => {
      const lanes = randomRiver(int);
      const side = Math.sign(lanes[0]!.to - lanes[0]!.from);
      const half = riverHalf(lanes);
      const { length, shapes } = riverShape(lanes, half + int(1, 40) / 2);
      const centers = shapes.map((s, i) => [lanes[i]!.from + side * s.r1, lanes[i]!.to - side * s.r2] as const);
      for (const [i, { x1, r1, x2, r2 }] of shapes.entries()) {
        const say = `river ${at}, lane ${i}`;
        const { from, to } = lanes[i]!;
        const [c1, c2] = centers[i]!;
        expect(c1, say).toBeCloseTo(centers[0]![0], 6);
        expect(c2, say).toBeCloseTo(centers[0]![1], 6);
        expect(Math.min(r1, r2), say).toBeGreaterThan(0);
        // The distance of each center from the line through the two corners is the radius of its arc.
        const [dx, dy] = [x2 - x1, to - from];
        const line = Math.sqrt(dx * dx + dy * dy);
        const away = (x: number, y: number): number => Math.abs((x - x1) * dy - (y - from) * dx) / line;
        expect(away(0, c1), say).toBeCloseTo(r1, 5);
        expect(away(length, c2), say).toBeCloseTo(r2, 5);
        // The two arcs fit on the line, and no lane goes back on its leg.
        expect(x1 + (length - x2), say).toBeLessThanOrEqual(line + 1e-6);
        expect(x2 - x1, say).toBeGreaterThanOrEqual(-1e-6);
      }
    });
  });

  it("is as short as the arcs permit: the lane with the largest radii has no straight part, or it makes a quarter turn", () => {
    each("river length", 200, (int, at) => {
      const lanes = randomRiver(int);
      const { length, shapes } = riverShape(lanes, riverHalf(lanes) + int(1, 40) / 2);
      const rest = shapes.map(({ x1, x2 }, i) => Math.sqrt((x2 - x1) ** 2 + (lanes[i]!.to - lanes[i]!.from) ** 2) - x1 - (length - x2));
      const quarter = shapes.some(({ x1, x2 }) => Math.abs(x2 - x1) < 1e-6);
      expect(Math.min(...rest) < 1e-6 || quarter, `river ${at}`).toBe(true);
    });
  });

  it("starts a new river at a change of the side, at a lane with no shift, and at a change of the order", () => {
    const lane = (from: number, to: number): RiverLane => ({ from, to });
    expect(riversOf([lane(0, 1), lane(4, 5), lane(8, 9)])).toEqual([[0, 1, 2]]);
    expect(riversOf([lane(8, 9), lane(0, 1), lane(4, 5)])).toEqual([[1, 2, 0]]);
    expect(riversOf([lane(0, -2), lane(4, 2), lane(8, 9)])).toEqual([[0, 1], [2]]);
    expect(riversOf([lane(0, 2), lane(4, 4), lane(8, 9)])).toEqual([[0], [2]]);
    expect(riversOf([lane(0, 9), lane(4, 6), lane(8, 12)])).toEqual([[0], [1, 2]]);
    expect(riversOf([])).toEqual([]);
  });
});

describe("the lanes of a merge as a river", () => {
  const read = (on: number, off: number, width: number, river: boolean): MergeMeasures => {
    const graph = split(on, off);
    const open = openOf(graph);
    return measureMerges(graph, open, width, tracedHighwayCurves(graph, open, width, { maxWidth: 24, river }).curves, 24);
  };

  it("keep the smaller of the two gaps on each merge with room, where separate S curves do not", () => {
    each("river spacing", 25, (int, at) => {
      const [on, off, width] = [int(2, 6), int(2, 6), int(2, 6)];
      const say = `merge ${at}: ${on} + ${off} lanes, ${width} apart`;
      const [river, apart] = [read(on, off, width, true), read(on, off, width, false)];
      expect(river.onwardNear, say).toBe(0);
      expect(apart.onwardNear, say).toBeGreaterThan(0);
    });
  });

  it("have no break of the tangent, and each lane ends where its route ends", () => {
    const graph = split(4, 3);
    const open = openOf(graph);
    const routes = laneRoutes(graph, open, 4, 24);
    const { curves } = tracedHighwayCurves(graph, open, 4, { maxWidth: 24, river: true });
    curves.forEach((c, i) => {
      const drawn = sampleCurve(c.segments, 0.01);
      expect(drawn.at(-1)!.x).toBeCloseTo(routes[i]!.points.at(-1)!.x, 6);
      expect(drawn.at(-1)!.y).toBeCloseTo(routes[i]!.points.at(-1)!.y, 6);
      const turns = drawn.slice(2).map((q, k) => {
        const [a, b] = [drawn[k]!, drawn[k + 1]!];
        return Math.abs(Math.atan2((b.x - a.x) * (q.y - b.y) - (b.y - a.y) * (q.x - b.x), (b.x - a.x) * (q.x - b.x) + (b.y - a.y) * (q.y - b.y)));
      });
      expect(Math.max(...turns)).toBeLessThan(0.15);
    });
  });

  it("have the same curve in the two directions of a lane", () => {
    const graph = split(3, 2);
    const back: SegmentGraph = {
      segments: graph.segments,
      paths: graph.paths.map((p, i) => (i % 2 ? p : { edge: p.edge, segments: p.segments.map((s) => ({ ...s, reverse: true })).reverse() })),
    };
    const open = openOf(graph);
    const [one, two] = [graph, back].map((g) => tracedHighwayCurves(g, open, 4, { maxWidth: 24, river: true }).curves.map((c) => sampleCurve(c.segments, 0.01)));
    one!.forEach((p, i) => {
      const q = i % 2 ? two![i]! : [...two![i]!].reverse();
      const mid = p[Math.floor(p.length / 2)]!;
      expect(Math.min(...q.slice(1).map((b, k) => {
        const a = q[k]!;
        const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((mid.x - a.x) * (b.x - a.x) + (mid.y - a.y) * (b.y - a.y)) / l));
        return Math.sqrt((mid.x - a.x - t * (b.x - a.x)) ** 2 + (mid.y - a.y - t * (b.y - a.y)) ** 2);
      }))).toBeLessThan(0.02);
    });
  });
});

describe("the curve river (EDA-016)", () => {
  /** The samples at the merges, for `highway` and for `river`: the pairs that go on together with less than 95% of their gap, then all pairs. */
  const READS: Readonly<Record<string, readonly [number, number, number, number]>> = {
    "case-dense-groups": [4992, 2166, 10_304, 7540],
    "case-hub-chain": [534, 50, 938, 466],
    "case-many-groups": [4583, 1703, 7702, 5055],
  };

  // The keep rule of the idea has 50% as its limit. The pairs that go on together pass it on each board. All pairs together pass it on no board with many groups.
  it.each(CASES.map((c) => [c.name, c.make()] as const))("keeps the lanes that go on together apart on %s, with no new fault", (name, graph) => {
    const segments = segmentsOf(router.route(graph));
    const open = openOf(segments);
    const space = curveSpace(graph.nodes.map((n) => n.box));
    const [one, two] = [false, true].map((on) => tracedHighwayCurves(segments, open, 4, { maxWidth: 16, space, river: on }).curves);
    const [before, after] = [one!, two!].map((c) => measureMerges(segments, open, 4, c, 16)) as [MergeMeasures, MergeMeasures];
    const [highway, river] = [one!, two!].map((c) => measureHighways(segments, open, 4, c, { space }));
    expect([before.onwardNear, after.onwardNear, before.near, after.near]).toEqual(READS[name]);
    expect(after.onwardNear).toBeLessThan(0.5 * before.onwardNear);
    expect(river!.crossings).toBe(0);
    expect(river!.endCrossings).toBeLessThanOrEqual(highway!.endCrossings);
    expect(river!.breaks).toBeLessThanOrEqual(highway!.breaks);
    expect(river!.through).toBe(0);
    expect(river!.meanSpacing).toBeCloseTo(highway!.meanSpacing, 4);
  });

  it("gives each lane of a board the curve of highwayCurves, a lone route the curve of arc, and runs from the registry", () => {
    const graph = segmentsOf(router.route(denseGroupsBoard()));
    const open = openOf(graph);
    const board = { graph, open, width: 4, maxWidth: 16 };
    const points = laneRoutes(graph, open, 4, 16);
    const expected = tracedHighwayCurves(graph, open, 4, { maxWidth: 16, river: true }).curves;
    for (const index of [0, 7, 40]) expect(riverCurve({ points: points[index]!.points, lane: { board, index } })).toEqual(expected[index]!.segments);
    const lone = [P(0, 0), P(50, 0), P(50, 50)];
    expect(catalogOperators.river.run({ points: lone }, catalogOperators.river.defaults)).toEqual(arcCurve(lone, { radius: 12 }));
    expect(checkOptions(catalogOperators.river, { radius: 20, minRadius: 6 })).toEqual([]);
  });
});
