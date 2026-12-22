import { pointSegmentDistance } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { circlePack } from "../scripts/true-shape-rows.ts";
import { measureRouteFaults } from "./bench/links.ts";
import { boxInDisc, DISC_CORNERS, discCorners, discOf, segmentHitsDisc } from "./discs.ts";
import { rng } from "./fixtures.ts";
import { dist, polylineLength } from "./geom.ts";
import type { Graph, Node } from "./model.ts";
import { cornersRouter } from "./routers/index.ts";
import { Obstacles } from "./visibility.ts";
import { WayFinder } from "./ways.ts";

// The circle obstacles of the option `trueShapes`. Made-up boards only.

const discs = cornersRouter({ name: "corners", trueShapes: true });
const boxes = cornersRouter({ name: "corners" });
const bytes = (v: unknown): string => JSON.stringify(v);
const plain = (g: Graph): Graph => ({ ...g, nodes: g.nodes.map(({ shape: _, ...n }) => n) });
const round = (id: string, x: number, y: number, r: number): Node => ({ id, box: { x, y, w: 2 * r, h: 2 * r }, shape: { kind: "circle", cx: r, cy: r, r } });

describe("the disc of a node", () => {
  it("comes only from a circle inside the box", () => {
    expect(discOf(round("a", 10, 20, 30))).toEqual({ x: 40, y: 50, r: 30 });
    expect(discOf({ id: "b", box: { x: 0, y: 0, w: 60, h: 60 } })).toBeUndefined();
    expect(discOf({ id: "c", box: { x: 0, y: 0, w: 60, h: 60 }, shape: { kind: "circle", cx: 40, cy: 30, r: 30 } })).toBeUndefined();
    expect(discOf({ id: "d", box: { x: 0, y: 0, w: 60, h: 60 }, shape: { kind: "rect", x: 0, y: 0, w: 30, h: 30 } })).toBeUndefined();
  });

  it("has corners whose sides keep the margin, inside the corners of the box", () => {
    const d = { x: 5, y: -7, r: 40 };
    const c = discCorners(d, 6);
    expect(c.length).toBe(DISC_CORNERS);
    c.forEach((p, i) => {
      expect(pointSegmentDistance(d, p, c[(i + 1) % c.length]!)).toBeCloseTo(46, 9);
      expect(dist(p, d)).toBeLessThan(46 * Math.SQRT2);
    });
  });

  it("has an inner box that stays in the disc when both get the pad", () => {
    for (const [r, pad] of [[30, 2.5], [30, 0], [8, 5], [400, 20]] as const) {
      const b = boxInDisc({ x: 0, y: 0, r }, pad)!;
      expect(Math.hypot(b.w / 2 + pad, b.h / 2 + pad)).toBeLessThanOrEqual(r + pad + 1e-9);
    }
    expect(boxInDisc({ x: 0, y: 0, r: 1 }, 20)).toBeUndefined();
  });
});

describe("the obstacles with true shapes", () => {
  it("give the sight of a test of each disc, on random segments", () => {
    const { nodes } = circlePack("loose", 11);
    const obstacles = new Obstacles(nodes, 180, { trueShapes: true });
    const random = rng(3);
    const at = () => ({ x: random() * 1000, y: random() * 900 });
    let clear = 0;
    for (let i = 0; i < 2000; i++) {
      const a = at();
      const b = { x: a.x + (random() - 0.5) * 160, y: a.y + (random() - 0.5) * 160 };
      const pad = random() * 8;
      const seen = !nodes.some((n) => segmentHitsDisc(a, b, discOf(n)!, pad));
      expect(obstacles.clear(a, b, pad)).toBe(seen);
      expect(obstacles.inside(a, pad)).toBe(nodes.some((n) => dist(a, discOf(n)!) < discOf(n)!.r + pad));
      if (seen) clear++;
    }
    // The segments have both answers, so the test reads the two cases.
    expect(clear).toBeGreaterThan(200);
    expect(clear).toBeLessThan(1800);
  });

  it("see a segment through the free corner of the box of a disc, and the box does not", () => {
    const node = round("a", 0, 0, 50);
    const [a, b] = [{ x: -10, y: 15 }, { x: 15, y: -10 }];
    expect(new Obstacles([node], 180).clear(a, b, 0)).toBe(false);
    expect(new Obstacles([node], 180, { trueShapes: true }).clear(a, b, 0)).toBe(true);
  });

  it("join the same links with and without the labels of the free regions", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { nodes } = circlePack("tight", seed);
      const labeled = new WayFinder(nodes, { trueShapes: true, k: 2 }).corners;
      const whole = new WayFinder(nodes, { trueShapes: true, k: 2, joinRegions: false }).corners;
      expect(bytes(labeled.points.map((_, i) => labeled.neighbours(i))), `${seed}`).toBe(bytes(whole.points.map((_, i) => whole.neighbours(i))));
    }
  });
});

describe("the router corners with trueShapes", () => {
  it("changes no route by default, and no route of a board of boxes", () => {
    const g = circlePack("loose", 1);
    expect(bytes(boxes.route(g))).toBe(bytes(boxes.route(plain(g))));
    expect(bytes(discs.route(plain(g)))).toBe(bytes(boxes.route(plain(g))));
    expect(bytes(discs.route(g))).not.toBe(bytes(boxes.route(g)));
  });

  it("goes through no disc of a loose pack, and it keeps half the margin", () => {
    for (let seed = 1; seed <= 3; seed++) {
      const g = circlePack("loose", seed);
      const result = discs.route(g);
      expect(measureRouteFaults(g, result).through).toBe(0);
      expect(result.routes.some((r) => r.through !== undefined)).toBe(false);
      const ends = new Map(g.edges.map((e) => [e.id, [e.source.node, e.target.node]]));
      for (const r of result.routes)
        for (const n of g.nodes) {
          if (ends.get(r.edge)!.includes(n.id)) continue;
          // The first and the last leg go along the normal of a plug, so only the legs between them keep half the margin.
          for (let i = 2; i < r.points.length - 1; i++) expect(pointSegmentDistance(discOf(n)!, r.points[i - 1]!, r.points[i]!) - discOf(n)!.r, `${r.edge} ${n.id}`).toBeGreaterThan(2.5 - 1e-6);
        }
    }
  });

  it("goes a shorter way past the free corner of a box, and `through` names only a disc that the route goes through", () => {
    const g: Graph = {
      nodes: [{ id: "s", box: { x: -160, y: 80, w: 40, h: 40 } }, round("o", 0, 0, 100), { id: "t", box: { x: 320, y: 80, w: 40, h: 40 } }],
      edges: [{ id: "e", source: { node: "s" }, target: { node: "t" } }],
    };
    const [box, disc] = [boxes.route(g).routes[0]!, discs.route(g).routes[0]!];
    expect(polylineLength(disc.points)).toBeLessThan(polylineLength(box.points));
    expect(disc.through).toBeUndefined();
  });

  it("gives the same routes in a session", () => {
    const g = circlePack("tight", 2);
    const session = discs.session!(g);
    expect(bytes(session.route(g.edges))).toBe(bytes(discs.route(g)));
    session.dispose();
  });
});
