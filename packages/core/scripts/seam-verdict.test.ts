import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { screen, screenInputs, SCREEN_V2 } from "../src/bench/screen/index.ts";
import type { LayoutRecord } from "../src/bench/screen/forms.ts";
import { census, CENSUS } from "../src/census.test-util.ts";
import { cornersRouter, seamsRouter, straightRouter } from "../src/routers/index.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { asRouter, getStrategy } from "../src/strategies/model.ts";
import { seamsStrategy } from "../src/routers/seams/index.ts";
import { boardRow, catalogRows, nightOf, PACKED, PACKED_MEASURES, qualityRows, ROUTER_MEASURES, timeLine, timeRows, type Night, type QualityRow, type SeamVerdict } from "./seam-verdict-rows.ts";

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

  it("reads the nights of each other router by its name, for its note on the compare page", () => {
    const row = (router: string, ms: number) => ({ router, fixture: "g", nodes: 10, paired: { base: "shared", ms, baseMs: 2 }, env: { cpu: "Test CPU" } });
    const meta = { run: 7, date: "2026-01-01", core: "0.0.0" };
    expect(nightOf([row("seams", 1), row("rip-up", 6)], meta, "rip-up").times).toEqual([{ fixture: "g", nodes: 10, ms: 6, baseMs: 2 }]);
    expect(() => nightOf([row("seams", 1)], meta, "rip-up")).toThrow("no paired time of rip-up against shared");
    expect(timeRows([night(1, 3), night(2, 3)]).map(timeLine)).toEqual(["| `g` | 10 | 3.00 | 3.00 to 3.00 | `slower` |"]);
  });

  it("refuses two times of one graph in one night, so no time is lost", () => {
    const row = { router: "seams", fixture: "g", nodes: 10, paired: { base: "shared", ms: 2, baseMs: 1 }, env: { cpu: "Test CPU" } };
    const meta = { run: 7, date: "2026-01-01", core: "0.0.0" };
    expect(nightOf([row, { ...row, nodes: 20 }], meta).times).toHaveLength(2);
    expect(() => nightOf([row, { ...row, env: { cpu: "Other CPU" } }], meta)).toThrow("The run 7 has two times of g with 10 boxes.");
  });
});

describe("the routes through a box on the boards with boxes that touch", () => {
  const routers = [asRouter(getStrategy(STRATEGIES, "router", "shared")), cornersRouter({ name: "corners" }), seamsRouter({ name: "seams" })];

  it("counts them again on the 10 boards: 0 for `seams`, and a closed plug as the cause of each one of `corners`", () => {
    expect(record.boards.map((b) => b.board)).toEqual(boards.map((b) => b.id));
    expect(boards).toHaveLength(10);
    for (const [i, input] of boards.entries()) {
      const now = boardRow(input, routers);
      expect(now.routers["seams"], now.board).toEqual({ routes: 0, otherBreaks: 0, causes: {} });
      expect(now.routers["corners"]!.causes, now.board).toEqual({ "closed-plug": now.routers["corners"]!.routes });
      expect(now).toEqual(record.boards[i]);
    }
  });

  it("sees a router that draws straight lines, so a count of 0 is a read of the board", () => {
    expect(boardRow(boards[0]!, [straightRouter]).routers["straight"]!.routes).toBeGreaterThan(50);
  });

  it("refuses a break on an edge with no known cause", () => {
    expect(() => boardRow(boards[0]!, [straightRouter], new Map())).toThrow("has no cause");
  });
});

describe("the quality verdict of the router `seams`", () => {
  // One test screens one family, because a runner of CI is up to 4 times slower than the time limit permits for the whole set.
  const families = [...new Set(screenInputs(SCREEN_V2).map((i) => i.family))];
  // The main check screens one board of each family that has no box that touches a box. The census job screens each board.
  const seedsOf = (family: string): number => (family === PACKED ? 10 : census(10, 1));
  const set = { ...SCREEN_V2, families: SCREEN_V2.families.map((f) => ({ ...f, seeds: seedsOf(f.name) })) };
  const byFamily = new Map<string, readonly LayoutRecord[]>();
  const recordsOf = (some: readonly string[]): LayoutRecord[] =>
    some.flatMap((family) => byFamily.get(family) ?? screen("router", [seamsStrategy], { set, families: [family], baselines: ["shared", "corners"] }).records);

  it.each(families)("screens each board of the family %s", (family) => {
    byFamily.set(family, recordsOf([family]));
    expect(byFamily.get(family)).toHaveLength(3 * seedsOf(family));
  }, 60_000);

  it("calculates the verdict and the interval of each measure again from the 10 boards", () => {
    expect(qualityRows(recordsOf([PACKED]), SCREEN_V2.id, "corners", PACKED_MEASURES)).toEqual(record.quality);
  }, 60_000);

  it("calculates each verdict over the families of `screen-v2` again, against `corners` and `shared`", () => {
    const saved = record.families.filter((r) => r.set === SCREEN_V2.id);
    const rowsOf = (some: readonly string[]) => ["corners", "shared"].flatMap((base) => qualityRows(recordsOf(some), SCREEN_V2.id, base, ROUTER_MEASURES));
    if (CENSUS) {
      expect(rowsOf(families)).toEqual(saved);
      return;
    }
    // The part examines the two causes of the rows. The packed family has the sign of each row of the record, and `seams` gives the values of `corners` on a board of each other family.
    expect(rowsOf([PACKED]).map((r) => [r.base, r.measure, r.families])).toEqual(saved.map((r) => [r.base, r.measure, r.families.filter((f) => f === PACKED)]));
    // The difference from `corners` on each other board is 0, so ten copies of one board stand for the ten boards of its family.
    // The rows against `corners` then have the label, the gain, the interval and the p of the record. The raw means need each board, so the census reads them.
    const copies = families.flatMap((family) => recordsOf([family]).flatMap((r) => (family === PACKED ? [r] : Array.from({ length: 10 }, (_, k) => ({ ...r, input: `${r.input}/${k}` })))));
    const verdicts = (rows: readonly QualityRow[]) => rows.filter((r) => r.base === "corners").map(({ baseMean, mean, ...rest }) => rest);
    expect(verdicts(qualityRows(copies, SCREEN_V2.id, "corners", ROUTER_MEASURES))).toEqual(verdicts(saved));
    for (const family of families.filter((f) => f !== PACKED)) {
      const measures = (strategy: string) => ROUTER_MEASURES.map((m) => recordsOf([family]).find((r) => r.strategy === strategy)!.measures[m]);
      expect(measures("seams"), family).toEqual(measures("corners"));
    }
  }, 120_000);

  it("has each row of the record in the catalog", () => {
    const { boards: counts, quality, families } = catalogRows(record);
    expect(counts).toHaveLength(11);
    for (const row of [...counts, ...quality, ...families]) expect(catalog).toContain(row);
  });

  it("differs from `corners` on no other family", () => {
    for (const row of record.families.filter((r) => r.base === "corners")) expect(row.families.filter((f) => f !== PACKED), `${row.set} ${row.measure}`).toEqual([]);
  });
});
