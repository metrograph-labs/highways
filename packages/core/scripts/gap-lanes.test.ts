import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { boundRows, laneRecord, laneRows, REGENERATE, type GapLanesRecord } from "./gap-lanes-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/gap-lanes/record.json", import.meta.url), "utf8")) as GapLanesRecord;
const STALE = `The record gap-lanes/1 is stale. Write it again with: ${REGENERATE}`;
/** The boards that the test reads again. */
const SLICE = ["case-hub-chain", "case-many-groups", "packed-grid", "nested-grid"];
/** A count is exact. A length or a mean can have a different last digit on another processor. */
const rounded = (rows: GapLanesRecord["rows"]) => rows.map((r) => ({ ...r, ink: Math.round(r.ink), separation: Math.round(r.separation * 1e6), bends: Math.round(r.bends * 1e6) }));

describe("the record gap-lanes/1", () => {
  it("equals fresh rows on a part of the boards", () => {
    expect(rounded(laneRows(SLICE)), STALE).toEqual(rounded(record.rows.filter((r) => SLICE.includes(r.fixture))));
  }, 60_000);

  it("equals fresh bounds on a part of the boards (EDA-013)", () => {
    expect(boundRows(SLICE), STALE).toEqual(record.bounds.filter((b) => SLICE.includes(b.fixture)));
  }, 60_000);

  it("holds the changes and the keep rules of its own rows", () => {
    expect(laneRecord(record.rows, record.bounds)).toEqual(record);
  });

  it("leaves no method for the lane order the 15% of the keep rule of EDA-013", () => {
    expect(record.bounds.length).toBeGreaterThan(0);
    for (const b of record.bounds) {
      expect(b.skipped, `${b.fixture} ${b.board}`).toBe(0);
      expect(b.room, `${b.fixture} ${b.board}`).toBeLessThan(0.15);
    }
  });

  it("uses at least the density, and no lane goes through a box", () => {
    for (const r of record.rows) {
      expect(r.lanes, `${r.fixture} ${r.tracks}`).toBeGreaterThanOrEqual(r.density);
      expect(r.through).toBe(0);
      if (r.tracks === "greedy" && !r.option.includes("spareLanes")) expect(r.lanes).toBe(r.density);
    }
  });

  it("adds no crossing of two links with more passes over the gaps (EDA-013)", () => {
    for (const c of record.changes.filter((x) => x.rule === "left-edge passes 8")) expect(c.pairs, `${c.fixture} ${c.board}`).toBeLessThanOrEqual(0);
  });

  it("leaves a switchbox with fixed lane ends less than 5% of the crossings of the junctions (EDA-007)", () => {
    for (const r of record.rows.filter((x) => x.tracks === "left-edge" && x.option === "passes 8")) expect(r.spare, r.fixture).toBeLessThanOrEqual(0.05 * r.junctions);
  });
});
