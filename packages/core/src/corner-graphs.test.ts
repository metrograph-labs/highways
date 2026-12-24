// The tests of the shared corner graphs. A shared graph must give the bytes of a new one, and it must not outlive its scope.
import { describe, expect, it } from "vitest";
import { exactBoard } from "./bench/screen/exact-set.ts";
import { resultHash } from "./bench/screen/exercise.ts";
import { cornerGraphOf, shareCornerGraphs } from "./corner-graphs.ts";
import type { Node } from "./model.ts";
import { portfolioMember } from "./portfolio/members.ts";
import { routePortfolio } from "./portfolio/router.ts";
import { Obstacles } from "./visibility.ts";
import { WayFinder } from "./ways.ts";

const nodes = exactBoard("clustered", 12, 3).nodes;
const copy = (list: readonly Node[]): Node[] => list.map((n) => ({ ...n, box: { ...n.box } }));

describe("shareCornerGraphs", () => {
  it("gives one graph for equal boxes and options, and a new one for each difference", () => {
    const { value, counts } = shareCornerGraphs(() => {
      const first = new WayFinder(nodes).corners;
      const moved = copy(nodes);
      moved[0] = { ...moved[0]!, box: { ...moved[0]!.box, x: moved[0]!.box.x + 1 } };
      return {
        same: new WayFinder(copy(nodes)).corners === first,
        others: [
          new WayFinder(moved),
          new WayFinder([...nodes].reverse()),
          new WayFinder(nodes.slice(1)),
          new WayFinder(nodes, { margin: 6 }),
          new WayFinder(nodes, { k: 7 }),
          new WayFinder(nodes, { joinWork: 0 }),
          new WayFinder(nodes, { joinRegions: false }),
          new WayFinder(nodes, { bounds: { x: 0, y: 0, w: 500, h: 500 } }),
        ].map((w) => w.corners === first),
      };
    });
    expect(value.same).toBe(true);
    expect(value.others).toEqual(value.others.map(() => false));
    expect(counts).toEqual({ built: 9, reused: 1 });
  });

  it("keeps the options of a graph with cones or another lattice apart", () => {
    const obstacles = new Obstacles(nodes, 180);
    const options = { margin: 5, k: 8 };
    const { counts } = shareCornerGraphs(() => [options, { ...options, cones: true }, { ...options, lattice: 0 }, options].map((o) => cornerGraphOf(nodes, obstacles, o)));
    expect(counts).toEqual({ built: 3, reused: 1 });
  });

  it("shares no graph out of a scope, after a scope, or after a scope that threw", () => {
    const inside = shareCornerGraphs(() => new WayFinder(nodes).corners).value;
    expect(new WayFinder(nodes).corners).not.toBe(inside);
    let thrown: unknown;
    expect(() =>
      shareCornerGraphs(() => {
        thrown = new WayFinder(nodes).corners;
        throw new Error("stop");
      }),
    ).toThrow("stop");
    const after = new WayFinder(nodes).corners;
    expect(after).not.toBe(thrown);
    expect(new WayFinder(nodes).corners).not.toBe(after);
  });

  it("uses the graphs of the outer scope in an inner scope, and counts each scope by itself", () => {
    const outer = shareCornerGraphs(() => {
      const first = new WayFinder(nodes).corners;
      const inner = shareCornerGraphs(() => new WayFinder(nodes).corners);
      return { same: inner.value === first, inner: inner.counts, still: new WayFinder(nodes).corners === first };
    });
    expect(outer.value).toEqual({ same: true, inner: { built: 0, reused: 1 }, still: true });
    expect(outer.counts).toEqual({ built: 1, reused: 2 });
  });
});

describe("the corner graphs of the portfolio router", () => {
  const boards = [
    ["clustered", 12, 5],
    ["hubs", 24, 6],
    ["fanout", 40, 7],
  ] as const;

  it.each(boards)("gives each member the output that it has alone, on %s with %i nodes", (cls, n, seed) => {
    const graph = exactBoard(cls, n, seed);
    for (const rule of ["collection", "all"] as const) {
      const r = routePortfolio(graph, { rule, k: 8, hashes: "all" });
      for (const m of r.trace.members) {
        const alone = portfolioMember(m.id)!;
        expect(m.outputHash, `${rule} ${m.id}`).toBe(resultHash(alone.run(graph, alone.defaults)));
      }
      // The key and the members need more than one graph for each member. Without the scope, each of these uses is one more build.
      expect(r.graphs.reused, rule).toBeGreaterThanOrEqual(r.members.length);
      expect(r.graphs.built, rule).toBeLessThan(r.members.length);
    }
  });

  it("gives the same counts for each run", () => {
    const graph = exactBoard("clustered", 24, 5);
    expect(routePortfolio(graph).graphs).toEqual(routePortfolio(graph).graphs);
  });
});
