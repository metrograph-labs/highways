import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTROLS } from "./control-wins-rows.ts";
import { ARMS, CLAIM_SEEDS, FAMILIES, FIRST_READ_DATE, FORECAST_DATE, forecastAnswers, FORECASTS, hasWin, JOINT_SET, jointReads, jointSummary, pairsResolution, readJoint, SCHEMA, SEEN_SEEDS, SLICE, type JointBoard, type jointRecord } from "./joint-win-rows.ts";

const saved = JSON.parse(readFileSync(new URL("./data/joint-win/record.json", import.meta.url), "utf8")) as ReturnType<typeof jointRecord>;
const verdictOf = (boards: readonly JointBoard[], router: string) => jointReads(boards, false, pairsResolution(boards))().with.rows.find((r) => r.router === router)!;
/** This function gives the boards of the record with other values for one router. */
const withValues = (router: string, of: (b: JointBoard) => readonly number[]): JointBoard[] => saved.claim.map((b) => ({ ...b, values: { ...b.values, [router]: of(b) } }));

describe("the record joint-win/1", () => {
  it("holds fresh values for its part of the boards", () => {
    const part = saved.claim.filter((b) => (SLICE.families as readonly string[]).includes(b.family) && b.seed === SLICE.seeds.from);
    expect(part, `The record is stale. Write it again with: ${saved.regenerate}`).toEqual(readJoint(SLICE.families, SLICE.seeds));
  });

  it("has each board of the claim and no board that helped to choose the set", () => {
    expect(saved.schema).toBe(SCHEMA);
    expect(saved.claim).toHaveLength(FAMILIES.length * (CLAIM_SEEDS.to - CLAIM_SEEDS.from + 1));
    expect(saved.claim.every((b) => b.seed > SEEN_SEEDS.to)).toBe(true);
    expect(saved.seen.every((b) => b.seed <= SEEN_SEEDS.to)).toBe(true);
  });

  it("has the verdicts that its values give", () => {
    expect(JSON.parse(JSON.stringify(jointSummary(saved.claim, saved.seen)))).toEqual(saved.summary);
  });

  it("has each forecast with a date before the read, and the answer that its values give", () => {
    expect(FORECAST_DATE < FIRST_READ_DATE).toBe(true);
    expect(saved.forecasts).toEqual(forecastAnswers(saved.summary));
    // A forecast that no read can break tells nothing, so the answers are not all the same.
    expect(new Set(saved.forecasts.answers.map((a) => a.holds)).size).toBe(2);
    expect(saved.forecasts.answers).toHaveLength(FORECASTS.length);
  });

  it("has a read of the 75 boards that helped to choose the set", () => {
    expect(saved.seen).toHaveLength(75);
    expect(saved.summary.seen.with.rows.map((r) => r.router)).toEqual([...ARMS]);
  });
});

describe("the joint verdict", () => {
  it("gives no win to a copy of a control", () => {
    for (const control of CONTROLS) {
      const row = verdictOf(withValues("corners", (b) => b.values[control]!), "corners");
      expect(hasWin(row), control).toBe(false);
      expect(row.equalledBy, control).toContain(control);
    }
  });

  it("does not let a router survive that is best on one measure only", () => {
    // The router has no crossing between its routes, and it is worse than each control on each other measure.
    const pairs = JOINT_SET.indexOf("route.crossings.pairs");
    const row = verdictOf(
      withValues("corners", (b) => JOINT_SET.map((_, i) => (i === pairs ? 0 : Math.max(...CONTROLS.map((c) => b.values[c]![i]!)) + 1))),
      "corners",
    );
    expect(row.verdict).not.toBe("survives");
    expect(row.notAhead).not.toContain("route.crossings.pairs");
    expect(row.notAhead).toHaveLength(JOINT_SET.length - 1);
  });

  it("gives no verdict when only three boards have a full pair count", () => {
    const sampled = saved.claim.map((b, i) => ({ ...b, sampled: i < 3 ? [] : ["shared"] }));
    expect(verdictOf(sampled, "corners").verdict).toBe("no-read");
  });

  it("has a row for each real router and no row for a control", () => {
    expect(saved.summary.whole.with.rows.map((r) => r.router)).toEqual([...ARMS]);
  });
});
