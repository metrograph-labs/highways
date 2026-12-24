import { describe, expect, it } from "vitest";
import { BACKTRACK_MIN, BACKTRACK_SHARE, backtrackOf, measureRouteFaults } from "../bench/links.ts";
import { checkProperties } from "../bench/properties.ts";
import { measureQuality } from "../bench/quality.ts";
import { sameData } from "../bench/run.ts";
import { highwaysRegistry } from "../families/index.ts";
import { makeFixture, type FixtureKind } from "../fixtures.ts";
import { dist, polylineLength, type Box } from "../geom.ts";
import { outerGraph, type Graph, type Result } from "../model.ts";
import { buildSections, treeDepth } from "../sections.ts";
import { cornersRouter } from "./corners.ts";
import { sectionsRouter, type SectionsOptions } from "./sections.ts";

const box = (x: number, y: number): Box => ({ x, y, w: 40, h: 20 });

// Two groups of two nodes, far apart. Each node at the top left has an edge to each node at the bottom right.
const groups: Graph = {
  nodes: [
    { id: "a0", box: box(0, 0) },
    { id: "a1", box: box(60, 0) },
    { id: "b0", box: box(1000, 1000) },
    { id: "b1", box: box(1060, 1000) },
  ],
  edges: [
    { id: "e00", source: { node: "a0" }, target: { node: "b0" } },
    { id: "e01", source: { node: "a0" }, target: { node: "b1" } },
    { id: "e10", source: { node: "a1" }, target: { node: "b0" } },
    { id: "e11", source: { node: "a1" }, target: { node: "b1" } },
  ],
};

const length = (g: Graph, stretch: number): number =>
  sectionsRouter({ name: "s", stretch })
    .route(g)
    .routes.reduce((s, r) => s + polylineLength(r.points), 0);

describe("sectionsRouter", () => {
  it("gives the edges between two far groups one shared way", () => {
    const result = sectionsRouter({ name: "sections", cap: 2 }).route(groups);
    expect(checkProperties(groups, result)).toEqual([]);
    const widest = [...(result.runs ?? [])].sort((p, q) => q.edges.length - p.edges.length)[0];
    expect([...(widest?.edges ?? [])].sort()).toEqual(["e00", "e01", "e10", "e11"]);
  });

  const kinds: FixtureKind[] = ["uniform", "clustered", "grid", "hubs", "collections"];
  it.each([2, Infinity].flatMap((stretch) => kinds.map((kind) => ({ stretch, kind }))))(
    "keeps the hard rules on generated graphs, without routes that go out and back (property, 3 seeds, kind $kind, stretch $stretch)",
    ({ stretch, kind }) => {
      for (let seed = 1; seed <= 3; seed++) {
        const g = makeFixture({ name: "t", kind, nodes: 120, edgesPerNode: 2, seed, fixedPorts: 0.2 });
        const result = sectionsRouter({ name: "sections", stretch }).route(g);
        const tag = `${stretch} ${kind} ${seed}`;
        expect(checkProperties(g, result), tag).toEqual([]);
        expect(measureRouteFaults(g, result).backtrack, tag).toBe(0);
        const levels = result.levels ?? [];
        expect(levels).toHaveLength(treeDepth(buildSections(g.nodes)) + 2);
        // The first level is one item with all the nodes. The last level shows each node alone.
        expect(levels[0]!.items).toHaveLength(1);
        expect(levels[0]!.links).toHaveLength(0);
        expect(levels[levels.length - 1]!.items).toHaveLength(g.nodes.length);
        if (stretch === Infinity) expect((result.runs ?? []).length, tag).toBeGreaterThan(0);
      }
    },
  );

  it("measures the hub way on the direct way with hubTest direct, so a maze keeps ways through the hubs", () => {
    const maze = outerGraph(highwaysRegistry().generate("maze", 59, { cols: 24, rows: 16, nodes: 60, edges: 120 } as never).graph);
    const route = (options: Partial<SectionsOptions>) => sectionsRouter({ name: "sections", ...options }).route(maze);
    // One section for all the nodes gives the direct way of each edge.
    const alone = route({ cap: Infinity }).routes;
    const line = route({});
    const direct = route({ hubTest: "direct" });
    expect(sameData(route({ hubTest: "line" }), line)).toBe(true);
    const onHubs = (r: Result): number => r.routes.filter((x, i) => !sameData(x.points, alone[i]!.points)).length;
    expect(onHubs(line)).toBeLessThan(maze.edges.length * 0.05);
    expect(onHubs(direct)).toBeGreaterThan(maze.edges.length * 0.25);
    expect((direct.runs ?? []).length).toBeGreaterThan((line.runs ?? []).length + 10);
    expect(measureRouteFaults(maze, direct).through).toBe(0);
    // The limits hold against the direct way: `stretch` 2, `stretchPad` 4 times the margin 5, and the limits of `goesOutAndBack`.
    for (const [i, r] of direct.routes.entries()) {
      const a = alone[i]!.points;
      const span = dist(a[0]!, a[a.length - 1]!);
      expect(polylineLength(r.points)).toBeLessThanOrEqual(2 * polylineLength(a) + 20 + 1e-9);
      expect(backtrackOf(r.points)).toBeLessThanOrEqual(backtrackOf(a) + Math.max(BACKTRACK_MIN, BACKTRACK_SHARE * span) + 1e-9);
    }
  });

  it("gives shorter routes with a stretch limit, and less ink than the corner router without one", () => {
    const g = makeFixture({ name: "t", kind: "collections", nodes: 150, edgesPerNode: 2, seed: 9 });
    expect(length(g, 2)).toBeLessThan(length(g, Infinity));
    const corners = measureQuality(g, cornersRouter({ name: "corners" }).route(g)).ink;
    const tree = measureQuality(g, sectionsRouter({ name: "sections-tree", stretch: Infinity }).route(g)).ink;
    expect(tree).toBeLessThan(corners);
  });

  it("gives the same result for the same input", () => {
    const g = makeFixture({ name: "t", kind: "hubs", nodes: 100, edgesPerNode: 3, seed: 4 });
    const router = sectionsRouter({ name: "sections" });
    expect(JSON.stringify(router.route(g))).toBe(JSON.stringify(router.route(g)));
  });
});
