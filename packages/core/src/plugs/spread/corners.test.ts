import { randomInt } from "@mark1russell7/layout-contract";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { rowFit, type RowFit } from "../../bench/measures/rows.ts";
import type { Edge, Graph, Node, Port, Route, Side } from "../../model.ts";
import type { PlugPair } from "../../strategies/model.ts";
import { cornerClashes, rowClash } from "./corners.ts";
import { spreadWith } from "./index.ts";

const SIDES: readonly Side[] = ["north", "east", "south", "west"];

/** This function gives one straight route from the two plugs of each pair. */
const routesOf = (pairs: readonly PlugPair[]): Route[] => pairs.map((p) => ({ edge: p.edge, points: [p.source.point, p.target.point] }));

/** This function gives R18 of a board with the plugs of `spread`, with the rule of the corners or without it. */
const read = (graph: Graph, clear: boolean): RowFit => rowFit(graph, routesOf(spreadWith({ graph }, {}, undefined, clear)))!;

/** A made-up card with 2 to 6 rows on its four walls. Each row has a height of 20 to 60, and links to a box out of the card. Each tenth row is fixed. */
function card(seed: number): Graph {
  const random = mulberry32(seed);
  const box = { x: 0, y: 0, w: randomInt(random, 120, 360), h: randomInt(random, 120, 360) };
  const ports: Port[] = [];
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const count = randomInt(random, 2, 6);
  for (let i = 0; i < count; i++) {
    const side = SIDES[randomInt(random, 0, 3)]!;
    ports.push({ id: `p${i}`, side, rowHeight: randomInt(random, 20, 60), ...(randomInt(random, 0, 9) === 0 ? { along: 0.2 + 0.6 * random() } : {}) });
    const a = random() * 2 - 1;
    const far = 700;
    const at = { north: [a * far, -far], east: [far, a * far], south: [a * far, far], west: [-far, a * far] }[side] as [number, number];
    nodes.push({ id: `f${i}`, box: { x: box.w / 2 + at[0] - 10, y: box.h / 2 + at[1] - 10, w: 20, h: 20 } });
    edges.push({ id: `e${i}`, source: { node: "card", port: `p${i}` }, target: { node: `f${i}` } });
  }
  return { nodes: [{ id: "card", box, ports }, ...nodes], edges };
}

/** A card of 200 by 200 with one row of 60 on its east wall and one on its south wall. Both far boxes are near the direction of the south-east corner. */
const corner = (south: Partial<Port> = {}, h = 200): Graph => ({
  nodes: [
    { id: "card", box: { x: 0, y: 0, w: 200, h }, ports: [{ id: "e", side: "east", rowHeight: 60 }, { id: "s", side: "south", rowHeight: 60, ...south }] },
    { id: "fe", box: { x: 790, y: h / 2 + 690, w: 20, h: 20 } },
    { id: "fs", box: { x: 790, y: h / 2 + 690, w: 20, h: 20 } },
  ],
  edges: [
    { id: "a", source: { node: "card", port: "e" }, target: { node: "fe" } },
    { id: "b", source: { node: "card", port: "s" }, target: { node: "fs" } },
  ],
});

describe("the rows near a corner of a box", () => {
  it("reads the row of a plug as a square", () => {
    const at = (x: number, y: number, row: number) => ({ point: { x, y }, row });
    expect(rowClash(at(200, 180, 40), at(170, 200, 40))).toBe(40);
    expect(rowClash(at(200, 160, 40), at(170, 200, 40))).toBe(0);
    expect(rowClash(at(200, 180, 40), at(185, 200, 0))).toBe(0);
    expect(rowClash(at(200, 185, 40), at(185, 200, 0))).toBe(20);
    expect(rowClash(at(0, 0, 0), at(0, 0, 0))).toBe(0);
  });

  it("counts a pair of two walls of one corner, and no pair of one wall or of two opposite walls", () => {
    const walls: Record<Side, { point: { x: number; y: number }; row: number }[]> = {
      north: [],
      east: [{ point: { x: 40, y: 90 }, row: 50 }],
      south: [{ point: { x: 20, y: 100 }, row: 50 }],
      west: [{ point: { x: 0, y: 20 }, row: 50 }, { point: { x: 0, y: 25 }, row: 50 }],
    };
    expect(cornerClashes((s) => walls[s])).toBe(1);
  });

  it("moves one plug away from the corner, so the two rows do not overlap", () => {
    const before = read(corner(), false);
    expect(before).toMatchObject({ fit: 1, corner: 1 });
    expect(read(corner(), true)).toMatchObject({ fit: 1, corner: 0 });
    // One of the two plugs keeps its place.
    const [a, b] = [false, true].map((clear) => spreadWith({ graph: corner() }, {}, undefined, clear).map((p) => p.source.point));
    expect(a!.filter((p, i) => p.x === b![i]!.x && p.y === b![i]!.y)).toHaveLength(1);
  });

  it("moves the free plug away from a fixed row of the next wall", () => {
    const graph = corner({ along: 0.8 });
    expect(read(graph, false).corner).toBe(1);
    expect(read(graph, true)).toMatchObject({ fit: 1, corner: 0 });
  });

  it("keeps the plugs of a wall with no room", () => {
    // The east wall has 70, so its plug cannot be 60 from the corner. The south plug has a range near the corner.
    const graph = corner({ range: [0.8, 0.8] }, 70);
    expect(spreadWith({ graph }, {}, undefined, true)).toEqual(spreadWith({ graph }, {}, undefined, false));
  });

  it("clears most corners of 1000 made-up cards, and makes no card worse", () => {
    let before = 0;
    let after = 0;
    let cards = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const graph = card(seed);
      const a = read(graph, false);
      const b = read(graph, true);
      before += a.corner;
      after += b.corner;
      if (a.corner > 0) cards++;
      expect(b.corner, `seed ${seed}`).toBeLessThanOrEqual(a.corner);
      expect(b.fit, `seed ${seed}`).toBeGreaterThanOrEqual(a.fit - 1e-9);
      // A card without an overlap keeps each plug.
      if (a.corner === 0) expect(spreadWith({ graph }), `seed ${seed}`).toEqual(spreadWith({ graph }, {}, undefined, false));
    }
    expect({ cards, before, after }).toEqual({ cards: 53, before: 56, after: 1 });
  });
});
