import { describe, expect, it } from "vitest";
import { roomOrderFaults } from "../../bench/measures/room.ts";
import { nestedGridBoard, packedGridBoard } from "../../cases.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { openGaps, roomLinks } from "../index.ts";
import { each, roomReads, testMovingRoom } from "../moves.test-util.ts";
import { pushApart } from "../moves.ts";
import { leastMoves } from "./index.ts";

testMovingRoom("displace");

describe("leastMoves (EDA-039)", () => {
  it("gives the known best moves of a small example", () => {
    // Two boxes share one distance of 6. Three boxes with two distances of 6 leave the middle box in its place.
    expect(leastMoves([1, 1], [{ a: 0, b: 1, least: 6 }], 200).map((v) => Math.round(v * 100) / 100)).toEqual([-3, 3]);
    expect(leastMoves([1, 1, 1], [{ a: 0, b: 1, least: 6 }, { a: 1, b: 2, least: 6 }], 200).map((v) => Math.round(v * 100) / 100 + 0)).toEqual([-6, 0, 6]);
    // A box with three times the weight moves by one third.
    expect(leastMoves([3, 1], [{ a: 0, b: 1, least: 8 }], 200).map((v) => Math.round(v * 100) / 100)).toEqual([-2, 6]);
    expect(leastMoves([1, 1], [{ a: 0, b: 1, least: -4 }], 200)).toEqual([0, 0]);
  });

  it("keeps each rule, and no other moves that keep the rules have a smaller sum", () => {
    each("least moves", 200, (int, at) => {
      const rules = Array.from({ length: int(0, 8) }, () => {
        const a = int(0, 4);
        return { a, b: int(a + 1, 5), least: int(-10, 20) };
      }).sort((p, q) => p.b - q.b);
      const cost = (m: readonly number[]): number => m.reduce((s, v) => s + v * v, 0);
      const best = leastMoves([1, 1, 1, 1, 1, 1], rules, 2000);
      for (const r of rules) expect(best[r.b]! - best[r.a]!, `rules ${at}`).toBeGreaterThanOrEqual(r.least - 1e-9);
      // Moves between the best ones and any others that keep the rules also keep the rules, so a smaller sum near by would show.
      const others = pushApart(Array.from({ length: 6 }, () => int(-30, 30)), rules);
      for (const t of [0.01, 0.5, 1]) expect(cost(best.map((v, i) => v + t * (others[i]! - v))), `rules ${at}`).toBeGreaterThanOrEqual(cost(best) - 0.05);
    });
  });
});

/** The numbers of the keep rules in the catalog of ideas. The catalog names these numbers, and a change of one fails here. */
describe("the keep rule of displace, against routes with no limit of the area", () => {
  it("the boxes move 64% less, and 31% less when the board does not move as a whole", () => {
    const r = roomReads(packedGridBoard())("displace");
    expect([r.M1.toFixed(3), r.M3.toFixed(1), r.centered.toFixed(1), r.M4]).toEqual(["1.413", "70.6", "70.6", 0]);
    expect(r.M2).toBeGreaterThan(0);
  });

  it("saves the same share on the nested board", () => {
    const nested = roomReads(nestedGridBoard());
    expect(nested("displace").centered / nested("routes").centered).toBeCloseTo(0.64, 1);
  });

  it("keeps the order and the alignment of the boxes with the option `straight`", () => {
    const board = packedGridBoard();
    const input = { items: board.nodes, links: roomLinks(board) };
    const { run, defaults } = catalogOperators.displace;
    expect(roomOrderFaults(board.nodes, openGaps(board.nodes, run(input, { ...defaults, straight: true })))).toBe(0);
  });
});
