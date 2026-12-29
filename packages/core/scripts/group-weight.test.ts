import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { census } from "../src/census.test-util.ts";
import { GROUP_WEIGHTS, GROUP_WEIGHT_STRATEGIES, groupWeightRecord, type GroupWeightRecord } from "./group-weight-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/group-weight/record.json", import.meta.url), "utf8")) as GroupWeightRecord;
const STALE = "The record group-weight/1 is stale. Write it again with: node packages/core/scripts/group-weight.ts packages/core/scripts/data/group-weight/record.json";
const at = (strategy: string, weight: number) => record.rows.find((r) => r.strategy === strategy && r.weight === weight)!;

describe("the record of the group term", () => {
  it("is the record that this commit gives", { timeout: 120_000 }, () => {
    // The main check reads the two ends of the sweep for each strategy, over each input.
    const weights: readonly number[] = census(GROUP_WEIGHTS, [0, 1]);
    expect(groupWeightRecord(undefined, weights), STALE).toEqual({ ...record, rows: record.rows.filter((r) => weights.includes(r.weight)) });
    expect(() => groupWeightRecord([], [1])).toThrow(RangeError);
  });

  it("has a higher purity with a weight of 1 than with a weight of 0, for each strategy", () => {
    for (const s of GROUP_WEIGHT_STRATEGIES) expect(at(s, 1).purity, s).toBeGreaterThan(at(s, 0).purity + 0.05);
  });

  // The prediction was a gain of 0.2 at a weight of 0.5, for less than 15% more ink. The gain comes only at a weight of 1, and not for `fdeb`.
  it("gives a gain of 0.2 for less than 15% more ink only near a weight of 1", () => {
    for (const s of GROUP_WEIGHT_STRATEGIES) expect(at(s, 0.5).purity - at(s, 0).purity, s).toBeLessThan(0.2);
    for (const s of ["spectral", "resistance"]) {
      expect(at(s, 1).purity - at(s, 0).purity, s).toBeGreaterThan(0.2);
      expect(at(s, 1).ink, s).toBeLessThan(1.15);
    }
  });
});
