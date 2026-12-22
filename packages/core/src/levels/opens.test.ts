import { describe, expect, it } from "vitest";
import type { Graph } from "../model.ts";
import { allSections, buildSections, levelCut, openCut } from "../sections.ts";
import { boards, fixture } from "./catalog.test-util.ts";
import { openGain } from "./frontier/index.ts";
import { openOrder } from "./opens.ts";

/** This function counts the links of a cut: the pairs of items with an edge from the first to the second. */
function linksOf(graph: Graph, owner: readonly number[]): number {
  const index = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const pairs = new Set<string>();
  for (const e of graph.edges) {
    const a = index.get(e.source.node);
    const b = index.get(e.target.node);
    if (a !== undefined && b !== undefined && owner[a] !== owner[b]) pairs.add(`${owner[a]} ${owner[b]}`);
  }
  return pairs.size;
}

describe("openOrder", () => {
  it("opens each section after its parent, and counts the items and the links of each level", () => {
    for (const [name, graph] of boards) {
      const root = buildSections(graph.nodes);
      const order = openOrder(graph, root, (f) => openGain(f, 0.5));
      expect(order.length, name).toBe(allSections(root).filter((s) => s.nodes.length > 1).length);
      const open = new Set<unknown>();
      const parent = new Map(allSections(root).flatMap((s) => s.children.map((c) => [c, s] as const)));
      order.forEach((step, k) => {
        const above = parent.get(step.section);
        expect(above === undefined || open.has(above), name).toBe(true);
        open.add(step.section);
        // Each cut costs a walk of the board, so the large boards check some of the steps.
        if (order.length > 40 && k % 11 !== 0 && k !== order.length - 1) return;
        const cut = openCut(graph.nodes, root, (s) => open.has(s) || s.nodes.length < 2);
        expect(step.items, name).toBe(cut.items.length);
        expect(step.links, name).toBe(linksOf(graph, cut.owner));
      });
    }
  });

  it("leaves `levelCut` as the cut that opens the sections above a depth", () => {
    const graph = fixture("small-clustered");
    const root = buildSections(graph.nodes);
    expect(openCut(graph.nodes, root, (s) => s.depth < 1)).toEqual(levelCut(graph.nodes, root, 1));
    expect(levelCut(graph.nodes, root, 99).items.map((i) => i.nodes.length)).toEqual(graph.nodes.map(() => 1));
  });
});
