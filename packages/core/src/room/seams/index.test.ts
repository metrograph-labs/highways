import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { roomLinks } from "../index.ts";
import { roomReads, testMovingRoom } from "../moves.test-util.ts";

testMovingRoom("seams");

/** The numbers of the keep rules in the catalog of ideas. The catalog names these numbers, and a change of one fails here. */
describe("the keep rule of seams, against routes with no limit of the area", () => {
  it("the area and the moves fall, and the boxes lose their alignment", () => {
    const r = roomReads(packedGridBoard())("seams");
    expect([r.M1.toFixed(3), r.M3.toFixed(1), r.M4]).toEqual(["1.397", "160.9", 0]);
    expect(r.M2).toBeGreaterThan(0);
  });

  it("moves no box to the left or up", () => {
    const board = packedGridBoard();
    const { run, defaults } = catalogOperators.seams;
    const moves = run({ items: board.nodes, links: roomLinks(board) }, defaults).flatMap((g) => Object.values(g.moves ?? {}));
    expect(moves.length).toBeGreaterThan(0);
    for (const v of moves) expect(v).toBeGreaterThan(0);
  });
});
