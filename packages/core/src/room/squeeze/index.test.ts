import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../../cases.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { roomDemand, roomLinks } from "../index.ts";
import { roomReads } from "../moves.test-util.ts";

/** The numbers of the keep rules in the catalog of ideas. The catalog names these numbers, and a change of one fails here. */
describe("the keep rule of squeeze, against routes with no limit of the area", () => {
  const packed = roomReads(packedGridBoard());

  it("reads the baseline", () => {
    const routes = packed("routes");
    expect([routes.M1.toFixed(3), routes.M2, routes.M3.toFixed(1), routes.centered.toFixed(1), routes.M4, routes.R12.toFixed(3)]).toEqual(["1.504", 0, "196.7", "102.6", 0, "0.450"]);
  });

  it("the area falls by 12.7% with no lane in a box, and the lanes come nearer to each other", () => {
    const r = packed("squeeze");
    expect([r.M1.toFixed(3), r.M2, r.M4, r.R12.toFixed(3)]).toEqual(["1.313", 0, 0, "0.744"]);
  });
});

describe("the own rule of squeeze", () => {
  const board = packedGridBoard();
  const input = { items: board.nodes, links: roomLinks(board) };

  it("opens each gap for its lanes at the floor, and at a limit all gaps of an axis have one spacing", () => {
    const { run, defaults } = catalogOperators.squeeze;
    expect(run(input, { ...defaults, floor: 4 })).toEqual(roomDemand(board.nodes, input.links));
    expect(run(input, defaults)).toEqual(roomDemand(board.nodes, input.links, { spacing: 2 }));
    const cut = run(input, { ...defaults, maxGrowth: 0.1 });
    for (const axis of ["x", "y"] as const) {
      const spacing = cut.filter((g) => g.axis === axis && g.need > Math.max(g.width, 8) + 1e-6).map((g) => (g.need - 8) / g.lanes);
      expect(spacing.length).toBeGreaterThan(1);
      expect(Math.max(...spacing) - Math.min(...spacing)).toBeLessThan(1e-9);
      expect(spacing[0]!).toBeLessThan(2);
    }
  });
});
