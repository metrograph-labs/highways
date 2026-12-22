import { describe, expect, it } from "vitest";
import { balance, farLevel } from "../../bench/measures/index.ts";
import { FIXTURES, makeFixture } from "../../fixtures.ts";
import type { Graph, Node } from "../../model.ts";
import { sectionsRouter } from "../../routers/sections.ts";
import { allSections, checkSections, treeDepth } from "../../sections.ts";
import { groupStrategies } from "../../strategies/builtins.ts";
import { PACK_DEFAULTS, packGroups } from "./index.ts";

const fixture = (name: string): Graph => makeFixture(FIXTURES.find((f) => f.name === name)!);

/** A made-up board of `cols × rows` boxes on a grid. */
function grid(cols: number, rows: number): Graph {
  const nodes: Node[] = Array.from({ length: cols * rows }, (_, i) => ({ id: `g${i}`, box: { x: (i % cols) * 20, y: Math.floor(i / cols) * 20, w: 10, h: 10 } }));
  return { nodes, edges: [] };
}

/** The leaves of the tree of a graph. */
const leaves = (graph: Graph, options: Parameters<typeof packGroups>[1] = {}) => allSections(packGroups(graph, options)).filter((s) => s.children.length === 0);

describe("the grouping rule pack", () => {
  it("fills each leaf but the last one, and puts each leaf at one depth", () => {
    const graph = fixture("small-clustered");
    for (const order of ["str", "hilbert"] as const)
      for (const leaf of [4, 8, 30]) {
        const list = leaves(graph, { order, leaf });
        expect(list).toHaveLength(Math.ceil(100 / leaf));
        expect(list.filter((s) => s.nodes.length !== leaf).length, `${order} ${leaf}`).toBeLessThanOrEqual(1);
        expect(new Set(list.map((s) => s.depth)).size).toBe(1);
      }
  });

  it("gives each section above the leaves `fanout` children or fewer", () => {
    const graph = fixture("small-clustered");
    for (const fanout of [2, 4, 16]) for (const s of allSections(packGroups(graph, { fanout }))) expect(s.children.length).toBeLessThanOrEqual(fanout);
    expect(treeDepth(packGroups(graph, { fanout: 16 }))).toBe(1);
    expect(treeDepth(packGroups(graph, { fanout: 2 }))).toBe(4);
  });

  it("holds the share `fill` of a leaf", () => {
    expect(leaves(fixture("small-clustered"), { fill: 0.5 })).toHaveLength(25);
  });

  it("gives the square blocks of a grid with both orders", () => {
    for (const order of ["str", "hilbert"] as const)
      for (const s of leaves(grid(16, 16), { order, leaf: 16 })) expect([s.cell.w, s.cell.h], `${order} ${s.id}`).toEqual([70, 70]);
  });

  it("gives a balance near 1 at the far view of the router sections", () => {
    const graph = fixture("small-clustered");
    const far = farLevel(sectionsRouter({ name: "pack", group: groupStrategies.pack, groupOptions: { leaf: 4 } }).route(graph).levels ?? [])!;
    expect(far.items).toHaveLength(2);
    expect(balance(sectionsRouter({ name: "pack", group: groupStrategies.pack }).route(graph).levels!.at(-2)!)).toBeGreaterThan(0.98);
  });

  it("packs 100 000 nodes", () => {
    const graph = grid(400, 250);
    for (const order of ["str", "hilbert"] as const) {
      const tree = packGroups(graph, { order });
      expect(() => checkSections(tree, 100_000)).not.toThrow();
      expect(treeDepth(tree)).toBe(7);
    }
  });

  it("is the strategy pack of the step group, with the declared defaults", () => {
    const graph = fixture("small-clustered");
    expect(groupStrategies.pack.defaults).toEqual(PACK_DEFAULTS);
    expect(groupStrategies.pack.run(graph)).toEqual(packGroups(graph));
    expect(groupStrategies.pack.run(graph, { order: "hilbert", leaf: 16 })).toEqual(packGroups(graph, { order: "hilbert", leaf: 16 }));
  });
});
