import { describe, expect, it } from "vitest";
import type { Edge, Graph, Node } from "../../model.ts";
import { testGroupRule } from "../catalog.test-util.ts";
import { corridorGroups, touchedCells } from "./index.ts";

testGroupRule("corridors");

describe("the grouping rule corridors (WILD-007)", () => {
  it("gives the cells of a polyline", () => {
    expect([...touchedCells([{ x: 5, y: 5 }, { x: 35, y: 5 }, { x: 35, y: 15 }], 10)].sort()).toEqual(["0,0", "1,0", "2,0", "3,0", "3,1"]);
    expect(touchedCells([], 10).size).toBe(0);
  });

  it("joins the nodes whose edges travel together, and the positions alone do not", () => {
    // A column of 8 boxes at even steps. The boxes with an even place go to a far box in the west, and the others to a far box in the east.
    const nodes: Node[] = Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, box: { x: (i % 2) * 60, y: (i >> 1) * 60, w: 20, h: 20 } }));
    nodes.push({ id: "west", box: { x: -800, y: 90, w: 20, h: 20 } }, { id: "east", box: { x: 900, y: 90, w: 20, h: 20 } });
    const edges: Edge[] = Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, source: { node: `n${i}` }, target: { node: i % 2 ? "east" : "west" } }));
    const graph: Graph = { nodes, edges };
    const groupOf = (place: number): string[] => corridorGroups(graph, { place, ratio: 5, cell: 4 }).children.map((s) => s.nodes.filter((i) => i < 8).join());
    expect(groupOf(0).sort()).toEqual(["0,2,4,6", "1,3,5,7"]);
    expect(groupOf(1).sort()).not.toEqual(["0,2,4,6", "1,3,5,7"]);
  });
});
