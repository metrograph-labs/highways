import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { roomDemand, roomLinks, type Gap } from "../index.ts";
import { springBalance, springRoom } from "./index.ts";

const sum = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0);
const growth = (gaps: readonly Gap[]): number => sum(gaps.map((g) => g.need - g.width));
const board = packedGridBoard();
const links = roomLinks(board);

/** This function gives the energy of the springs of the gaps and of the spring of the board. */
const energy = (d: readonly number[], s: readonly number[], tension: number, x: readonly number[]): number =>
  sum(d.map((v, i) => (s[i]! * (v - x[i]!) ** 2) / 2)) + (tension * sum(x) ** 2) / (2 * d.length);

describe("springBalance (RULE-055)", () => {
  it("gives the known balance of a small example", () => {
    // One gap: it pushes with 3 * (8 - x), and the board pulls with x.
    expect(springBalance([8], [3], 1)[0]!).toBeCloseTo(6, 12);
    // Two equal gaps: each spring of the board is one half as stiff, and it pulls with the sum of the two.
    expect(springBalance([8, 8], [3, 3], 1).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([6, 6]);
    expect(springBalance([], [], 1)).toEqual([]);
    expect(springBalance([4, 0], [1, 1], 0)).toEqual([4, 0]);
  });

  it("has no better place: a small move of one gap never lowers the energy", () => {
    const d = [12, 7, 7, 3, 1, 0, 25];
    const s = [1, 4, 2, 8, 1, 3, 1];
    for (const tension of [0.25, 1, 4, 100]) {
      const x = springBalance(d, s, tension);
      const least = energy(d, s, tension, x);
      x.forEach((v, i) => {
        expect(v >= 0 && v <= d[i]!).toBe(true);
        for (const step of [-1e-3, 1e-3]) {
          if (v + step < 0) continue;
          expect(energy(d, s, tension, x.map((u, k) => (k === i ? u + step : u))), `${tension} ${i}`).toBeGreaterThanOrEqual(least - 1e-9);
        }
      });
    }
  });

  it("gives a gap with more lanes a larger part of its need", () => {
    const x = springBalance([10, 10, 10], [1, 3, 9], 1);
    expect(x[0]!).toBeLessThan(x[1]!);
    expect(x[1]!).toBeLessThan(x[2]!);
  });
});

describe("the room strategy springs (RULE-055)", () => {
  it("gives the demand of routes with no tension, and less growth with each step of the tension", () => {
    expect(springRoom(board.nodes, links, { tension: 0 })).toEqual(roomDemand(board.nodes, links));
    const grown = [0, 0.5, 1, 4, 16].map((tension) => growth(springRoom(board.nodes, links, { tension })));
    for (let i = 1; i < grown.length; i++) expect(grown[i]!).toBeLessThan(grown[i - 1]!);
    expect(grown[4]!).toBeGreaterThan(0);
  });

  it("keeps each gap between its width and its need, and gives the same gaps for each order of the links", () => {
    const need = roomDemand(board.nodes, links);
    const gaps = catalogOperators.springs.run({ items: board.nodes, links }, catalogOperators.springs.defaults);
    gaps.forEach((g, i) => {
      expect(g.need).toBeGreaterThanOrEqual(g.width);
      expect(g.need).toBeLessThanOrEqual(need[i]!.need + 1e-9);
    });
    expect(springRoom(board.nodes, [...links].reverse())).toEqual(gaps);
  });

  it("keeps the size of an empty board, and declares its options", () => {
    expect(springRoom([], [])).toEqual([]);
    expect(checkOptions(catalogOperators.springs, { tension: 2, passes: 2 })).toEqual([]);
    expect(checkOptions(catalogOperators.springs, { tension: -1 })).not.toEqual([]);
  });
});
