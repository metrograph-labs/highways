import { createHash } from "node:crypto";
import { checkProperties, cornersRouter, laneRoutes, runKey, sectionsRouter, segmentsOf } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { BOARD_TEXTS } from "./board-texts.ts";
import { BOARDS, EXAMPLE_BOARDS, GAP, ordersBoard, type Board } from "./boards.ts";
import { sectionOf } from "./content.ts";
import { MORE_BOARDS, networkBoard, pipelineBoard, teamsBoard, timelineBoard } from "./more-boards.ts";

/**
 * The digests of the routes of the example boards with version 0.1.2 of the core. A host app pins `^0.1.2`.
 * A change that only makes the router faster keeps each digest. A digest covers the routes, the shared runs, the levels, the run keys and the lane routes.
 * ER3b changed the routes of the three boards, because their edges took the hubs out and back.
 * ER3c changed only the points of the level links of the board `courses`. Those links go through the groups now, not around the outer edge.
 * LANE-ROOM added the field `room` to each way. The digest leaves that field out, because a faster read moved its last bits. A room that moves a lane shows in `lanes`.
 * ROUTE-TIE changed the routes of the board `delivery`. Two paths of equal cost go by a fixed order, not by the order of the search.
 */
const DIGESTS: Readonly<Record<string, string>> = {
  delivery: "9df98b4ccf05f4662ad5e23b30a09cc811df810b554849347fd5bf803484e9ad",
  services: "db7dfedbdf302d726add19839ebf0bfebd83414ec4c0e3a101e7a2f7062884dd",
  courses: "e497e24c5f35ba4beee8547c4427e4a3f27632696cd49516026442c93761c3de",
};

/** The router of the examples page. */
const router = sectionsRouter({ name: "sections", margin: 20, stretch: 3, cap: 6 });

describe("the routes of the example boards", () => {
  for (const make of BOARDS) {
    const board = make();
    it(`stay the same on the board ${board.id}`, () => {
      const result = router.route(board.graph);
      const segments = segmentsOf(result);
      const keys = segments.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges));
      const lanes = laneRoutes(segments, new Set(keys), 2.4, 16);
      expect(createHash("sha256").update(JSON.stringify({ result, keys, lanes }, (key, value) => (key === "room" ? undefined : value))).digest("hex")).toBe(DIGESTS[board.id]);
    });
  }
});

/** This function gives the cards that a walk over the edges finds from the first card, without the edge `cut`. */
function reached(board: Board, cut?: string): Set<string> {
  const next = new Map<string, string[]>();
  for (const e of board.graph.edges)
    if (e.id !== cut)
      for (const [a, b] of [[e.source.node, e.target.node], [e.target.node, e.source.node]] as const) next.set(a, [...(next.get(a) ?? []), b]);
  const seen = new Set([board.graph.nodes[0]!.id]);
  for (const id of seen) for (const n of next.get(id) ?? []) seen.add(n);
  return seen;
}

describe("the pages of the example boards", () => {
  it("has an address, a name and a text for each board", () => {
    const boards = EXAMPLE_BOARDS.map((make) => make());
    expect(new Set(boards.map((b) => b.id)).size).toBe(boards.length);
    expect(new Set(boards.map((b) => b.name)).size).toBe(boards.length);
    expect(Object.keys(BOARD_TEXTS).sort()).toEqual(boards.map((b) => b.id).sort());
    for (const b of boards) {
      expect(sectionOf(BOARD_TEXTS[b.id]!, "Try this"), b.id).toMatch(/^- /m);
      expect(b.graph.nodes.some((n) => n.id === b.focus), b.id).toBe(true);
    }
  });

  it("names only cards and buttons that the page has", () => {
    for (const make of MORE_BOARDS) {
      const b = make();
      const known = new Set([...[...b.cards.values()].map((c) => c.title), "Open every run", "Close every run"]);
      for (const m of BOARD_TEXTS[b.id]!.matchAll(/\*\*(.+?)\*\*/g)) expect(known.has(m[1]!), `${b.id}: ${m[1]}`).toBe(true);
    }
  });
});

