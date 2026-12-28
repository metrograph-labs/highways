import { describe, expect, it } from "vitest";
import { center, dist, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import { allSections, buildSections, checkSections, type Section } from "../../sections.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { fixture } from "../catalog.test-util.ts";
import { HUB_SPRING_DEFAULTS, HUB_SPRING_SCHEMA, hubSpringGroups, pushApart } from "./index.ts";

const graph: Graph = fixture("small-clustered");
/** This function gives the tree with no hub. */
const bare = ({ hub: _, children, ...s }: Section): Section => ({ ...s, children: children.map(bare) }) as Section;

describe("pushApart (RULE-056)", () => {
  it("rests two points with one ideal place at the spacing, around that place", () => {
    const [a, b] = pushApart([{ x: 5, y: 5 }, { x: 5, y: 5 }], 10, 200) as [Point, Point];
    expect(dist(a, b)).toBeCloseTo(10, 6);
    expect(a).toEqual({ x: expect.closeTo(0, 6), y: 5 });
    expect(b).toEqual({ x: expect.closeTo(10, 6), y: 5 });
  });

  it("keeps the points at their ideal places with no step, no spacing or one point", () => {
    const want = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    expect(pushApart(want, 10, 0)).toEqual(want);
    expect(pushApart(want, 0, 30)).toEqual(want);
    expect(pushApart(want.slice(0, 1), 10, 30)).toEqual(want.slice(0, 1));
  });

  it("puts each point back in its region after each step", () => {
    const at = pushApart([{ x: 1, y: 0 }, { x: 2, y: 0 }], 10, 30, (p, i) => ({ x: i === 0 ? Math.max(0, p.x) : p.x, y: 0 }));
    expect(at[0]!.x).toBe(0);
    expect(at[1]!.x).toBeGreaterThan(5);
  });
});

describe("the grouping rule hub-springs (RULE-056)", () => {
  it("gives the sections of quadtree, with a hub in the cell of each section of two nodes or more", () => {
    const tree = hubSpringGroups(graph);
    expect(() => checkSections(tree, graph.nodes.length)).not.toThrow();
    expect(bare(tree)).toEqual(buildSections(graph.nodes));
    for (const { cell, hub, nodes } of allSections(tree)) {
      expect(hub !== undefined).toBe(nodes.length >= 2);
      if (hub) expect(hub.x >= cell.x && hub.x < cell.x + cell.w && hub.y >= cell.y && hub.y < cell.y + cell.h).toBe(true);
    }
    expect(hubSpringGroups(graph)).toEqual(tree);
  });

  it("puts a hub at the middle of its boxes with no pull and no repulsion", () => {
    for (const { cell, hub, nodes } of allSections(hubSpringGroups(graph, { pull: 0, spacing: 0 }))) {
      if (!hub) continue;
      const mean = nodes.map((i) => center(graph.nodes[i]!.box)).reduce((m, c) => ({ x: m.x + c.x / nodes.length, y: m.y + c.y / nodes.length }), { x: 0, y: 0 });
      expect(hub.x).toBeCloseTo(Math.max(cell.x, Math.min(cell.x + cell.w, mean.x)), 3);
      expect(hub.y).toBeCloseTo(Math.max(cell.y, Math.min(cell.y + cell.h, mean.y)), 3);
    }
  });

  it("pulls a hub to the far ends of the edges that leave its section", () => {
    /** The sum of the distances from the hub of each section to the far ends of its edges. */
    const reach = (pull: number): number => {
      let sum = 0;
      for (const { hub, nodes } of allSections(hubSpringGroups(graph, { pull, spacing: 0 }))) {
        if (!hub) continue;
        const inside = new Set(nodes.map((i) => graph.nodes[i]!.id));
        const box = new Map(graph.nodes.map((n) => [n.id, center(n.box)]));
        for (const e of graph.edges) if (inside.has(e.source.node) !== inside.has(e.target.node)) sum += dist(hub, box.get(inside.has(e.source.node) ? e.target.node : e.source.node)!);
      }
      return sum;
    };
    expect(reach(1)).toBeLessThan(reach(0.25));
    expect(reach(0.25)).toBeLessThan(reach(0));
  });

  it("does no step of the repulsion when the work limit is 0", () => {
    expect(hubSpringGroups(graph, { moves: 0 })).toEqual(hubSpringGroups(graph, { rounds: 0 }));
    expect(hubSpringGroups(graph, { moves: 0 })).not.toEqual(hubSpringGroups(graph));
  });

  it("is an operator of the catalog, and declares each option in its schema", () => {
    expect(catalogOperators.hubSprings.run(graph)).toEqual(hubSpringGroups(graph));
    expect(checkOptions(catalogOperators.hubSprings, HUB_SPRING_DEFAULTS)).toEqual([]);
    expect(Object.keys(HUB_SPRING_SCHEMA).sort()).toEqual(Object.keys(HUB_SPRING_DEFAULTS).sort());
  });
});
