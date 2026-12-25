import { describe, expect, it } from "vitest";
import { cornersRouter } from "../../routers/corners.ts";
import { curveSpace } from "../../curves/space.ts";
import { frechet, type Point } from "../../geom.ts";
import { buildSections } from "../../sections.ts";
import type { LevelInput } from "../../strategies/model.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { clipBetween, medoidLevels, medoidOf } from "./index.ts";

testLevelStrategy("medoid");

const a = { x: 0, y: 0, w: 100, h: 100 };
const b = { x: 300, y: 0, w: 100, h: 100 };
const flat = (y: number): Point[] => [{ x: 0, y }, { x: 50, y }, { x: 100, y }];

describe("clipBetween (WILD-012)", () => {
  it("gives the part outside the two boxes, with its ends on the boundaries", () => {
    expect(clipBetween([{ x: 50, y: 50 }, { x: 200, y: 50 }, { x: 200, y: 20 }, { x: 350, y: 20 }], a, b)).toEqual([{ x: 100, y: 50 }, { x: 200, y: 50 }, { x: 200, y: 20 }, { x: 300, y: 20 }]);
    // The route leaves the first box two times, so the last time counts.
    expect(clipBetween([{ x: 90, y: 50 }, { x: 120, y: 50 }, { x: 120, y: 80 }, { x: 80, y: 80 }, { x: 80, y: 90 }, { x: 320, y: 90 }], a, b)).toEqual([{ x: 100, y: 90 }, { x: 300, y: 90 }]);
  });

  it("gives nothing when the route does not join the boxes, or when the boxes touch", () => {
    expect(clipBetween([{ x: 50, y: 50 }, { x: 200, y: 50 }], a, b)).toBeUndefined();
    expect(clipBetween([{ x: 50, y: 50 }, { x: 150, y: 50 }], a, { ...b, x: 100 })).toBeUndefined();
    expect(clipBetween([{ x: 50, y: 50 }, { x: 60, y: 50 }, { x: 150, y: 50 }], a, { ...b, x: 80 })).toBeUndefined();
    expect(clipBetween([], a, b)).toBeUndefined();
  });
});

describe("the level strategy medoid (WILD-012)", () => {
  it("picks the middle line of three, and the first line of a tie", () => {
    expect(medoidOf([flat(0), flat(30), flat(10)])).toBe(2);
    expect(medoidOf([flat(0), flat(30)])).toBe(0);
  });

  it("brings the far links nearer to the routes of their edges, and adds no box to a link", () => {
    const graph = fixture("small-clustered");
    const input = { graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes };
    const base = depthLevels(input);
    const levels = medoidLevels(input);
    const routeOf = new Map(input.routes.map((r) => [r.edge, r.points]));
    const apart = (all: typeof base): number => {
      let sum = 0;
      for (const l of all.slice(1, -1)) {
        const itemOf = new Map(l.items.flatMap((i) => i.nodes.map((n) => [n, i] as const)));
        for (const e of graph.edges) {
          const s = itemOf.get(e.source.node)!;
          const t = itemOf.get(e.target.node)!;
          const part = s === t ? undefined : clipBetween(routeOf.get(e.id)!, s.box, t.box);
          if (part) sum += frechet(part, l.links.find((k) => k.source === s.id && k.target === t.id)!.points);
        }
      }
      return sum;
    };
    expect(apart(levels)).toBeLessThan(apart(base));
    levels.forEach((l, i) => {
      const space = curveSpace(l.items.map((item) => item.box));
      l.links.forEach((k, j) => expect(space.addsHit(k.points, base[i]!.links[j]!.points)).toBe(false));
    });
    expect(levels.at(-1)).toEqual(base.at(-1));
  });
});

describe("the option most of the level strategy medoid (EDA-014)", () => {
  const graph = fixture("small-clustered");
  const input: LevelInput = { graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes };
  const base = depthLevels(input);
  const all = medoidLevels(input);

  it("gives the way of its route to a link of one edge, and keeps the way of depths for each other link", () => {
    let [own, kept] = [0, 0];
    medoidLevels(input, { most: 1 }).slice(0, -1).forEach((level, i) => {
      level.links.forEach((l, j) => {
        if (l.count > 1) expect(l).toEqual(base[i]!.links[j]);
        else expect(l).toEqual(all[i]!.links[j]);
        if (l.count > 1) kept++;
        else if (l.points !== base[i]!.links[j]!.points) own++;
      });
    });
    expect(own).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(0);
  });

  it("gives the levels of the default for a value above each count", () => {
    expect(medoidLevels(input, { most: 1e6 })).toEqual(all);
  });
});