describe("the boards of made-up data for each kind of drawing", () => {
  it("has a team chart, a pipeline, a network map, a timeline and a dense grid, with the counts of their texts", () => {
    expect(MORE_BOARDS.map((make) => make()).map((b) => [b.id, b.graph.nodes.length])).toEqual([
      ["teams", 66],
      ["pipeline", 38],
      ["network", 60],
      ["timeline", 37],
      ["grid", 120],
    ]);
  });

  for (const make of MORE_BOARDS) {
    const board = make();
    const { nodes, edges } = board.graph;

    it(`keeps a street between each two cards of the board ${board.id}`, () => {
      for (const [i, a] of nodes.entries())
        for (const b of nodes.slice(i + 1)) {
          const dx = Math.max(a.box.x - b.box.x - b.box.w, b.box.x - a.box.x - a.box.w);
          const dy = Math.max(a.box.y - b.box.y - b.box.h, b.box.y - a.box.y - a.box.h);
          expect(Math.max(dx, dy), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(GAP - 1e-9);
        }
    });

    it(`joins each card of the board ${board.id}, and each edge has two cards`, () => {
      const ids = new Set(nodes.map((n) => n.id));
      expect(ids.size).toBe(nodes.length);
      for (const e of edges) expect(ids.has(e.source.node) && ids.has(e.target.node), e.id).toBe(true);
      expect([...ids].filter((id) => !reached(board).has(id))).toEqual([]);
    });

    it(`gives the same board ${board.id} each time, and routes it with no broken rule`, () => {
      expect(make().graph).toEqual(board.graph);
      const result = router.route(board.graph);
      expect(checkProperties(board.graph, result, 1000)).toEqual([]);
      // The page has something to open: shared runs, and groups for the far view.
      expect(segmentsOf(result).segments.some((s) => s.count > 1)).toBe(true);
      expect(result.levels?.length ?? 0).toBeGreaterThan(0);
    });
  }

  it("has each report of the team chart under its card", () => {
    const { graph } = teamsBoard();
    const y = new Map(graph.nodes.map((n) => [n.id, n.box.y]));
    const reports = graph.edges.filter((e) => !(e.source.node.startsWith("person") && e.target.node.startsWith("person")));
    expect(reports).toHaveLength(65);
    for (const e of reports) expect(y.get(e.target.node)!, e.id).toBeGreaterThan(y.get(e.source.node)!);
  });

  it("goes from left to right in the pipeline and in the timeline", () => {
    for (const { graph } of [pipelineBoard(), timelineBoard()]) {
      const box = new Map(graph.nodes.map((n) => [n.id, n.box]));
      for (const e of graph.edges) expect(box.get(e.target.node)!.x, e.id).toBeGreaterThan(box.get(e.source.node)!.x + box.get(e.source.node)!.w);
    }
  });

  it("cuts no switch and no access point of the network when one cable breaks", () => {
    const board = networkBoard();
    for (const e of board.graph.edges) {
      const lost = board.graph.nodes.filter((n) => !reached(board, e.id).has(n.id)).map((n) => n.id);
      expect(lost.every((id) => id.startsWith("device") && lost.length === 1), `${e.id}: ${lost.join(", ")}`).toBe(true);
    }
  });
});

describe("the board orders: a table card with rows and wall plugs (INTERIOR-ROUTE)", () => {
  const board = ordersBoard();
  const card = board.graph.nodes.find((n) => n.id === "orders")!.box;

  it("is the last board of the examples page, and the compare page does not show it", () => {
    expect(EXAMPLE_BOARDS.at(-1)).toBe(ordersBoard);
    expect(BOARDS).not.toContain(ordersBoard);
  });

  it("gets an inner route in the card for each edge from a row, and sections routes the outer edges", () => {
    const inner = cornersRouter({ name: "corners", margin: 6 }).route(board.graph).routes.filter((r) => r.frame === "orders");
    expect(inner.map((r) => r.edge).sort()).toEqual(["e4", "e5", "e6", "e7"]);
    for (const r of inner) for (const p of r.points) expect(p.x >= card.x && p.x <= card.x + card.w && p.y >= card.y && p.y <= card.y + card.h, r.edge).toBe(true);
    expect(router.route(board.graph).routes.map((r) => r.edge).sort()).toEqual(["e0", "e1", "e2", "e3"]);
  });
});
