import { describe, expect, it } from "vitest";
import { activeMeasures, guardMeasure, measureByKey, MEASURES } from "./measures.ts";
import { GAP_CAPS, passesQ95, Q95_FLOOR } from "./gap.ts";
import { screen } from "./screen.ts";
import { SCREEN_V1, screenInputs } from "./set.ts";

/** This function gives a set with the first `n` families of `screen-v1`. */
const small = (n: number): typeof SCREEN_V1 => ({ ...SCREEN_V1, families: SCREEN_V1.families.slice(0, n) });

describe("the inactive measures", () => {
  it("gives a reason for each inactive measure, and keeps it out of the active list", () => {
    const inactive = MEASURES.filter((m) => m.inactive !== undefined);
    expect(inactive.map((m) => m.key).sort()).toEqual(
      ["R1.estimated", "R1.pairsContactSampled", "R1.pairsEstimated", "Z1.countsSum", "Z2.linkEnds", "curve-clear", "curve-ends", "curve-g1", "curve-simple", "level-nesting"].sort(),
    );
    for (const m of inactive) expect(m.inactive, m.key).toMatch(/\.$/);
    const active = new Set(activeMeasures().map((m) => m.key));
    for (const m of inactive) expect(active.has(m.key), m.key).toBe(false);
    expect(active.size + inactive.length).toBe(MEASURES.length);
  });

  it("refuses an inactive measure and an unknown measure as a guard", () => {
    expect(() => guardMeasure("Z2.linkEnds")).toThrow(/inactive.*link-ends/);
    expect(() => guardMeasure("route.level.link-ends")).toThrow(/inactive/);
    expect(() => guardMeasure("Z99")).toThrow(/not a measure/);
    expect(guardMeasure("R1.crossings")).toBe(measureByKey("R1.crossings"));
  });

  // One test for each input of the two families, so that each input has the time limit of a test for itself.
  it.each(screenInputs(small(2)))("marks each rule count of the curves, because it is 0 on each record of the built-in curves: $id", async (input) => {
    const { records } = await screen("curve", [], { set: small(2), inputs: [input] });
    expect(records.length).toBeGreaterThan(0);
    const names = MEASURES.filter((m) => m.name.startsWith("route.curve.rule."));
    expect(names.length).toBeGreaterThan(0);
    for (const m of names) {
      expect(new Set(records.map((r) => r.measures[m.name])), m.name).toEqual(new Set([0]));
      expect(m.inactive, m.name).toBeDefined();
    }
  });
});

describe("the count of the shared segments (B8)", () => {
  it("is absent for a result without a shared segment, so a base without one gives no ratio", async () => {
    const { records } = await screen("router", [], { set: small(1) });
    expect(records.some((r) => r.measures["route.bundle.run-edges.max"] === 0)).toBe(true);
    for (const r of records) {
      if (r.measures["route.bundle.run-edges.max"] === undefined) continue;
      if (r.measures["route.bundle.run-edges.max"] === 0) expect(r.measures["route.bundle.runs"], r.strategy).toBeUndefined();
      else expect(r.measures["route.bundle.runs"], r.strategy).toBeGreaterThan(0);
    }
  });
});

describe("the guard on the stretch q95 (B3)", () => {
  it("passes a small stretch where the baseline has exactly 1, and keeps the limit of a baseline above the floor", () => {
    expect(Q95_FLOOR).toBe(GAP_CAPS[0]);
    expect(passesQ95(1.08, 1)).toBe(true);
    expect(passesQ95(Q95_FLOOR, 1)).toBe(true);
    expect(passesQ95(1.12, 1)).toBe(false);
    expect(passesQ95(1.2, 1.2)).toBe(true);
    expect(passesQ95(1.3, 1.2)).toBe(false);
    // A floor of 1 gives the guard without a floor.
    expect(passesQ95(1.08, 1, 1)).toBe(false);
  });
});
