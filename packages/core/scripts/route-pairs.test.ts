import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { claimRows, claimsRecord } from "./route-pairs-claims.ts";
import { median } from "@mark1russell7/rigor-statistics";
import { boardRows, CONTROL_MOVE, pairsRecord, REGENERATE, relationFaults, relationSlack, type BoardRow } from "./route-pairs-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/route-pairs/record.json", import.meta.url), "utf8")) as ReturnType<typeof pairsRecord>;
const STALE = `The record route-pairs/2 is stale. Write it again with: ${REGENERATE}`;
const keyOf = (r: BoardRow): string => `${r.family}/${r.seed}/${r.router}`;

describe("the record route-pairs/2", () => {
  it("holds 28 families at 3 seeds for 5 routers", () => {
    expect(record.rows).toHaveLength(28 * 3 * 5);
  });

  it("equals fresh rows on small families", () => {
    const fresh = boardRows(["tiny-uniform", "fan-out", "two-hubs"], 1);
    expect(fresh.length).toBeGreaterThan(0);
    const saved = new Map(record.rows.map((r) => [keyOf(r), r]));
    for (const row of fresh) expect(saved.get(keyOf(row)), STALE).toEqual(row);
  }, 120_000);

  it("adds proper and contact crossings up to each count, with no sample", () => {
    for (const r of record.rows) {
      expect(r.pairs).toBe(r.proper + r.contact);
      expect(r.pairsEstimated).toBe(false);
    }
  });

  it("holds the relation of the two counts on each row, so a row outside the two cases is a finding", () => {
    expect(relationFaults(record.rows)).toEqual([]);
  });

  it("turns the check of the relation red on an injected fault, and a copy with no fault stays green", () => {
    const row = record.rows.find((r) => relationSlack(r) === 26)!;
    const lowered = (by: number): BoardRow[] => record.rows.map((r) => (r === row ? { ...r, pairs: r.pairs - by } : r));
    expect(relationFaults(lowered(27))).toEqual([keyOf(row)]);
    expect(relationFaults(lowered(26))).toEqual([]);
    expect(relationFaults(record.rows.map((r) => ({ ...r })))).toEqual([]);
  });

  it("needs the class `self`, and the rule of a shared run leaves no row in the class `touch`", () => {
    const without = (field: "self" | "touch"): string[] => relationFaults(record.rows.map((r) => ({ ...r, [field]: 0 }))).sort();
    expect(without("self")).toEqual(
      ["lattice-x/0", "lattice-x/1", "lattice-x/2", "local-mesh/0", "local-mesh/1", "local-mesh/2", "pipeline/0"].map((board) => `${board}/sections-site`),
    );
    expect(without("touch")).toEqual([]);
    expect(record.rows.filter((r) => r.touch > 0)).toEqual([]);
  });

  it("states the room of the relation, so that a fault under the room of a row reads no fault", () => {
    const slack = record.rows.map(relationSlack);
    expect(median(slack)).toBe(26);
    expect(slack.filter((s) => s === 0)).toHaveLength(72);
  });

  it("explains each row with fewer pairs than painted crossings by one class", () => {
    const under = record.rows.filter((r) => r.pairs < r.crossings);
    expect(under.map((r) => [keyOf(r), r.self > 0 ? "self" : r.touch > 0 ? "touch" : "none"]).sort()).toEqual([
      ["lattice-x/0/sections-site", "self"],
      ["lattice-x/1/sections-site", "self"],
      ["lattice-x/2/sections-site", "self"],
      ["local-mesh/0/sections-site", "self"],
      ["local-mesh/1/sections-site", "self"],
      ["local-mesh/2/sections-site", "self"],
      ["pipeline/0/sections-site", "self"],
    ]);
  });

  it("does not move the pair count at any shift of the test", () => {
    // The pin reads each size of `MOVES`. Each vertex moves by its own vector in the arm `each`.
    for (const r of record.rows) {
      for (const shift of r.shifts.filter((x) => x.move !== CONTROL_MOVE)) {
        expect([...shift.one, ...shift.each].filter((d) => d !== 0), keyOf(r)).toEqual([]);
      }
    }
  });

  it("moves the pair count at the control shift, so the test above can fail", () => {
    const moved = record.rows.filter((r) => r.shifts.find((x) => x.move === CONTROL_MOVE)!.each.some((d) => d !== 0));
    expect(moved.length).toBeGreaterThan(record.rows.length / 3);
  });
});

describe("the record route-pairs-claims/1", () => {
  it("names each verdict that reads route.crossings", () => {
    const saved = JSON.parse(readFileSync(new URL("./data/route-pairs/claims.json", import.meta.url), "utf8")) as ReturnType<typeof claimsRecord>;
    expect(saved, `The record is stale. Write it again with: ${saved.regenerate}`).toEqual(claimsRecord(claimRows()));
  });
});
