import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { measureQuality } from "../../bench/quality.ts";
import { rng } from "../../fixtures.ts";
import type { Point } from "../../geom.ts";
import { clustered, flows, hub, parallel } from "../../highways/fixtures.test-util.ts";
import type { Graph } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { IMAGE_DEFAULTS, IMAGE_SCHEMA, imageLoss, imageRoutes, imageStrategy, type ImageLossOptions, type ImageOptions } from "./index.ts";

const line = (...at: number[]): Point[] => at.flatMap((x, i) => (i % 2 === 0 ? [{ x, y: at[i + 1]! }] : []));
const frame = { x: 0, y: 0, w: 128, h: 128 };

describe("the loss of an image of the drawing (RULE-027)", () => {
  it("gives a line the ink 1, and no ink over the cap", () => {
    const loss = imageLoss([], [line(10, 64.5, 118, 64.5)], {}, frame);
    expect(loss.peak).toBeCloseTo(1, 12);
    expect(loss.density).toBe(0);
    expect(loss.total).toBe(0);
  });

  it("counts two near lines, and does not count two far lines or one shared line", () => {
    const at = (y: number): number => imageLoss([], [line(10, 64, 118, 64), line(12, y, 116, y)], {}, frame).density;
    expect(at(64.5)).toBeGreaterThan(5);
    expect(at(80)).toBe(0);
    const a = line(10, 64, 118, 64);
    expect(imageLoss([], [a, a, [...a].reverse()], {}, frame).peak).toBeCloseTo(imageLoss([], [a], {}, frame).peak, 12);
  });

  it("counts the ink in a box, and does not count the ink in a frame", () => {
    const box = { x: 40, y: 40, w: 30, h: 30 };
    const through = [line(10, 55, 118, 55)];
    expect(imageLoss([box], through, {}, frame).boxInk).toBeGreaterThan(20);
    expect(imageLoss([box], [line(10, 90, 118, 90)], {}, frame).boxInk).toBe(0);
    // The box of the drawing is a frame of the small box, so only the ink in the small box counts.
    const outer = { x: 5, y: 5, w: 118, h: 118 };
    expect(imageLoss([outer, box], through, {}, frame).boxInk).toBe(imageLoss([box], through, {}, frame).boxInk);
  });

  it("gives no direction clutter to parallel legs, and the most to legs at right angles with the symmetry 2 (RULE-029)", () => {
    const at = (l: Point[], symmetry: number): number => imageLoss([], [line(20, 64, 108, 64), l], { clutter: 1, symmetry }, frame).clutter;
    const near = line(20, 67, 108, 67);
    const slant = line(30, 30, 98, 98);
    const square = line(64, 20, 64, 108);
    expect(at(near, 2)).toBeLessThan(1e-9);
    expect(at(square, 2)).toBeGreaterThan(at(slant, 2));
    // With the symmetry 4, a crossing at right angles is in order, and a crossing at 45 degrees is not.
    expect(at(square, 4)).toBeLessThan(1e-9);
    expect(at(slant, 4)).toBeGreaterThan(10);
  });

  it("takes the mean over the zoom levels, and a far level shows ink that the near level does not (RULE-031)", () => {
    const lines = [line(10, 60.5, 118, 60.5), line(10, 63.5, 118, 63.5)];
    const near = imageLoss([], lines, { cap: 1, levels: 1 }, frame);
    const both = imageLoss([], lines, { cap: 1, levels: 2 }, frame);
    const far = imageLoss([], lines, { cap: 1, side: 64, levels: 1 }, frame);
    expect(near.density).toBe(0);
    expect(far.density).toBeGreaterThan(0);
    expect(both.density).toBeCloseTo((near.density + far.density) / 2, 9);
  });

  it("gives the gradient of the total: the same as small differences, for seeded drawings and each part", () => {
    const parts: Partial<ImageLossOptions>[] = [
      { density: 1, boxInk: 0 },
      { density: 0, boxInk: 1 },
      { density: 0, boxInk: 0, clutter: 1 },
      { density: 0, boxInk: 0, clutter: 1, symmetry: 4 },
      { density: 2, boxInk: 0.5, clutter: 0.5, levels: 3 },
    ];
    const boxes = [{ x: 30, y: 30, w: 25, h: 40 }];
    let checked = 0;
    for (const [n, options] of parts.entries()) {
      const random = rng(n + 1);
      const lines = [0, 1, 2, 3].map(() => [0, 1, 2, 3].map(() => ({ x: 10 + 100 * random(), y: 10 + 100 * random() })));
      const o = { cap: 0.5, side: 32, ...options };
      const { gradient } = imageLoss(boxes, lines, o, frame);
      const h = 1e-5;
      lines.forEach((l, e) =>
        l.forEach((p, k) => {
          for (const axis of ["x", "y"] as const) {
            const at = (d: number): number => imageLoss(boxes, lines.map((m, i) => (i === e ? m.map((q, j) => (j === k ? { ...p, [axis]: p[axis] + d } : q)) : m)), o, frame).total;
            const small = (at(h) - at(-h)) / (2 * h);
            const exact = gradient[e]![2 * k + (axis === "x" ? 0 : 1)]!;
            // The darkest leg of a cell changes at a bend, so a difference across the change is not exact.
            expect(Math.abs(exact - small), `part ${n}, line ${e}, point ${k}, ${axis}: ${exact} and ${small}`).toBeLessThan(1e-3 * Math.max(1, Math.abs(small)));
            checked++;
          }
        }),
      );
    }
    expect(checked).toBe(160);
  });

  it("gives the loss 0 to a drawing with no lines and no boxes", () => {
    expect(imageLoss([], []).total).toBe(0);
  });
});

