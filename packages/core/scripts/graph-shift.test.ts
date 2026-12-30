import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOARD_GRID } from "../src/board-grid.ts";
import { census } from "../src/census.test-util.ts";
import { GRID_ROUTERS, REGENERATE, shiftBoard, shiftMoves, shiftRecord, SLICE, snapRead, VECTORS } from "./graph-shift-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/graph-shift/record.json", import.meta.url), "utf8")) as ReturnType<typeof shiftRecord>;
const STALE = `The record graph-shift/2 is stale. Write it again with: ${REGENERATE}`;

describe("the record graph-shift/2", () => {
  it("equals fresh rows on a part of the families", () => {
    const families: readonly string[] = SLICE.families;
    const fresh = shiftMoves(families, SLICE.seeds).moves;
    expect(fresh.length).toBeGreaterThan(10);
    // The gaps are rounding, so the test compares the moves and their causes, in one order.
    const keys = (moves: typeof fresh): string[] => moves.map((m) => [m.family, m.seed, m.vector, m.edge, m.cause].join(" ")).sort();
    expect(keys(fresh), STALE).toEqual(keys(record.moves.filter((m) => families.includes(m.family) && m.seed < SLICE.seeds)));
  }, 60_000);

  it("holds the counts of its own rows", () => {
    expect(shiftRecord({ boards: record.boards, routes: record.routes, moves: record.moves }, record.snapped)).toEqual(record);
    expect(record.byVector).toHaveLength(VECTORS.length);
    expect(record.byVector.reduce((a, b) => a + b, 0)).toBe(record.moves.length);
  });

  it("finds a tie at each move: the two sides of the comparison differ by less than 1e-12", () => {
    for (const m of record.moves) expect(m.gap, `${m.family} ${m.seed} ${m.edge}`).toBeLessThan(1e-12);
  });

  it("finds no move from a sight test, and no move without a cause", () => {
    expect(record.moves.filter((m) => m.cause === "sight" || m.cause === "after" || m.cause === "join")).toEqual([]);
  });

  it("moves no route of a router that reads the board on the grid", () => {
    expect(record.snapped.map((s) => s.on.router)).toEqual(GRID_ROUTERS.map((r) => r.name));
    for (const { on, off } of record.snapped) {
      // A family board has whole numbers, so the grid changes no route of it.
      expect(on, on.router).toMatchObject({ step: BOARD_GRID, moves: 0, changed: 0 });
      expect(off, off.router).toMatchObject({ router: on.router, step: BOARD_GRID, moves: 0 });
      expect(Math.min(on.usual, off.usual), on.router).toBeGreaterThan(0);
    }
    expect(record.snapped[0]!.on.usual).toBe(record.moves.length);
  });

  it.each(GRID_ROUTERS)("reads the grid again on one board of each family of the slice, for $name", (by) => {
    // The main check reads the first two families of the slice, and the census job reads the slice.
    for (const off of [false, true]) {
      const fresh = snapRead(by, off, census(SLICE.families, SLICE.families.slice(0, 2)), 1);
      expect(fresh.usual).toBeGreaterThan(0);
      expect(fresh.moves).toBe(0);
    }
  }, 60_000);

  it("moves each box of a board by the vector, and nothing else", () => {
    const board = { nodes: [{ id: "a", box: { x: 1, y: 2, w: 3, h: 4 } }], edges: [] };
    expect(shiftBoard(board, [10, 20])).toEqual({ nodes: [{ id: "a", box: { x: 11, y: 22, w: 3, h: 4 } }], edges: [] });
  });
});
