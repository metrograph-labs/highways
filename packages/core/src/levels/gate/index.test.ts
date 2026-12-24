import { describe, expect, it } from "vitest";
import { nestedGridBoard } from "../../cases.ts";
import { curveSpace } from "../../curves/space.ts";
import { polylineLength } from "../../geom.ts";
import type { Graph, Level } from "../../model.ts";
import { cornersRouter } from "../../routers/corners.ts";
import { buildSections } from "../../sections.ts";
import type { LevelInput } from "../../strategies/model.ts";
import { boards, fixture, testLevelStrategy } from "../catalog.test-util.ts";
import { depthLevels } from "../depths/index.ts";
import { gateLevels, sideFlips, sidesOfLinks } from "./index.ts";

testLevelStrategy("gate");

/** This function gives the input of the levels with no routes. Only the last level reads the routes. */
const levelsOnly = (graph: Graph): LevelInput => ({ graph, root: buildSections(graph.nodes), routes: [] });

/** This function gives the board with one box moved by `dx` to the right. */
const moved = (graph: Graph, i: number, dx: number): Graph => ({ ...graph, nodes: graph.nodes.map((n, j) => (j === i ? { ...n, box: { ...n.box, x: n.box.x + dx } } : n)) });

/** This function gives the sum of the lengths of the links over the levels with groups. */
const lengthOf = (levels: readonly Level[]): number => levels.slice(0, -1).reduce((sum, level) => level.links.reduce((s, l) => s + polylineLength(l.points), sum), 0);

/** This function counts the links with sides that the link of their parents does not have. */
function apart(levels: readonly Level[]): number {
  let count = 0;
  for (let i = 1; i < levels.length - 1; i++) {
    const parent = (id: string): string => levels[i - 1]!.items.find((p) => p.nodes.includes(levels[i]!.items.find((c) => c.id === id)!.nodes[0]!))!.id;
    const old = sidesOfLinks(levels[i - 1]!);
    const own = sidesOfLinks(levels[i]!);
    for (const l of levels[i]!.links) {
      const kept = old.get(`${parent(l.source)}\u0000${parent(l.target)}`);
      if (kept && own.get(`${l.source}\u0000${l.target}`)!.join() !== kept.join()) count++;
    }
  }
  return count;
}

describe("the level strategy gate (RULE-053)", () => {
  const graph = fixture("small-clustered");
  const input: LevelInput = { graph, root: buildSections(graph.nodes), routes: cornersRouter({ name: "corners" }).route(graph).routes };
  const base = depthLevels(input);

  it("gives more links the sides of the link of their parents, and a larger margin gives more of them", () => {
    const counts = [0, 0.1, 0.5].map((margin) => apart(gateLevels(input, { margin })));
    expect(apart(base)).toBeGreaterThan(0);
    expect(counts[1]).toBeLessThan(apart(base));
    expect(counts[2]).toBeLessThan(counts[1]!);
    expect(counts[0]).toBeGreaterThanOrEqual(counts[1]!);
  });

  it("makes no link longer than the margin lets it, and puts no link through one more box", () => {
    for (const margin of [0, 0.1, 0.5]) {
      gateLevels(input, { margin }).forEach((level, i) => {
        const space = curveSpace(level.items.map((item) => item.box));
        level.links.forEach((l, j) => {
          const own = base[i]!.links[j]!;
          expect(polylineLength(l.points)).toBeLessThanOrEqual((1 + margin) * polylineLength(own.points) + 1e-9);
          expect(space.addsHit(l.points, own.points)).toBe(false);
        });
      });
    }
  });

  it("keeps the items, the first level and the last level", () => {
    const levels = gateLevels(input);
    expect(levels.map((l) => l.items)).toEqual(base.map((l) => l.items));
    expect(levels[0]).toEqual(base[0]);
    expect(levels.at(-1)).toEqual(base.at(-1));
  });

  it("gives the sides of the drawing before the edit again when nothing moved", () => {
    const before = gateLevels(input, { margin: 0.5 });
    const { links, flips } = sideFlips(before, gateLevels(input, { margin: 0.5, previous: before }));
    expect(links).toBeGreaterThan(0);
    expect(flips).toBe(0);
  });

  // The keep rule of the idea reads the nested grid, and no link of that board flips after a move of 1 unit. So this test reads two boards with flips.
  it.each(["small-clustered", "case-dense-groups"])("lowers the flips of the links by 20%% or more on %s after moves of one box by 32 units, with no more length", (name) => {
    const graph = boards.find(([board]) => board === name)![1];
    const before = depthLevels(levelsOnly(graph));
    const sum = { base: 0, gate: 0, baseLength: 0, gateLength: 0 };
    const step = Math.floor(graph.nodes.length / 8);
    for (let i = 0; i < graph.nodes.length; i += step) {
      const after = levelsOnly(moved(graph, i, 32));
      const [plain, gated] = [depthLevels(after), gateLevels(after, { previous: before })];
      sum.base += sideFlips(before, plain).flips;
      sum.gate += sideFlips(before, gated).flips;
      sum.baseLength += lengthOf(plain);
      sum.gateLength += lengthOf(gated);
    }
    expect(sum.base).toBeGreaterThan(5);
    expect(sum.gate).toBeLessThanOrEqual(0.8 * sum.base);
    expect(sum.gateLength).toBeLessThanOrEqual(sum.baseLength);
  });

  it("has no flip to stop on the nested grid after a move of 1 unit", () => {
    const graph = nestedGridBoard();
    const { links, flips } = sideFlips(depthLevels(levelsOnly(graph)), depthLevels(levelsOnly(moved(graph, 100, 1))));
    expect(links).toBeGreaterThan(300);
    expect(flips).toBe(0);
  });
});
