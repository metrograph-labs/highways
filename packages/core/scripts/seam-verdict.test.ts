import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { screen, screenInputs, SCREEN_V2 } from "../src/bench/screen/index.ts";
import { cornersRouter, seamsRouter, straightRouter } from "../src/routers/index.ts";
import { seamsStrategy } from "../src/routers/seams/index.ts";
import { boardRow, catalogRows, nightOf, PACKED, PACKED_MEASURES, qualityRows, timeRows, type Night, type SeamVerdict } from "./seam-verdict-rows.ts";

const record = JSON.parse(readFileSync(new URL("data/seam-verdict/record.json", import.meta.url), "utf8")) as SeamVerdict;
const catalog = readFileSync(new URL("../../../docs/research/CATALOG.md", import.meta.url), "utf8");
const boards = screenInputs(SCREEN_V2).filter((i) => i.id.includes(`/${PACKED}/`));

/** This function gives a night with one graph and one ratio. */
const night = (run: number, ratio: number, fixture = "g"): Night => ({ run, date: "2026-01-01", core: "0.0.0", cpu: "Test CPU", times: [{ fixture, nodes: 10, ms: ratio, baseMs: 1 }] });

describe("the time of the router `seams`", () => {
  it("calculates each interval of the record again from its nights, and the catalog has each row", () => {
    expect(record.nights.length).toBeGreaterThanOrEqual(2);
    expect(timeRows(record.nights)).toEqual(record.time);
    for (const row of catalogRows(record).time) expect(catalog).toContain(row);
  });

  it("gives a verdict only when the interval over the nights is clear of 1", () => {
    expect(timeRows([night(1, 1.7), night(2, 1.72)])[0]!.label).toBe("slower");
    expect(timeRows([night(1, 0.7), night(2, 0.71)])[0]!.label).toBe("faster");
    expect(timeRows([night(1, 0.9), night(2, 1.2)])[0]!.label).toBe("no verdict");
  });

  it("refuses one night, a night with no such graph and a run with no paired time", () => {
    expect(() => timeRows([night(1, 1)])).toThrow("2 nights or more");
    expect(() => timeRows([night(1, 1), night(2, 1, "h")])).toThrow("no time of g with 10 boxes");
    expect(() => nightOf([{ router: "seams", fixture: "g", nodes: 10, env: { cpu: "Test CPU" } }], { run: 7, date: "2026-01-01", core: "0.0.0" })).toThrow("The run 7 has no paired time");
  });
});

describe("the routes through a box on the boards with boxes that touch", () => {
  const routers = [cornersRouter({ name: "corners" }), seamsRouter({ name: "seams" })];

  it("counts them again on the 10 boards: 0 for `seams`, and a closed plug as the cause of each one of `corners`", () => {
    expect(record.boards.map((b) => b.board)).toEqual(boards.map((b) => b.id));
    expect(boards).toHaveLength(10);
    for (const [i, input] of boards.entries()) {
      const now = boardRow(input, routers);
      const { corners, seams } = now.routers as { corners: (typeof now.routers)[string]; seams: (typeof now.routers)[string] };
      expect(seams, now.board).toEqual({ routes: 0, otherBreaks: 0, causes: {} });
      expect(corners.causes, now.board).toEqual({ "closed-plug": corners.routes });
      expect({ corners, seams }, now.board).toEqual({ corners: record.boards[i]!.routers["corners"], seams: record.boards[i]!.routers["seams"] });
    }
  });

  it("sees a router that draws straight lines, so a count of 0 is a read of the board", () => {
    expect(boardRow(boards[0]!, [straightRouter]).routers["straight"]!.routes).toBeGreaterThan(50);
  });
});

describe("the quality verdict of the router `seams`", () => {
  it("calculates the verdict and the interval of each measure again from the 10 boards", () => {
    const { records } = screen("router", [seamsStrategy], { set: SCREEN_V2, families: [PACKED], baselines: ["corners"] });
    expect(qualityRows(records, SCREEN_V2.id, "corners", PACKED_MEASURES)).toEqual(record.quality);
  });

  it("has each row of the record in the catalog", () => {
    const { boards: counts, quality, families } = catalogRows(record);
    expect(counts).toHaveLength(11);
    for (const row of [...counts, ...quality, ...families]) expect(catalog).toContain(row);
  });

  it("differs from `corners` on no other family", () => {
    for (const row of record.families.filter((r) => r.base === "corners")) expect(row.families.filter((f) => f !== PACKED), `${row.set} ${row.measure}`).toEqual([]);
  });
});
