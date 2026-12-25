import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  holdRows,
  LEVEL_ARMS,
  levelBoards,
  type LevelRecord,
  type LevelRow,
  levelRows,
  morphRows,
  REGENERATE,
  widthRows,
} from "./level-ideas-rows.ts";

const record = JSON.parse(
  readFileSync(
    new URL("./data/level-ideas/record.json", import.meta.url),
    "utf8",
  ),
) as LevelRecord;
const SLICE = "case-many-groups";
const old = `The record is old. Start: ${REGENERATE}`;

/** This function gives the sum of one field of an arm over all boards. */
const sum = (arm: string, field: "z9" | "length" | "breaks" | "through") =>
  record.rows
    .filter((r) => r.arm === arm)
    .reduce((s, r: LevelRow) => s + r[field], 0);

describe("the record level-ideas/1", () => {
  it("has each arm on each board", () => {
    expect(record.schema).toBe("level-ideas/1");
    expect(record.rows.map((r) => `${r.board} ${r.arm}`)).toEqual(
      levelBoards().flatMap(({ id }) =>
        Object.keys(LEVEL_ARMS).map((arm) => `${id} ${arm}`),
      ),
    );
  });

  it(
    "gives the same rows again",
    () => {
      expect(
        levelRows((id) => id === SLICE),
        old,
      ).toEqual(record.rows.filter((r) => r.board === SLICE));
      expect(holdRows([SLICE]), old).toEqual(
        record.holds.filter((r) => r.board === SLICE),
      );
      expect(morphRows([SLICE]), old).toEqual(
        record.morphs.filter((r) => r.board === SLICE),
      );
      expect(widthRows([SLICE]), old).toEqual(
        record.widths.filter((r) => r.board === SLICE),
      );
    },
    120_000,
  );

  it("adds no break and no link through a box", () => {
    for (const arm of Object.keys(LEVEL_ARMS)) {
      expect(sum(arm, "breaks"), arm).toBe(0);
      expect(sum(arm, "through"), arm).toBe(sum("depths", "through"));
    }
  });

  it("holds the claims of the note", () => {
    const share = (arm: string, field: "z9" | "length") =>
      sum(arm, field) / sum("depths", field) - 1;
    // EDA-014 meets its 10%. The follow arms stay far under the 20% and the 30% of their ideas.
    expect(share("medoid most 1", "z9")).toBeLessThan(-0.1);
    expect(share("follow kappa 0", "length")).toBeLessThan(-0.15);
    for (const arm of ["follow down", "follow up", "follow cycle"])
      expect(share(arm, "z9"), arm).toBeGreaterThan(-0.1);
    // WILD-014: each band takes away all changes that the noise adds to the slow path.
    const slow = record.holds.filter(
      (h) => h.board === SLICE && h.path === "slow",
    );
    expect(slow.map((h) => h.changes)).toEqual([6, 2, 2, 2]);
    expect(slow.every((h) => h.needed === 2)).toBe(true);
    // WILD-015: a blend has small steps or it goes around the boxes, but not the two together.
    const mid = record.morphs.filter((m) => m.board === "mid-clustered");
    expect(mid.map((m) => m.jump < 2)).toEqual([true, false]);
    expect(mid[1]!.through).toBeLessThan(mid[0]!.through / 100);
    // NAT-013: the law of Murray takes less area than one lane for each edge, but some strokes still cover a box.
    const murray = record.widths.filter((w) => w.board === SLICE);
    expect(murray[2]!.area).toBeLessThan(0.95 * murray[0]!.area);
    expect(murray[2]!.covers).toBeGreaterThan(0);
  });
});
