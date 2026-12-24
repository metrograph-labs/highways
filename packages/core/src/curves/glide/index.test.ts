import { describe, expect, it } from "vitest";
import { benchHighways } from "../../bench/curves.ts";
import { denseGroupsBoard, manyGroupsBoard } from "../../cases.ts";
import type { Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import { sharedRouter } from "../../routers/index.ts";
import { laneRoutes, runKey, segmentsOf, type SegmentGraph } from "../../segments.ts";
import { arcCurve } from "../arc/index.ts";
import { tracedHighwayCurves, type HighwayOptions } from "../highway/index.ts";
import { GLIDE_DEFAULTS, glideCurve } from "./index.ts";

const router = sharedRouter({ name: "shared-all" });
const glide = { length: GLIDE_DEFAULTS.length, slope: GLIDE_DEFAULTS.slope };
const P = (x: number, y: number): Point => ({ x, y });

/** Two lanes that go straight along a bundle. The lane `a` leaves it at (0, 0) on a straight leg with the length `rest`. The shift is half of the lane spacing. */
const exit = (rest: number): SegmentGraph => ({
  segments: [
    { id: "trunk", points: [P(-200, 0), P(0, 0)], edges: ["a", "b"], count: 2 },
    { id: "a", points: [P(0, 0), P(rest, 0)], edges: ["a"], count: 1 },
    { id: "b", points: [P(0, 0), P(0, 200)], edges: ["b"], count: 1 },
  ],
  paths: [
    { edge: "a", segments: [{ segment: "trunk", reverse: false, lane: 0 }, { segment: "a", reverse: false, lane: 0 }] },
    { edge: "b", segments: [{ segment: "trunk", reverse: false, lane: 1 }, { segment: "b", reverse: false, lane: 0 }] },
  ],
});
const open = new Set([runKey(["a", "b"])]);

/** This function gives the length along its leg of the S curve where the lane `a` leaves the bundle, for one lane spacing. */
function shiftLength(width: number, rest: number, options: HighwayOptions): number {
  const { curves, jogs } = tracedHighwayCurves(exit(rest), open, width, { jog: "quintic", ...options });
  // The first S curve is at the start of the trunk, where the two lanes open.
  expect(jogs[0]).toHaveLength(2);
  const [first, last] = jogs[0]![1]!;
  return curves[0]!.segments[last]!.to.x - curves[0]!.segments[first - 1]!.to.x;
}

describe("the curve glide (WILD-041)", () => {
  it("shifts a lane over the length max(length, slope · shift)", () => {
    // The shifts are 1, 5 and 10. A quintic with the radius 12 needs less than 8.4 · sqrt(shift).
    expect(shiftLength(2, 400, { glide })).toBeCloseTo(20, 9);
    expect(shiftLength(10, 400, { glide })).toBeCloseTo(40, 9);
    expect(shiftLength(20, 400, { glide })).toBeCloseTo(80, 9);
  });

  it("gives a shorter glide on a short leg, and never a shorter one than the quintic of highway", () => {
    const short = shiftLength(20, 80, { glide });
    // The glide stays on the half of its leg.
    expect(short).toBeLessThanOrEqual(40 + 1e-9);
    expect(short).toBeGreaterThan(39);
    expect(short).toBeGreaterThan(shiftLength(20, 80, {}));
    expect(shiftLength(20, 80, { glide: { length: 2, slope: 0 } })).toBe(shiftLength(20, 80, {}));
  });

  // The keep rule of the idea has two parts. The median peak passes it, and the largest peak does not: that S curve is on a leg with no room.
  const boards: [string, Graph][] = [
    ["case-many-groups", manyGroupsBoard()],
    ["case-dense-groups", denseGroupsBoard()],
  ];
  it.each(boards)("bends the S curves less than half as much as highway on %s, with no new fault", (name, graph) => {
    const [, highway] = benchHighways(router, name, graph);
    const [, arm] = benchHighways(router, name, graph, { jogs: ["quintic"], glide });
    expect(arm!.jogs!.count).toBe(highway!.jogs!.count);
    expect(arm!.jogs!.peakMedian).toBeLessThan(0.5 * highway!.jogs!.peakMedian);
    expect(arm!.crossings).toBe(0);
    expect(arm!.endCrossings).toBeLessThanOrEqual(highway!.endCrossings);
    expect(arm!.breaks).toBeLessThanOrEqual(highway!.breaks);
    expect(arm!.through).toBe(0);
  });

  it("gives each lane of a board the curve of highwayCurves with its options, and a lone route the curve of arc", () => {
    const graph = segmentsOf(router.route(denseGroupsBoard()));
    const all = new Set(graph.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges)));
    const board = { graph, open: all, width: 4, maxWidth: 16 };
    const points = laneRoutes(graph, all, 4, 16);
    const expected = tracedHighwayCurves(graph, all, 4, { maxWidth: 16, jog: "quintic", glide }).curves;
    for (const index of [0, 7, 40]) expect(glideCurve({ points: points[index]!.points, lane: { board, index } })).toEqual(expected[index]!.segments);
    const lone = [P(0, 0), P(50, 0), P(50, 50)];
    expect(glideCurve({ points: lone })).toEqual(arcCurve(lone, { radius: 12 }));
  });
});
