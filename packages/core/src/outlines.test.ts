import { pointInRings, pointSegmentDistance, type Region } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { outlinePack, throughShapes, type OutlinePack } from "../scripts/outline-rows.ts";
import { rng } from "./fixtures.ts";
import { polylineLength, type Point } from "./geom.ts";
import type { Graph, Node } from "./model.ts";
import { boxInOutline, outlineCorners, outlineHolds, outlineOf, pointInOutline, segmentHitsOutline, segmentThroughOutline, type Outline } from "./outlines.ts";
import { cornersRouter } from "./routers/index.ts";
import { Obstacles } from "./visibility.ts";
import { WayFinder } from "./ways.ts";

// The polygons, the holes and the ellipses of the option `trueShapes`. Made-up boards only.

const shaped = cornersRouter({ name: "corners", trueShapes: true });
const boxed = cornersRouter({ name: "corners" });
const bytes = (v: unknown): string => JSON.stringify(v);
const plain = (g: Graph): Graph => ({ ...g, nodes: g.nodes.map(({ shape: _, ...n }) => n) });
const square = (at: number, side: number): [number, number][] => [[at, at], [at + side, at], [at + side, at + side], [at, at + side]];
const node = (shape: Region, w = 100, h = 100): Node => ({ id: "n", box: { x: 0, y: 0, w, h }, shape });
const outline = (shape: Region, w = 100, h = 100): Outline => outlineOf(node(shape, w, h))!;

const DIAMOND: Region = { kind: "polygon", points: [[50, 0], [100, 50], [50, 100], [0, 50]] };
const FRAME: Region = { kind: "polygon", points: square(0, 100), holes: [square(20, 60)] };
/** A U with its open side at the top. */
const CUP: Region = { kind: "polygon", points: [[0, 0], [25, 0], [25, 75], [75, 75], [75, 0], [100, 0], [100, 100], [0, 100]] };
const NEEDLE: Region = { kind: "polygon", points: [[0, 45], [100, 50], [0, 55]] };
const ELLIPSE: Region = { kind: "ellipse", cx: 50, cy: 50, rx: 50, ry: 20 };
const PART: Region = { kind: "rect", x: 10, y: 20, w: 50, h: 30 };
const SHAPES = { DIAMOND, FRAME, CUP, NEEDLE, ELLIPSE, PART };

/** This function gives the distance from a point to the solid of an outline, from its definition. */
function gap(p: Point, o: Outline): number {
  if (pointInRings(p.x, p.y, o.rings)) return 0;
  // The test of a segment asks for 600,000 gaps, so this loop makes no array.
  let least = Infinity;
  for (const r of o.rings) {
    let [ax, ay] = r[r.length - 1]!;
    for (const [x, y] of r) {
      least = Math.min(least, pointSegmentDistance(p, { x: ax, y: ay }, { x, y }));
      [ax, ay] = [x, y];
    }
  }
  return least;
}

