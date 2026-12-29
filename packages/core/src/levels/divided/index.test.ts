import { describe, expect, it } from "vitest";
import type { Graph, Level } from "../../model.ts";
import { cornersRouter } from "../../routers/corners.ts";
import { buildSections } from "../../sections.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { dividedLevels, LINK_DIVIDED_DEFAULTS, LINK_DIVIDED_SCHEMA, sideOfRoad } from "./index.ts";

testLevelStrategy("dividedLinks");

const levelInput = (graph: Graph) => ({ graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes });
const input = levelInput(fixture("small-clustered"));
const base = depthLevels(input);

/** This function gives the count of the links that lie on the line of the link in the other direction, over the levels but the last. */
const hidden = (levels: readonly Level[]): number =>
  levels.slice(0, -1).reduce((n, { links }) => {
    const lines = new Set(links.map((l) => JSON.stringify([l.target, l.source, [...l.points].reverse()])));
    return n + links.filter((l) => lines.has(JSON.stringify([l.source, l.target, l.points]))).length;
  }, 0);

describe("sideOfRoad", () => {
  it("runs at the offset on the right, and keeps the two ends", () => {
    // The y axis points down, so the right of a way to the east is below it.
    expect(sideOfRoad([{ x: 0, y: 0 }, { x: 100, y: 0 }], 6, 10)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 6 }, { x: 90, y: 6 }, { x: 100, y: 0 }]);
  });

  it("gives two sides that do not meet between their ends, for a way and its reverse", () => {
    const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }];
    const go = sideOfRoad(line, 6, 10);
    const back = sideOfRoad([...line].reverse(), 6, 10).reverse();
    expect(go).toEqual([{ x: 0, y: 0 }, { x: 10, y: 6 }, { x: expect.closeTo(94, 9), y: expect.closeTo(6, 9) }, { x: 94, y: 70 }, { x: 100, y: 80 }]);
    expect(back).toEqual([{ x: 0, y: 0 }, { x: 10, y: -6 }, { x: expect.closeTo(106, 9), y: expect.closeTo(-6, 9) }, { x: 106, y: 70 }, { x: 100, y: 80 }]);
  });

  it("uses a third of a short way, and keeps a way with no length", () => {
    expect(sideOfRoad([{ x: 0, y: 0 }, { x: 9, y: 0 }], 2, 10)).toEqual([{ x: 0, y: 0 }, { x: 3, y: 2 }, { x: 6, y: 2 }, { x: 9, y: 0 }]);
    const point = [{ x: 1, y: 1 }, { x: 1, y: 1 }];
    expect(sideOfRoad(point, 2, 10)).toEqual(point);
  });
});

describe("the level strategy divided (RULE-062)", () => {
  it("shows the two directions of a pair of groups as two lines", () => {
    expect(hidden(base)).toBeGreaterThan(0);
    expect(hidden(dividedLevels(input))).toBeLessThan(hidden(base) / 4);
  });

  it("keeps the items, the ends of the links, a link with no partner and the last level", () => {
    const levels = dividedLevels(input);
    const ends = (list: readonly Level[]): unknown[] => list.map((l) => l.links.map((k) => [k.source, k.target, k.count, k.points[0], k.points.at(-1)]));
    expect(levels.map((l) => l.items)).toEqual(base.map((l) => l.items));
    expect(ends(levels)).toEqual(ends(base));
    expect(levels.at(-1)).toEqual(base.at(-1));
    levels.slice(0, -1).forEach((l, i) => {
      const pairs = new Set(l.links.map((k) => `${k.source} ${k.target}`));
      l.links.forEach((k, j) => {
        if (!pairs.has(`${k.target} ${k.source}`)) expect(k).toEqual(base[i]!.links[j]);
      });
    });
  });

  it("gives the levels of depths with no median, and over the work limit", () => {
    expect(dividedLevels(input, { median: 0 })).toEqual(base);
    expect(dividedLevels(input, { most: 0 })).toEqual(base);
  });

  it("puts each direction on the other side with the rule left", () => {
    const right = dividedLevels(input)[1]!.links;
    const left = dividedLevels(input, { rule: "left" })[1]!.links;
    expect(right).not.toEqual(left);
  });

  it("is an operator of the catalog, and declares each option in its schema", () => {
    expect(catalogOperators.dividedLinks.run(input)).toEqual(dividedLevels(input));
    expect(checkOptions(catalogOperators.dividedLinks, LINK_DIVIDED_DEFAULTS)).toEqual([]);
    expect(Object.keys(LINK_DIVIDED_SCHEMA).sort()).toEqual(Object.keys(LINK_DIVIDED_DEFAULTS).sort());
  });
});
