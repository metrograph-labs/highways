import { describe, expect, it } from "vitest";
import { linkAgreement } from "../../bench/measures/levels.ts";
import { curveSpace } from "../../curves/space.ts";
import { polylineLength, type Point } from "../../geom.ts";
import type { Level } from "../../model.ts";
import { cornersRouter } from "../../routers/corners.ts";
import { buildSections } from "../../sections.ts";
import type { LevelInput } from "../../strategies/model.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { linkKey } from "../medoid/index.ts";
import { corridorPrice, FOLLOW_PASSES, followLevels } from "./index.ts";

testLevelStrategy("follow");

/** This function gives the price of a polyline. */
const priceOf = (price: (a: Point, b: Point) => number, p: readonly Point[]): number => p.reduce((sum, q, i) => (i > 0 ? sum + price(p[i - 1]!, q) : sum), 0);

/** This function gives the mean share of the links that is outside the corridor of the links of their parents. */
function outside(levels: readonly Level[]): number {
  const shares: number[] = [];
  for (let i = 1; i < levels.length - 1; i++) {
    const parent = (id: string): string => levels[i - 1]!.items.find((p) => p.nodes.includes(levels[i]!.items.find((c) => c.id === id)!.nodes[0]!))!.id;
    const ways = new Map(levels[i - 1]!.links.map((l) => [linkKey(l.source, l.target), l.points]));
    for (const l of levels[i]!.links) {
      const way = ways.get(linkKey(parent(l.source), parent(l.target)));
      if (way) shares.push(priceOf(corridorPrice([way], 1, 12), l.points) / polylineLength(l.points) - 1);
    }
  }
  expect(shares.length).toBeGreaterThan(0);
  return shares.reduce((a, b) => a + b, 0) / shares.length;
}

describe("the price of a corridor", () => {
  const way = [{ x: 0, y: 0 }, { x: 200, y: 0 }];

  it("gives a leg on each way its length, and a far leg the full price", () => {
    const price = corridorPrice([way, way], 2, 10);
    expect(price({ x: 20, y: 1 }, { x: 120, y: 1 })).toBeCloseTo(100, 9);
    expect(price({ x: 20, y: 90 }, { x: 120, y: 90 })).toBeCloseTo(300, 9);
  });

  it("gives a leg on one of two ways the middle price, and never a price below the length", () => {
    const price = corridorPrice([way, [{ x: 0, y: 90 }, { x: 200, y: 90 }]], 2, 10);
    expect(price({ x: 20, y: 0 }, { x: 120, y: 0 })).toBeCloseTo(200, 9);
    expect(price({ x: 3, y: 3 }, { x: 4, y: 3 })).toBeGreaterThanOrEqual(1);
  });

  it("reads cells on the negative side of the axes too", () => {
    const price = corridorPrice([[{ x: -200, y: -50 }, { x: 0, y: -50 }]], 2, 10);
    expect(price({ x: -150, y: -50 }, { x: -50, y: -50 })).toBeCloseTo(100, 9);
  });
});

describe("the level strategy follow (NAT-049, EDA-049, RULE-024)", () => {
  const graph = fixture("small-clustered");
  const input: LevelInput = { graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes };
  const base = depthLevels(input);
  const control = followLevels(input, { kappa: 0 });
  const z9 = (levels: readonly Level[]): number => linkAgreement(graph, levels, input.routes, 1)!;

  it("brings the links nearer to the routes of their edges with the pass up, and the corridor does it", () => {
    const up = z9(followLevels(input, { pass: "up" }));
    expect(up).toBeLessThan(z9(base));
    expect(up).toBeLessThan(z9(control));
  });

  it("brings the links nearer to the links of their parents with the pass down, and the corridor does it", () => {
    const down = outside(followLevels(input, { pass: "down" }));
    expect(down).toBeLessThan(outside(base));
    expect(down).toBeLessThan(outside(control));
  });

  it("gives a cycle that is nearer to the parents than the pass up, and nearer to the routes than the pass down", () => {
    const cycle = followLevels(input, { pass: "cycle" });
    expect(outside(cycle)).toBeLessThan(outside(followLevels(input, { pass: "up" })));
    expect(z9(cycle)).toBeLessThan(z9(followLevels(input, { pass: "down" })));
  });

  it.each(FOLLOW_PASSES)("puts no link through one more box, and keeps the items and the last level, with the pass %s", (pass) => {
    const levels = followLevels(input, { pass });
    expect(levels.map((l) => l.items)).toEqual(base.map((l) => l.items));
    expect(levels.at(-1)).toEqual(base.at(-1));
    levels.forEach((level, i) => {
      const space = curveSpace(level.items.map((item) => item.box));
      level.links.forEach((l, j) => {
        expect([l.source, l.target, l.count]).toEqual([base[i]!.links[j]!.source, base[i]!.links[j]!.target, base[i]!.links[j]!.count]);
        expect(space.addsHit(l.points, base[i]!.links[j]!.points)).toBe(false);
      });
    });
    expect(followLevels(input, { pass })).toEqual(levels);
  });

  it("changes no link with the pass up when the board has no routes", () => {
    expect(followLevels({ ...input, routes: [] }, { pass: "up" })).toEqual(depthLevels({ ...input, routes: [] }));
  });
});
