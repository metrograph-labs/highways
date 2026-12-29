import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { BOARD_GRID, boardOnGrid, withBoardGrid } from "./board-grid.ts";
import { census } from "./census.test-util.ts";
import { highwaysRegistry } from "./families/index.ts";
import type { Graph, Result, Router } from "./model.ts";
import { ROUTERS } from "./routers/index.ts";
import { seamsRouter } from "./routers/seams/index.ts";
import { plainSession, routerSession } from "./session.ts";

/** This function gives the exact text of a result: each number has its shortest exact form. */
const bytes = (result: Result): string => JSON.stringify(result);
const corners = ROUTERS.find((r) => r.name === "corners")!;
const reg = highwaysRegistry();
const SHIFTS = [[1e-12, 0], [0, 1e-12], [-1e-12, 3e-13]] as const;
const shifted = (g: Graph, [dx, dy]: readonly [number, number]): Graph => ({ ...g, nodes: g.nodes.map((n) => ({ ...n, box: { ...n.box, x: n.box.x + dx, y: n.box.y + dy } })) });
/** This function makes a board smaller by 3 and moves it, so that few of its places are on the grid. */
const offGrid = (g: Graph): Graph => ({ ...g, nodes: g.nodes.map((n) => ({ ...n, box: { x: n.box.x / 3 + 0.1, y: n.box.y / 3 + 0.7, w: n.box.w / 3, h: n.box.h / 3 } })) });

/** The routers that make ways around the boxes, and the boards where a tiny shift moves a route of most of them. */
const NAMES = ["corners", "trunks", "shared", "shared-all", "sections", "sections-tree"];
const routers: readonly Router[] = [...ROUTERS.filter((r) => NAMES.includes(r.name)), seamsRouter({ name: "seams" })];
const boards: readonly Graph[] = (["escape", "lattice-x", "pipeline"] as const).flatMap((f) => [0, 1].map((seed) => reg.generate(f, seed).graph));

/** This function counts the shifts of the boards that change the bytes of the routes past 1e-5. */
const moves = (router: Router, all: readonly Graph[]): number => {
  const text = (g: Graph): string => JSON.stringify(router.route(g).routes.map((r) => [r.edge, r.points.map((p) => [Math.round(p.x * 1e5), Math.round(p.y * 1e5)])]));
  return all.reduce((n, g) => n + SHIFTS.filter((v) => text(shifted(g, v)) !== text(g)).length, 0);
};

describe("a router on the grid of the board", () => {
  it.each(routers)("moves no route of $name when the whole board moves by 1e-12", (router) => {
    // The main check reads the first seed of each family.
    const some = boards.filter((_, i) => i % 2 === 0 || census(true, false));
    expect(moves(router, some), "The boards have no tie, so the test tells nothing.").toBeGreaterThan(0);
    const steady = withBoardGrid(router);
    for (const g of [...some, ...some.map(offGrid)]) {
      const hash = bytes(steady.route(g));
      for (const v of SHIFTS) expect(bytes(steady.route(shifted(g, v)))).toBe(hash);
    }
  });

  it("keeps the bytes of a board with whole numbers", () => {
    for (const router of routers) for (const g of boards) expect(bytes(withBoardGrid(router).route(g)), router.name).toBe(bytes(router.route(g)));
  });

  it("gives the same result with a session, also after new nodes", () => {
    const steady = withBoardGrid(corners);
    const [a, b] = [offGrid(boards[0]!), offGrid(boards[1]!)];
    const session = routerSession(steady, a);
    expect(bytes(session.route(a.edges))).toBe(bytes(steady.route(a)));
    session.update(b.nodes);
    expect(bytes(session.route(b.edges))).toBe(bytes(steady.route(b)));
    session.dispose();
    expect(() => session.route(b.edges)).toThrow("disposed");
  });

  it("gives a copy with a different route a session of its own route", () => {
    const steady = withBoardGrid(corners);
    const copy: Router = { ...steady, route: () => ({ routes: [] }) };
    expect(copy.session!(boards[0]!).route(boards[0]!.edges)).toEqual({ routes: [] });
    expect(withBoardGrid({ name: "own", route: () => ({ routes: [] }) }).session).toBeUndefined();
    expect(plainSession(copy, boards[0]!).route([]).routes).toEqual([]);
  });
});

describe("the grid of a board", () => {
  const node = (box: { x: number; y: number; w: number; h: number }) => ({ nodes: [{ id: "a", box }], edges: [] });

  it("moves each side by half a step at most, and a second use changes nothing", () => {
    const next = mulberry32(1224);
    for (let i = 0; i < 300; i++) {
      const [x, y, w, h] = [(next() - 0.5) * 2e5, (next() - 0.5) * 2e5, 1 + next() * 1e4, 1 + next() * 1e4] as const;
      const g = boardOnGrid(node({ x, y, w, h }));
      const b = g.nodes[0]!.box;
      // The two sums have their own rounding, near 1e-11 at these places.
      const near = BOARD_GRID / 2 + 1e-10;
      for (const [was, is] of [[x, b.x], [y, b.y], [x + w, b.x + b.w], [y + h, b.y + b.h]] as const) expect(Math.abs(was - is)).toBeLessThanOrEqual(near);
      expect(boardOnGrid(g)).toBe(g);
    }
  });

  it("keeps two boxes that touch in contact", () => {
    const g = boardOnGrid({ nodes: [{ id: "a", box: { x: 0.1, y: 0, w: 0.2, h: 1 } }, { id: "b", box: { x: 0.1 + 0.2, y: 0, w: 1 / 3, h: 1 } }], edges: [] });
    const [a, b] = [g.nodes[0]!.box, g.nodes[1]!.box];
    expect(a.x + a.w).toBe(b.x);
  });

  it("keeps the size of the box of a node with a true shape", () => {
    const shape = { kind: "circle", center: [50 / 3, 50 / 3], radius: 50 / 3 } as unknown as NonNullable<Graph["nodes"][number]["shape"]>;
    const g = boardOnGrid({ nodes: [{ id: "a", box: { x: 0.1, y: 7, w: 100 / 3, h: 100 / 3 }, shape }], edges: [] });
    expect(g.nodes[0]!.box).toMatchObject({ y: 7, w: 100 / 3, h: 100 / 3 });
    expect(g.nodes[0]!.box.x).not.toBe(0.1);
  });

  it("refuses a step that is not a positive power of 2", () => {
    for (const step of [0, -1, 0.1, 3, Number.NaN, Infinity]) expect(() => boardOnGrid(boards[0]!, step)).toThrow(RangeError);
    expect(() => withBoardGrid(ROUTERS[0]!, 0.3)).toThrow(RangeError);
    expect(boardOnGrid(node({ x: 0.3, y: 0, w: 1, h: 1 }), 1).nodes[0]!.box.x).toBe(0);
  });
});
