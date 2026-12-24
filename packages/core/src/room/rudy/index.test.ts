import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { roomDemand, roomLinks, type Boxed } from "../index.ts";
import { rudyRoom } from "./index.ts";

/** A row of touching boxes of 100 by 40: `c0`, `c1` and so on. */
const row = (count: number): Boxed[] => Array.from({ length: count }, (_, i) => ({ id: `c${i}`, box: { x: i * 100, y: 0, w: 100, h: 40 } }));

describe("the room strategy rudy (EDA-018)", () => {
  it("gives the known demand of one link over a row", () => {
    // The box of the link is 400 wide, and the catchment of each gap is 100 wide. So each gap gets one quarter of the wire.
    const links = [{ source: "c0", target: "c3" }];
    const mean = rudyRoom(row(4), links, { read: "mean", wire: 4 });
    expect(mean.map((g) => [g.axis, g.lanes, g.need])).toEqual([["x", 1, 12], ["x", 1, 12], ["x", 1, 12]]);
    // Five wires of one quarter are 1.25 lanes, so the gap needs 2.
    expect(rudyRoom(row(4), Array.from({ length: 5 }, () => links[0]!)).map((g) => g.lanes)).toEqual([2, 2, 2]);
  });

  it("gives no lane to a gap outside the box of each link, and none without links", () => {
    expect(rudyRoom(row(6), [{ source: "c0", target: "c1" }]).map((g) => g.lanes > 0)).toEqual([true, true, false, false, false]);
    expect(rudyRoom(row(3), []).every((g) => g.lanes === 0 && g.need === 8)).toBe(true);
  });

  it("reads the count of a link with the lanes count, and the mean is at most the peak", () => {
    const links = [{ source: "c0", target: "c3", count: 9 }, { source: "c0", target: "c1" }];
    const one = rudyRoom(row(4), links);
    const count = rudyRoom(row(4), links, { lanes: "count" });
    count.forEach((g, i) => expect(g.lanes).toBeGreaterThanOrEqual(one[i]!.lanes));
    expect(count[0]!.lanes).toBeGreaterThan(one[0]!.lanes);
    const board = packedGridBoard();
    const mean = rudyRoom(board.nodes, roomLinks(board), { read: "mean" });
    rudyRoom(board.nodes, roomLinks(board)).forEach((g, i) => expect(mean[i]!.lanes).toBeLessThanOrEqual(g.lanes));
  });

  it("gives the gaps of routes, and runs from the registry", () => {
    const board = packedGridBoard();
    const links = roomLinks(board);
    const place = (g: { axis: string; index: number; at: number; width: number }): unknown[] => [g.axis, g.index, g.at, g.width];
    expect(catalogOperators.rudy.run({ items: board.nodes, links }).map(place)).toEqual(roomDemand(board.nodes, links).map(place));
    expect(checkOptions(catalogOperators.rudy, { read: "mean", wire: 2, gutter: 4 })).toEqual([]);
  });
});
