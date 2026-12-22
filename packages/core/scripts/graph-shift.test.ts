import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REGENERATE, shiftBoard, shiftMoves, shiftRecord, SLICE, SNAP, snapBoard, snapRead, VECTORS } from "./graph-shift-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/graph-shift/record.json", import.meta.url), "utf8")) as ReturnType<typeof shiftRecord>;
const STALE = `The record graph-shift/1 is stale. Write it again with: ${REGENERATE}`;

describe("the record graph-shift/1", () => {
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

  it("moves no route when the board goes on a grid before the router reads it", () => {
    expect(record.snapped.on).toEqual({ step: SNAP, usual: record.moves.length, moves: 0, changed: 0 });
    expect(record.snapped.off.moves).toBe(0);
    expect(record.snapped.off.usual).toBeGreaterThan(0);
    for (const off of [false, true]) {
      const fresh = snapRead(off, SLICE.families, SLICE.seeds);
      expect(fresh.usual).toBeGreaterThan(0);
      expect(fresh.moves).toBe(0);
    }
    const box = { x: 0.1, y: 7, w: 3.25, h: 4 };
    const snapped = snapBoard({ nodes: [{ id: "a", box }], edges: [] }).nodes[0]!.box;
    expect(Math.abs(snapped.x - box.x)).toBeLessThanOrEqual(SNAP / 2);
    expect({ ...snapped, x: box.x }).toEqual(box);
  }, 60_000);

  it("moves each box of a board by the vector, and nothing else", () => {
    const board = { nodes: [{ id: "a", box: { x: 1, y: 2, w: 3, h: 4 } }], edges: [] };
    expect(shiftBoard(board, [10, 20])).toEqual({ nodes: [{ id: "a", box: { x: 11, y: 22, w: 3, h: 4 } }], edges: [] });
  });
});
