import { describe, expect, it } from "vitest";
import { rowFit } from "../bench/measures/rows.ts";
import type { Graph } from "../model.ts";
import type { PlugPair } from "../strategies/model.ts";
import { ASSIGN_SCHEMA, SPREAD_SCHEMA } from "../strategies/schemas.ts";
import { assignEnds } from "./assign/index.ts";
import { rangeInterval } from "./range.ts";
import { tallCardsBoard } from "./row-cards.ts";
import { spreadEnds } from "./spread/index.ts";
import { rowedWall } from "./walls.ts";

/** This function gives the board with the height `row` on each port. */
const withRows = (graph: Graph, row: number): Graph => ({ ...graph, nodes: graph.nodes.map((n) => ({ ...n, ports: (n.ports ?? []).map((p) => ({ ...p, rowHeight: row })) })) });

/** This function gives the share of the rows with room on their wall, and the number of ends with their plug in the range of their port. */
function read(rows: Graph, pairs: readonly PlugPair[]): { fit: number; anchored: number } {
  const nodes = new Map(rows.nodes.map((n) => [n.id, n]));
  const edges = new Map(rows.edges.map((e) => [e.id, e]));
  let anchored = 0;
  for (const p of pairs)
    for (const k of ["source", "target"] as const) {
      const end = edges.get(p.edge)![k];
      const node = nodes.get(end.node)!;
      const port = node.ports!.find((x) => x.id === end.port)!;
      const r = rangeInterval(node.box, port.side!, port);
      if (r && p[k].point.y >= r[0] - 1e-6 && p[k].point.y <= r[1] + 1e-6) anchored++;
    }
  return { fit: rowFit(rows, pairs.map((p) => ({ edge: p.edge, points: [p.source.point, p.target.point] })))!.fit, anchored };
}

describe("a row height does the work of a plug gap above the limit of the schema", () => {
  for (const [name, plugs] of [["spread", spreadEnds], ["assign", assignEnds]] as const)
    for (const rows of [2, 3, 4, 5, 8, 20])
      for (const ranges of [true, false])
        it(`${name}: ${rows} rows of 55${ranges ? " with ranges" : ""}`, () => {
          const graph = tallCardsBoard({ rows, ranges });
          const tall = withRows(graph, 55);
          const limit = read(tall, plugs({ graph }, { plugGap: 24 }));
          const above = read(tall, plugs({ graph }, { plugGap: 56 }));
          const row = read(tall, plugs({ graph: tall }));
          expect(row.fit).toBeGreaterThanOrEqual(above.fit);
          expect(row.anchored).toBeGreaterThanOrEqual(above.anchored);
          // The walls with room for all their rows show the gain over the limit of the schema.
          if (rows <= 4) expect(row.fit).toBeGreaterThan(limit.fit);
          if (rows <= 3) expect(row.fit).toBe(1);
        });

  it("keeps the limit of `plugGap`, so the size of the route space stays", () => {
    expect(SPREAD_SCHEMA.plugGap).toMatchObject({ min: 0, max: 24 });
    expect(ASSIGN_SCHEMA.plugGap).toMatchObject({ min: 0, max: 24 });
  });

  it("gives the plugs of `assign` without a change for a row height of 0", () => {
    const graph = tallCardsBoard();
    expect(assignEnds({ graph: withRows(graph, 0) })).toEqual(assignEnds({ graph }));
  });

  it("reads the row of a fixed port in `assign`", () => {
    const board = (rowHeight: number): Graph => ({
      nodes: [
        { id: "card", box: { x: 0, y: 0, w: 160, h: 240 }, ports: [{ id: "row", side: "east", along: 0.5, rowHeight }, { id: "free", side: "east" }] },
        { id: "far", box: { x: 790, y: 115, w: 20, h: 20 } },
      ],
      edges: [{ id: "e", source: { node: "card", port: "free" }, target: { node: "far" } }],
    });
    const gap = (h: number): number => Math.abs(assignEnds({ graph: board(h) })[0]!.source.point.y - 120);
    expect(gap(0)).toBeCloseTo(8, 6);
    expect(gap(60)).toBeCloseTo(60, 6);
  });
});

describe("rowedWall", () => {
  const box = { x: 0, y: 0, w: 100, h: 200 };

  it("keeps the room and the gap of a wall without rows", () => {
    expect(rowedWall(box, "east", 6, 8, 0, 3, [])).toEqual({ room: [6, 194], gap: 8 });
  });

  it("keeps half a row free at each corner, and takes the greater gap", () => {
    expect(rowedWall(box, "east", 6, 8, 50, 3, [])).toEqual({ room: [25, 175], gap: 50 });
    expect(rowedWall(box, "east", 6, 8, 4, 3, [])).toEqual({ room: [6, 194], gap: 8 });
  });

  it("keeps only the inset for a wall with too many plugs, and for a range near a corner", () => {
    expect(rowedWall(box, "east", 6, 8, 50, 5, [])).toEqual({ room: [6, 194], gap: 50 });
    expect(rowedWall(box, "east", 6, 8, 50, 2, [[6, 20]])).toEqual({ room: [6, 194], gap: 50 });
  });
});
