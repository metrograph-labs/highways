import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { SCREEN_SETS } from "../../bench/screen/index.ts";
import type { Box, Point } from "../../geom.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import type { Graph, Route } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { SKELETON_DEFAULTS, SKELETON_SCHEMA, skeletonBends, skeletonPoint, skeletonStrategy } from "./index.ts";

const low: Box = { x: 0, y: 0, w: 100, h: 20 };
const high: Box = { x: 0, y: 60, w: 100, h: 20 };
/** A street between two boxes, with a route that hugs the first box. */
const street: Graph = {
  nodes: [
    { id: "low", box: low },
    { id: "high", box: high },
    { id: "a", box: { x: -200, y: 0, w: 20, h: 20 } },
    { id: "b", box: { x: 280, y: 0, w: 20, h: 20 } },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};
const hugs: Route[] = [{ edge: "ab", points: [{ x: -180, y: 10 }, { x: 20, y: 22 }, { x: 80, y: 22 }, { x: 280, y: 10 }] }];

describe("skeletonPoint (RULE-059)", () => {
  it("goes to the middle line between two boxes", () => {
    const p = skeletonPoint([low, high], { x: 50, y: 25 }, 48)!;
    expect(p.x).toBe(50);
    expect(p.y).toBeCloseTo(40, 6);
  });

  it("goes away from a corner along the line to the corner, to a point that is equally near to two boxes", () => {
    const right: Box = { x: 130, y: 0, w: 20, h: 80 };
    const from: Point = { x: 103, y: 24 };
    const p = skeletonPoint([low, right], from, 48)!;
    const corner = { x: 100, y: 20 };
    expect((p.x - corner.x) * 4 - (p.y - corner.y) * 3).toBeCloseTo(0, 6);
    expect(Math.sqrt((p.x - corner.x) ** 2 + (p.y - corner.y) ** 2)).toBeCloseTo(130 - p.x, 6);
  });

  it("gives no point with one box, with a box that is out of reach, and on a box", () => {
    expect(skeletonPoint([low], { x: 50, y: 25 }, 48)).toBeUndefined();
    expect(skeletonPoint([low, high], { x: 50, y: 25 }, 10)).toBeUndefined();
    expect(skeletonPoint([low, high], { x: 50, y: 25 }, 4)).toBeUndefined();
    expect(skeletonPoint([low, high], { x: 50, y: 20 }, 48)).toBeUndefined();
    expect(skeletonPoint([], { x: 0, y: 0 }, 48)).toBeUndefined();
  });
});

describe("the router skeleton (RULE-059)", () => {
  it("moves the bends of a street to its middle line, and the ends stay", () => {
    const { routes, tried, free, reached, stopped } = skeletonBends(street, hugs);
    const p = routes[0]!.points;
    expect(tried).toBe(2);
    expect({ free, reached, stopped }).toEqual({ free: 2, reached: 2, stopped: 0 });
    expect([p[0], p.at(-1)]).toEqual([hugs[0]!.points[0], hugs[0]!.points.at(-1)]);
    for (const q of p.slice(1, -1)) expect(q.y).toBeCloseTo(40, 6);
  });

  it("moves a bend a part of the way with a share, and not at all with the share 0", () => {
    for (const q of skeletonBends(street, hugs, { share: 0.5 }).routes[0]!.points.slice(1, -1)) expect(q.y).toBeCloseTo(31, 6);
    expect(skeletonBends(street, hugs, { share: 0 })).toEqual({ routes: hugs, tried: 0, free: 2, reached: 0, stopped: 0 });
  });

  it("refuses a move that brings a leg to a box", () => {
    // The leg from the first bend to the source goes through this box when the bend is on the middle line.
    const wall: Graph = { ...street, nodes: [...street.nodes, { id: "wall", box: { x: -60, y: 22, w: 10, h: 30 } }] };
    const points = skeletonBends(wall, hugs).routes[0]!.points;
    expect(checkProperties(wall, { routes: skeletonBends(wall, hugs).routes })).toEqual([]);
    expect(points[1]!.y).toBeLessThan(30);
  });

  it("stops at the work limit", () => {
    expect(skeletonBends(street, hugs, { moves: 1 }).tried).toBe(1);
    expect(skeletonBends(street, hugs, { moves: 0 })).toEqual({ routes: hugs, tried: 0, free: 2, reached: 0, stopped: 0 });
  });

  it("gives the same routes each time, with no break of a hard rule", { timeout: 30_000 }, () => {
    const shared = sharedRouter({ name: "shared", rule: byCollection });
    for (const graph of [hub, clustered, street]) {
      const first = skeletonStrategy.run(graph, { ...SKELETON_DEFAULTS });
      expect(skeletonStrategy.run(graph, { ...SKELETON_DEFAULTS })).toEqual(first);
      expect(checkProperties(graph, first, 1_000_000)).toEqual([]);
      // A shared way stays shared, so the number of different legs does not rise.
      const legs = (routes: readonly Route[]): number => new Set(routes.flatMap((r) => r.points.slice(1).map((q, i) => JSON.stringify([r.points[i], q])))).size;
      expect(legs(first.routes)).toBeLessThanOrEqual(legs(shared.route(graph).routes));
    }
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(skeletonStrategy, SKELETON_DEFAULTS)).toEqual([]);
    expect(Object.keys(SKELETON_SCHEMA).sort()).toEqual(Object.keys(SKELETON_DEFAULTS).sort());
  });
});

describe("the bends of the first screen set", () => {
  it("come to the skeleton for 77%, and the guard of the boxes stops 1%", () => {
    const sum = { free: 0, reached: 0, stopped: 0 };
    for (const family of SCREEN_SETS["screen-v1"]!.families) {
      for (let seed = 0; seed < family.seeds; seed++) {
        const graph = family.make(seed);
        const { free, reached, stopped } = skeletonBends(graph, sharedRouter({ name: "shared", rule: byCollection }).route(graph).routes);
        sum.free += free;
        sum.reached += reached;
        sum.stopped += stopped;
      }
    }
    expect(sum).toEqual({ free: 5077, reached: 3933, stopped: 58 });
  }, 60_000);
});