describe("the outline of a node", () => {
  it("comes from a polygon, an ellipse and a part of the box, at the place of the box", () => {
    const o = outlineOf({ id: "a", box: { x: 10, y: 20, w: 100, h: 100 }, shape: DIAMOND })!;
    expect(o.rings).toEqual([[[60, 20], [110, 70], [60, 120], [10, 70]]]);
    expect([outline(DIAMOND), outline(ELLIPSE), outline(PART)].map((v) => v.convex)).toEqual([true, true, true]);
    expect([outline(FRAME), outline(CUP)].map((v) => v.convex)).toEqual([false, false]);
    expect(outline(FRAME).rings.length).toBe(2);
  });

  it("does not come from a box, a circle, a shape out of its box and a shape with no area", () => {
    const none: (Region | undefined)[] = [
      undefined,
      { kind: "rect", x: 0, y: 0, w: 100, h: 100 },
      { kind: "circle", cx: 50, cy: 50, r: 50 },
      { kind: "ellipse", cx: 70, cy: 50, rx: 50, ry: 20 },
      { kind: "ellipse", cx: 50, cy: 50, rx: 50, ry: 0 },
      { kind: "polygon", points: [] },
      { kind: "polygon", points: [[0, 0], [100, 100]] },
      { kind: "polygon", points: [[0, 0], [50, 50], [100, 100]] },
      { kind: "polygon", points: [[0, 0], [100, 0], [Number.NaN, 100]] },
      { kind: "polygon", points: [[0, 0], [120, 0], [0, 100]] },
    ];
    for (const shape of none) expect(outlineOf({ id: "a", box: { x: 0, y: 0, w: 100, h: 100 }, ...(shape ? { shape } : {}) }), bytes(shape)).toBeUndefined();
  });

  it("holds an ellipse between the ellipse and a frame that stays in the box", () => {
    const o = outline(ELLIPSE);
    const far = (x: number, y: number): number => Math.hypot((x - 50) / 50, (y - 50) / 20);
    for (const [x, y] of o.rings[0]!) expect(far(x, y)).toBeLessThan(1.005);
    for (const [x, y] of [...o.rings[0]!, ...o.frame[0]!]) expect(x >= -1e-9 && x <= 100 + 1e-9 && y >= 30 - 1e-9 && y <= 70 + 1e-9).toBe(true);
    for (let i = 0; i < 360; i++) {
      const p = { x: 50 + 49.999 * Math.cos((i * Math.PI) / 180), y: 50 + 19.999 * Math.sin((i * Math.PI) / 180) };
      expect(pointInOutline(p, o, 0)).toBe(true);
      expect(pointInRings(p.x, p.y, o.frame)).toBe(true);
    }
  });
});

describe("the tests of a segment", () => {
  for (const [name, shape] of Object.entries(SHAPES)) {
    it(`agree with many points of the segment: ${name}`, () => {
      const o = outline(shape);
      const random = rng(7);
      const at = (): Point => ({ x: 160 * random() - 30, y: 160 * random() - 30 });
      const seen = { hit: 0, clear: 0, through: 0 };
      for (let i = 0; i < 1500; i++) {
        const a = at();
        const b = { x: a.x + 120 * (random() - 0.5), y: a.y + 120 * (random() - 0.5) };
        const pad = i % 3 === 0 ? 0 : 8 * random();
        const steps = 400;
        const step = Math.hypot(b.x - a.x, b.y - a.y) / steps;
        const gaps = Array.from({ length: steps + 1 }, (_, k) => gap({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps }, o));
        const least = Math.min(...gaps);
        const hit = segmentHitsOutline(a, b, o, pad);
        // The samples can miss the nearest point by less than one step, so a near miss has no answer here.
        if (least === 0 || least < pad) expect(hit, `${i}`).toBe(true);
        else if (least > pad + step) expect(hit, `${i}`).toBe(false);
        expect(pointInOutline(a, o, pad)).toBe(gaps[0]! === 0 || gaps[0]! < pad);
        seen[hit ? "hit" : "clear"]++;
        if (segmentThroughOutline(a, b, o, 0.5)) {
          seen.through++;
          expect(least, `${i}`).toBe(0);
        } else expect(gaps.filter((g) => g === 0).length * step, `${i}`).toBeLessThan(name === "NEEDLE" ? 200 : 40);
      }
      expect(Math.min(seen.hit, seen.clear, seen.through)).toBeGreaterThan(20);
    });
  }

  it("do not count a touch: a segment along a side or through a corner", () => {
    const o = outline(DIAMOND);
    expect(segmentHitsOutline({ x: 0, y: 50 }, { x: 50, y: 0 }, o, 0)).toBe(false);
    expect(segmentHitsOutline({ x: 0, y: 0 }, { x: 100, y: 0 }, o, 0)).toBe(false);
    expect(segmentHitsOutline({ x: 0, y: 0 }, { x: 50, y: 50 }, o, 0)).toBe(true);
    // The segment goes through the diamond from corner to corner, so it crosses no side inside that side.
    expect(segmentHitsOutline({ x: 50, y: -10 }, { x: 50, y: 110 }, o, 0)).toBe(true);
    expect([outlineHolds({ x: 25, y: 25 }, o), outlineHolds({ x: 24, y: 25 }, o), outlineHolds({ x: 50, y: 50 }, o)]).toEqual([true, false, true]);
  });

  it("read the rule of the measure: a part longer than the tolerance, in the shape made smaller by it", () => {
    const [d, e, f] = [outline(DIAMOND), outline(ELLIPSE), outline(FRAME)];
    // A segment 0.3 inside a side of the diamond, and one 1 inside it.
    const beside = (inset: number): boolean => segmentThroughOutline({ x: inset, y: 50 + inset }, { x: 50 + inset, y: inset }, d, 0.5);
    expect([beside(0.2), beside(1)]).toEqual([false, true]);
    expect(segmentThroughOutline({ x: 0, y: 30.4 }, { x: 100, y: 30.4 }, e, 0.5)).toBe(false);
    expect(segmentThroughOutline({ x: 0, y: 31 }, { x: 100, y: 31 }, e, 0.5)).toBe(true);
    // A segment in the hole goes through nothing, and a segment out of the hole goes through the wall.
    expect(segmentThroughOutline({ x: 25, y: 25 }, { x: 75, y: 75 }, f, 0.5)).toBe(false);
    expect(segmentThroughOutline({ x: 50, y: 50 }, { x: 50, y: -10 }, f, 0.5)).toBe(true);
  });
});

