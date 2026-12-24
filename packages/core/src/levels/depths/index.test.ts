import { describe, expect, it } from "vitest";
import { makeFixture, FIXTURES } from "../../fixtures.ts";
import { straightRouter } from "../../routers/straight.ts";
import { buildSections, SECTION_DEFAULTS, treeDepth } from "../../sections.ts";
import { depthLevels } from "./index.ts";

const graph = makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!);
const root = buildSections(graph.nodes, SECTION_DEFAULTS);
const { routes } = straightRouter.route(graph);
const input = { graph, root, routes };
const deepest = treeDepth(root);

describe("the level strategy depths", () => {
  const levels = depthLevels(input);

  it("gives one level for each depth of the tree, and a last level with each node alone", () => {
    expect(deepest).toBeGreaterThan(0);
    expect(levels.map((l) => l.depth)).toEqual(Array.from({ length: deepest + 2 }, (_, d) => d));
    expect(levels.at(-1)!.items.map((i) => i.id).sort()).toEqual(graph.nodes.map((n) => n.id).sort());
  });

  it("joins two items one time, and counts each edge between two items", () => {
    for (const level of levels) {
      const keys = level.links.map((l) => JSON.stringify([l.source, l.target]));
      expect(new Set(keys).size, `depth ${level.depth}`).toBe(keys.length);
      expect(level.links.every((l) => l.source !== l.target)).toBe(true);
    }
    const across = graph.edges.filter((e) => e.source.node !== e.target.node).length;
    expect(levels.at(-1)!.links.reduce((s, l) => s + l.count, 0)).toBe(across);
  });

  it("gives a link of the last level the route of its first edge", () => {
    const link = levels.at(-1)!.links[0]!;
    const first = graph.edges.find((e) => e.source.node === link.source && e.target.node === link.target)!;
    expect(link.points).toEqual(routes.find((r) => r.edge === first.id)!.points);
  });

  it("gives only the depths of the option `levels`, and always the last level", () => {
    const some = depthLevels(input, { levels: [0] });
    expect(some.map((l) => l.depth)).toEqual([0, deepest + 1]);
    expect(some[0]).toEqual(levels[0]);
  });
});
