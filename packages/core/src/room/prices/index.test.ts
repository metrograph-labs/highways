import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { boardSpan, roomDemand, roomLinks, type Gap } from "../index.ts";
import { gapPrice, pricesRoom } from "./index.ts";

const board = packedGridBoard();
const links = roomLinks(board);
const areaOf = (gaps: readonly Gap[]): number => (["x", "y"] as const).reduce((s, axis) => s * (boardSpan(board.nodes, axis) + gaps.filter((g) => g.axis === axis).reduce((n, g) => n + g.need - g.width, 0)), 1);

describe("the room strategy prices (EDA-051)", () => {
  it("gives the price 0 to a gap with room, and 1 to a closed gap", () => {
    expect(gapPrice(0, 3, 8, 4)).toBe(1);
    expect(gapPrice(10, 3, 8, 4)).toBe(0.5);
    expect(gapPrice(20, 3, 8, 4)).toBe(0);
    expect(gapPrice(0, 0, 8, 4)).toBe(0);
  });

  it("stays in its area budget", () => {
    const base = boardSpan(board.nodes, "x") * boardSpan(board.nodes, "y");
    for (const area of [1, 1.1, 1.25]) expect(areaOf(pricesRoom(board.nodes, links, { area }))).toBeLessThanOrEqual(area * base * (1 + 1e-9));
    expect(pricesRoom(board.nodes, links, { area: 1 }).every((g) => g.need === g.width)).toBe(true);
  });

  it("gives the room of the first routes with a price of 0 and no budget", () => {
    const need = roomDemand(board.nodes, links).map((g) => (g.lanes > 0 ? g.need : g.width));
    expect(pricesRoom(board.nodes, links, { tau: 0, area: 1000, rounds: 1 }).map((g) => g.need)).toEqual(need);
  });

  it("opens no gap that has a lower price than a gap that got no room", () => {
    const demand = roomDemand(board.nodes, links);
    const gaps = pricesRoom(board.nodes, links, { area: 1.05, tau: 0, rounds: 1 });
    const price = demand.map((d) => gapPrice(d.width, d.lanes, 8, 4));
    const open = price.filter((_, i) => gaps[i]!.need > gaps[i]!.width);
    const shut = price.filter((p, i) => p > 0 && gaps[i]!.need === gaps[i]!.width);
    expect(open.length > 0 && shut.length > 0).toBe(true);
    expect(Math.min(...open)).toBeGreaterThanOrEqual(Math.max(...shut));
  });

  it("runs from the registry", () => {
    expect(catalogOperators.prices.run({ items: board.nodes, links })).toEqual(pricesRoom(board.nodes, links));
    expect(checkOptions(catalogOperators.prices, { tau: 0.2, area: 1.1, rounds: 3 })).toEqual([]);
  });
});