describe("the corners and the inner box of an outline", () => {
  it("keep the margin from the shape, and give a right corner the point of a box", () => {
    for (const [name, shape] of Object.entries(SHAPES)) {
      const o = outline(shape);
      const corners = outlineCorners(o, 6);
      // A corner in a tight notch can be nearer to a different side. No shape here has such a notch.
      for (const c of corners) expect(gap(c, o), name).toBeGreaterThan(6 - 1e-9);
      for (const c of corners) expect(gap(c, o), name).toBeLessThan(6 * Math.SQRT2 + 10);
    }
    const part = outlineCorners(outline(PART), 5).map((p) => `${p.x.toFixed(6)},${p.y.toFixed(6)}`).sort();
    expect(part).toEqual(["5.000000,15.000000", "5.000000,55.000000", "65.000000,15.000000", "65.000000,55.000000"]);
    // The 4 corners of the outer ring and no corner of the hole: each corner of the hole points into the frame.
    expect(outlineCorners(outline(FRAME), 5).length).toBe(4);
    // The sharp point of the needle turns by more than 90 degrees, so it gives two points.
    expect(outlineCorners(outline(NEEDLE), 5).length).toBe(6);
    expect(outlineCorners(outline(ELLIPSE), 5).length).toBe(8);
  });

  it("do not depend on the direction of the rings", () => {
    const back: Region = { kind: "polygon", points: [...square(0, 100)].reverse(), holes: [[...square(20, 60)].reverse()] };
    const key = (r: Region): string[] => outlineCorners(outline(r), 5).map((p) => `${p.x.toFixed(6)},${p.y.toFixed(6)}`).sort();
    expect(key(back)).toEqual(key(FRAME));
  });

  it("give a box whose padded corners are in the padded shape", () => {
    for (const shape of [DIAMOND, ELLIPSE, PART]) {
      const o = outline(shape);
      for (const pad of [0.5, 2.5, 10]) {
        const b = boxInOutline(o, pad)!;
        for (const x of [b.x - pad, b.x + b.w + pad]) for (const y of [b.y - pad, b.y + b.h + pad]) expect(gap({ x, y }, o)).toBeLessThan(pad);
      }
    }
    expect(boxInOutline(outline(FRAME), 2.5)).toBeUndefined();
    expect(boxInOutline(outline(CUP), 2.5)).toBeUndefined();
  });
});

