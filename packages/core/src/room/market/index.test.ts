import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { openGaps, roomDemand, roomLinks } from "../index.ts";
import { area, each, overlaps, randomBoard, randomLinks, roomReads } from "../moves.test-util.ts";
import { capPrices, marketRoom, runMarket } from "./index.ts";

const board = packedGridBoard();
const links = roomLinks(board);
const sum = (row: readonly number[]): number => row.reduce((a, b) => a + b, 0);

describe("the prices of the places of one gap", () => {
  it("are 0 or more with a sum of 1 at most, and a second call changes nothing", () => {
    each("capPrices", 200, (int, at) => {
      const row = Array.from({ length: int(1, 8) }, () => int(-20, 30) / 10);
      const out = capPrices(row);
      expect(Math.min(...out), `row ${at}`).toBeGreaterThanOrEqual(0);
      expect(sum(out), `row ${at}`).toBeLessThanOrEqual(1 + 1e-9);
      capPrices(out).forEach((p, k) => expect(p, `row ${at}`).toBeCloseTo(out[k]!, 9));
    });
  });

  it("are the nearest prices in the limit", () => {
    each("capPrices nearest", 100, (int, at) => {
      const row = Array.from({ length: 4 }, () => int(-20, 30) / 10);
      const far = (p: readonly number[]): number => sum(p.map((v, k) => (v - row[k]!) ** 2));
      const parts = Array.from({ length: 5 }, () => int(0, 100));
      const other = parts.slice(0, 4).map((p) => p / Math.max(1, sum(parts)));
      expect(far(capPrices(row)), `row ${at}`).toBeLessThanOrEqual(far(other) + 1e-9);
    });
  });

  it("move from the smaller price to the larger one", () => {
    expect(capPrices([1.5, 0.2])).toEqual([1, 0]);
    expect(capPrices([1, 1])).toEqual([0.5, 0.5]);
    expect(capPrices([0.3, -1])).toEqual([0.3, 0]);
  });
});

describe("the room strategy market (WILD-018)", () => {
  it("gives the gaps of routes with one round, because the first round has no price", () => {
    expect(runMarket(board.nodes, links, { rounds: 1 }).gaps).toEqual(roomDemand(board.nodes, links));
    expect(runMarket(board.nodes, links, { rounds: 1, lanes: "count", gutter: 12, spacing: 6 }).gaps).toEqual(roomDemand(board.nodes, links, { lanes: "count", gutter: 12, spacing: 6 }));
  });

  it("never gives a worse goal than the first round, moves no box over another, and gives the same gaps again", () => {
    each("market", 40, (int, at) => {
      const items = randomBoard(int);
      const own = randomLinks(int, items);
      const { gaps, rounds } = runMarket(items, own, { alpha: 0.3 });
      expect(Math.min(...rounds.map((r) => r.cost)), `board ${at}`).toBeLessThanOrEqual(rounds[0]!.cost);
      if (rounds.length === 1) expect(gaps, `board ${at}`).toEqual(roomDemand(items, own));
      expect(gaps.every((g) => g.need >= Math.max(g.width, 8) - 1e-9), `board ${at}`).toBe(true);
      expect(overlaps(openGaps(items, gaps)), `board ${at}`).toBe(0);
      expect(runMarket(items, own, { alpha: 0.3 }).gaps, `board ${at}`).toEqual(gaps);
    });
  });

  it("gives a smaller board when length is worth less", () => {
    const size = (alpha: number): number => area(openGaps(board.nodes, marketRoom(board.nodes, links, { alpha, rounds: 8 })));
    expect(size(0.1)).toBeLessThan(size(1));
    expect(size(1)).toBeLessThan(area(openGaps(board.nodes, roomDemand(board.nodes, links))));
  });

  it("stops after one round when each lane fits", () => {
    const wide = board.nodes.map((n) => ({ ...n, box: { ...n.box, x: n.box.x * 10, y: n.box.y * 10 } }));
    expect(runMarket(wide, links).rounds.length).toBe(1);
    expect(marketRoom([], [])).toEqual([]);
  });

  it("runs from the registry", () => {
    expect(catalogOperators.market.run({ items: board.nodes, links }, catalogOperators.market.defaults)).toEqual(marketRoom(board.nodes, links));
    expect(checkOptions(catalogOperators.market, { rounds: 6, eta: 1, alpha: 0.2 })).toEqual([]);
  });
});

/** The numbers of the keep rule in the catalog of ideas. The catalog names these numbers, and a change of one fails here. */
describe("the keep rule of market on the packed grid board", () => {
  const read = roomReads(board);
  const row = (r: ReturnType<typeof read>): unknown[] => [r.M1.toFixed(3), r.M2, r.M3.toFixed(1), r.M4, r.R12.toFixed(3)];

  it("the area falls by 6%, and the lanes come nearer to each other", () => {
    expect(row(read("routes"))).toEqual(["1.504", 0, "196.7", 0, "0.450"]);
    expect(row(read("market"))).toEqual(["1.410", 0, "177.5", 0, "0.588"]);
  });

  it("routes with a limit has the same area and more distance between its lanes, so the market has no gain at the same area", () => {
    expect(row(read("routes", 0.21))).toEqual(["1.412", 0, "176.3", 0, "0.557"]);
  });
});
