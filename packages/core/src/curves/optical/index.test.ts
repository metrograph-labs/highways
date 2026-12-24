import { describe, expect, it } from "vitest";
import { benchHighways } from "../../bench/curves.ts";
import { denseGroupsBoard, hubChainBoard, manyGroupsBoard } from "../../cases.ts";
import { dist, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import { sharedRouter } from "../../routers/index.ts";
import { runKey, type SegmentGraph } from "../../segments.ts";
import { arcCurve } from "../arc/index.ts";
import { bendLaneRadius, highwayCurves, type OpticalSpacing } from "../highway/index.ts";
import type { ArcSegment } from "../model.ts";
import { OPTICAL_DEFAULTS, opticalCurve } from "./index.ts";

const P = (x: number, y: number): Point => ({ x, y });
const optical = { gain: OPTICAL_DEFAULTS.gain, cap: OPTICAL_DEFAULTS.cap };

/** Three lanes in one bundle with one bend at (0, 0). The second leg has the angle `turn`, in degrees, and each leg has the length `leg`. */
const bend = (turn: number, leg: number): SegmentGraph => ({
  segments: [{ id: "trunk", points: [P(-leg, 0), P(0, 0), P(leg * Math.cos((turn * Math.PI) / 180), leg * Math.sin((turn * Math.PI) / 180))], edges: ["a", "b", "c"], count: 3 }],
  paths: ["a", "b", "c"].map((edge, lane) => ({ edge, segments: [{ segment: "trunk", reverse: false, lane }] })),
});
const open = new Set([runKey(["a", "b", "c"])]);

/** This function gives the arc of each lane at the bend, from the outer lane to the inner lane. */
const arcs = (turn: number, leg: number, o?: OpticalSpacing): ArcSegment[] =>
  highwayCurves(bend(turn, leg), open, 4, o ? { optical: o } : {}).map((c) => {
    const found = c.segments.filter((s): s is ArcSegment => s.kind === "arc");
    // Each lane that is not in the middle also has two arcs at each end of the bundle, where the lanes open and close.
    expect(found.length % 4).toBe(1);
    return found[(found.length - 1) / 2]!;
  });

/** This function gives the middle point of an arc. */
const middle = (a: ArcSegment): Point => P(a.center.x + a.radius * Math.cos(a.start + a.sweep / 2), a.center.y + a.radius * Math.sin(a.start + a.sweep / 2));

/** This function gives the distances between the lanes at the middle of the bend. */
const gaps = (list: readonly ArcSegment[]): number[] => list.slice(1).map((a, i) => dist(middle(a), middle(list[i]!)));

describe("the curve optical (WILD-043)", () => {
  it("puts the lanes 1 + gain · s / R times their spacing apart at the middle of a bend", () => {
    for (const gap of gaps(arcs(90, 200))) expect(gap).toBeCloseTo(4, 9);
    // The spacing is 4 and the radius is 12, so the factor is 1 + 4 / 12.
    for (const gap of gaps(arcs(90, 200, optical))) expect(gap).toBeCloseTo(4 * (1 + 4 / 12), 9);
    for (const gap of gaps(arcs(90, 200, { gain: 4, cap: 1.2 }))) expect(gap).toBeCloseTo(4 * 1.2, 9);
    expect(arcs(90, 200, { gain: 0, cap: 1.5 })).toEqual(arcs(90, 200));
  });

  it("never gives a lane a smaller radius than the center line or than its arc of highway", () => {
    for (const turn of [20, 45, 90, 135]) {
      const plain = arcs(turn, 200);
      arcs(turn, 200, { gain: 4, cap: 2 }).forEach((a, i) => expect(a.radius).toBeGreaterThanOrEqual(Math.min(12, plain[i]!.radius) - 1e-9));
    }
    // A flat turn has no room for the factor 2. Each lane then has the radius of the center line.
    expect(bendLaneRadius(12, 4, P(1, 0), P(0.96, 0.28), 2)).toBe(12);
    expect(bendLaneRadius(12, 4, P(1, 0), P(0.96, 0.28), 1)).toBe(16);
  });

  it("gives less extra space on short legs, so that each arc stays on the half of its leg", () => {
    // The tangent of the center line ends at 12. The inner lane needs more of its leg than that.
    const tight = gaps(arcs(90, 26, optical));
    for (const gap of tight) {
      expect(gap).toBeGreaterThan(4);
      expect(gap).toBeLessThan(4 * (1 + 4 / 12) - 1e-3);
    }
    for (const gap of gaps(arcs(90, 24, optical))) expect(gap).toBeCloseTo(4, 6);
  });

  // The keep rule of the idea: the bends with too little room do not rise.
  const boards: [string, Graph][] = [
    ["case-many-groups", manyGroupsBoard()],
    ["case-dense-groups", denseGroupsBoard()],
    ["case-hub-chain", hubChainBoard()],
  ];
  it.each(boards)("adds no small radius, no break and no crossing in a bundle on %s", (name, graph) => {
    const router = sharedRouter({ name: "shared-all" });
    const [, highway] = benchHighways(router, name, graph);
    let [sum, samples] = [0, 0];
    const onSample = (s: { readonly distance: number; readonly gap: number }): void => {
      sum += s.distance / s.gap;
      samples++;
    };
    const [, arm] = benchHighways(router, name, graph, { optical, onSample });
    expect(sum / samples).toBeGreaterThan(1.02);
    expect(arm!.underMin).toBeLessThanOrEqual(highway!.underMin);
    expect(arm!.breaks).toBeLessThanOrEqual(highway!.breaks);
    expect(arm!.crossings).toBe(0);
    expect(arm!.through).toBe(0);
  });

  it("gives a lone route the curve of arc", () => {
    const lone = [P(0, 0), P(50, 0), P(50, 50)];
    expect(opticalCurve({ points: lone })).toEqual(arcCurve(lone, { radius: 12 }));
  });
});