describe("the router corners with polygons, holes and ellipses", () => {
  const packs: readonly OutlinePack[] = ["loose", "diamonds", "ellipses", "rings"];

  it.each(packs)("changes no route by default, and no route of a board of boxes: the pack %s", (pack) => {
    const g = outlinePack(pack, 1);
    const [byBox, byPlainBox] = [bytes(boxed.route(g)), bytes(boxed.route(plain(g)))];
    expect(byBox).toBe(byPlainBox);
    expect(bytes(shaped.route(plain(g)))).toBe(byPlainBox);
    expect(bytes(shaped.route(g))).not.toBe(byBox);
  });

  it("goes through no shape of a loose pack and of a pack of frames, and it names no such node", () => {
    for (const pack of ["loose", "rings"] as const) {
      const g = outlinePack(pack, 2);
      const result = shaped.route(g);
      expect(throughShapes(g, result), pack).toBe(0);
      expect(result.routes.some((r) => r.through !== undefined), pack).toBe(false);
    }
  });

  it("keeps an edge between two boxes in a hole inside the hole", () => {
    const g = outlinePack("rings", 3);
    const rings = new Map(g.nodes.filter((n) => n.id.startsWith("ring")).map((n) => [n.id.slice(4), n.box]));
    const source = new Map(g.edges.map((e) => [e.id, e.source.node]));
    for (const r of shaped.route(g).routes) {
      const box = rings.get(source.get(r.edge)!.slice(1).split("-")[0]!)!;
      for (const p of r.points) expect(p.x > box.x + 20 && p.x < box.x + box.w - 20 && p.y > box.y + 20 && p.y < box.y + box.h - 20, r.edge).toBe(true);
    }
  });

  it("goes a shorter way past the free corner of a box, for each shape", () => {
    const wide = (shape: Region): Node => ({ id: "o", box: { x: 0, y: 0, w: 200, h: 200 }, shape });
    const slanted: Region = { kind: "polygon", points: [[100, 0], [200, 100], [100, 200], [0, 100]] };
    for (const shape of [slanted, { kind: "ellipse", cx: 100, cy: 100, rx: 100, ry: 60 }, { kind: "rect", x: 0, y: 40, w: 200, h: 120 }] as const) {
      const g: Graph = {
        nodes: [{ id: "s", box: { x: -160, y: 80, w: 40, h: 40 } }, wide(shape), { id: "t", box: { x: 320, y: 80, w: 40, h: 40 } }],
        edges: [{ id: "e", source: { node: "s" }, target: { node: "t" } }],
      };
      const [box, way] = [boxed.route(g).routes[0]!, shaped.route(g).routes[0]!];
      expect(polylineLength(way.points), shape.kind).toBeLessThan(polylineLength(box.points));
      expect(way.through, shape.kind).toBeUndefined();
      expect(throughShapes(g, { routes: [way] }), shape.kind).toBe(0);
    }
  });

  it.each(packs)("joins the same links with and without the labels of the free regions: the pack %s", (pack) => {
    for (let seed = 1; seed <= 2; seed++) {
      const { nodes } = outlinePack(pack, seed);
      const labeled = new WayFinder(nodes, { trueShapes: true, k: 2 }).corners;
      const whole = new WayFinder(nodes, { trueShapes: true, k: 2, joinRegions: false }).corners;
      expect(bytes(labeled.points.map((_, i) => labeled.neighbours(i))), `${pack} ${seed}`).toBe(bytes(whole.points.map((_, i) => whole.neighbours(i))));
    }
  });

  it("gives the same routes in a session", () => {
    const g = outlinePack("ellipses", 2);
    const session = shaped.session!(g);
    expect(bytes(session.route(g.edges))).toBe(bytes(shaped.route(g)));
    session.dispose();
  });
});

describe("the obstacles with outlines", () => {
  it("see a segment in a hole and past a slanted side, and a stop there does not touch the node", () => {
    const frame = node(FRAME);
    const diamond = node(DIAMOND);
    const [a, b] = [{ x: 30, y: 30 }, { x: 70, y: 70 }];
    expect(new Obstacles([frame], 180).clear(a, b, 2)).toBe(false);
    const open = new Obstacles([frame], 180, { trueShapes: true });
    expect([open.clear(a, b, 2), open.inside(a, 2), open.touches(a), open.touches({ x: 20, y: 50 }), open.touches({ x: 10, y: 50 })]).toEqual([true, false, false, true, true]);
    const slanted = new Obstacles([diamond], 180, { trueShapes: true });
    expect([slanted.clear({ x: 0, y: 20 }, { x: 20, y: 0 }, 2), slanted.touches({ x: 10, y: 10 }), slanted.disc(diamond)]).toEqual([true, false, undefined]);
  });
});