/** Four routes that cross one gap of 200 units, with their free legs near each other. */
const crowd: Graph = {
  nodes: [0, 1, 2, 3].flatMap((i) => [
    { id: `l${i}`, box: { x: 0, y: 40 * i, w: 40, h: 20 } },
    { id: `r${i}`, box: { x: 300, y: 40 * i + 90, w: 40, h: 20 } },
  ]),
  edges: [0, 1, 2, 3].map((i) => ({ id: `e${i}`, source: { node: `l${i}` }, target: { node: `r${i}` } })),
};
const crowded = {
  routes: crowd.edges.map((e, i) => ({ edge: e.id, points: line(40, 40 * i + 10, 100, 40 * i + 10, 165 + i, 95 + i, 240, 40 * i + 100, 300, 40 * i + 100) })),
};

describe("the router image (RULE-027, RULE-029 and RULE-031)", () => {
  it("lowers the peak ink of a crowd by 30% or more, and keeps the ends and the angles at the plugs", () => {
    const report = imageRoutes(crowd, crowded, { steps: 100 });
    expect(report.moved).toBeGreaterThan(0);
    expect(report.after.total).toBeLessThan(report.before.total);
    expect(report.after.peak).toBeLessThan(0.7 * report.before.peak);
    report.result.routes.forEach((r, i) => {
      const from = crowded.routes[i]!.points;
      expect(r.points[0]).toEqual(from[0]);
      expect(r.points[r.points.length - 1]).toEqual(from[from.length - 1]);
      expect(r.points[1]!.y).toBeCloseTo(from[1]!.y, 9);
      expect(r.points[r.points.length - 2]!.y).toBeCloseTo(from[from.length - 2]!.y, 9);
    });
  });

  const settings: Partial<ImageOptions>[] = [{}, { clutter: 1 }, { levels: 3, clutter: 0.5, symmetry: 4 }];
  it("gives a loss, a count of crossings and a count of breaks that are never larger than those of `shared`", () => {
    const base = sharedRouter({ name: "shared", rule: byCollection });
    let moved = 0;
    for (const graph of [hub, clustered, flows, parallel, crowd]) {
      const from = base.route(graph);
      const crossings = measureQuality(graph, from).crossings;
      const breaks = checkProperties(graph, from, 1_000_000).length;
      for (const options of settings) {
        const report = imageRoutes(graph, from, options);
        moved += report.moved;
        expect(report.after.total).toBeLessThanOrEqual(report.before.total);
        expect(measureQuality(graph, report.result).crossings).toBeLessThanOrEqual(crossings);
        expect(checkProperties(graph, report.result, 1_000_000).length).toBeLessThanOrEqual(breaks);
        expect(report.result.runs).toBe(from.runs);
      }
    }
    // The gate is empty when no route moves.
    expect(moved).toBeGreaterThan(0);
  }, 60_000);

  it("gives the same routes each time, and does not change its input", () => {
    const from = JSON.stringify(crowded);
    expect(imageRoutes(crowd, crowded)).toEqual(imageRoutes(crowd, crowded));
    expect(JSON.stringify(crowded)).toBe(from);
    expect(imageStrategy.run(clustered, { ...IMAGE_DEFAULTS })).toEqual(imageStrategy.run(clustered, { ...IMAGE_DEFAULTS }));
  }, 60_000);

  it("gives the input routes for 0 steps", () => {
    expect(imageRoutes(crowd, crowded, { steps: 0 }).result).toBe(crowded);
  });

  it("does not send a route through a box that is in the way", () => {
    // The descent pushes the routes apart, and a wall on each side leaves little room.
    const walls: Graph = { ...crowd, nodes: [...crowd.nodes, { id: "w0", box: { x: 150, y: 60, w: 40, h: 30 } }, { id: "w1", box: { x: 150, y: 103, w: 40, h: 30 } }] };
    const report = imageRoutes(walls, crowded, { steps: 100, boxInk: 0 });
    expect(checkProperties(walls, report.result, 1_000_000).length).toBeLessThanOrEqual(checkProperties(walls, crowded, 1_000_000).length);
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(imageStrategy, IMAGE_DEFAULTS)).toEqual([]);
    expect(Object.keys(IMAGE_SCHEMA).sort()).toEqual(Object.keys(IMAGE_DEFAULTS).sort());
  });
});
