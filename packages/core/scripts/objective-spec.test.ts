import { describe, expect, it } from "vitest";
import { MEASURES } from "../src/bench/screen/measures.ts";
import { bandOfTolerance, GAP_MEASURE, gapSpec, OBJECTIVE_SCHEMA, SPEC_MEASURES, THROUGH_MEASURE, toleranceOfBand, TUNE_SPECS, type ObjectiveSpec } from "./objective-spec.ts";
import { ROUTE_MEASURES } from "./sweep-measures.ts";
import { bestKey, compareScores, readObjective, TUNE_OBJECTIVES, TUNE_TARGETS, type TuneScore } from "./tune-rows.ts";

const score = (ratios: Partial<TuneScore["ratios"]>): TuneScore => ({ ratios: { length: 0, crossings: 0, clearance: 0, bends: 0, ...ratios }, percents: { length: 0, crossings: 0, clearance: 0, bends: 0 }, gaps: [0, 0, 0], through: 0 });
const ink = TUNE_SPECS[0]!;
/** This function changes one tier of the first spec. */
const withTier = (at: number, tier: ObjectiveSpec["tiers"][number]): ObjectiveSpec => ({ ...ink, tiers: ink.tiers.map((t, i) => (i === at ? tier : t)) });

describe("the objectives as data", () => {
  it("name the measures of the screen, and each name has the same id in a sweep record", () => {
    for (const [name, id] of Object.entries({ ...SPEC_MEASURES, [THROUGH_MEASURE]: "through", [GAP_MEASURE]: "gap" })) {
      expect(ROUTE_MEASURES.find((m) => m.key === name)?.id, name).toBe(id);
      expect(Object.values(MEASURES).some((m) => m.name === name), name).toBe(true);
    }
  });

  it("are JSON of the format of the contract, with only the fields that the format has", () => {
    for (const spec of TUNE_SPECS) {
      expect(JSON.parse(JSON.stringify(spec))).toEqual(spec);
      expect(Object.keys(spec).sort()).toEqual(["id", "schema", "tiers"]);
      expect(spec.schema).toBe(OBJECTIVE_SCHEMA);
      for (const tier of spec.tiers) {
        expect(tier.terms.length).toBeGreaterThan(0);
        expect(Object.keys(tier).filter((k) => k !== "terms" && k !== "tolerance")).toEqual([]);
      }
    }
  });

  it("give each objective of the site", () => {
    expect(TUNE_OBJECTIVES.map((o) => o.spec)).toEqual(TUNE_SPECS);
    expect(TUNE_OBJECTIVES.map((o) => o.first)).toEqual(["length", "crossings", "clearance"]);
    for (const o of TUNE_OBJECTIVES) expect(o.label, o.id).not.toBe(o.id);
  });

  it("have a tolerance that is a band of 5% of the ratio", () => {
    for (const o of TUNE_OBJECTIVES) expect(o.band).toBe(0.05);
    for (const band of [0.01, 0.05, 0.2, 1]) expect(bandOfTolerance(toleranceOfBand(band))).toBeCloseTo(band, 8);
  });

  it("decide the order: another tolerance and another weight give another order", () => {
    const [short, calm] = [score({ length: Math.log(0.92) }), score({ crossings: Math.log(0.5), bends: Math.log(1.6) })];
    const order = (spec: ObjectiveSpec): number => Math.sign(compareScores(short, calm, readObjective(spec), 0));
    expect(order(ink)).toBe(-1);
    // A band of 50% holds the two lengths, so the crossings and the bends decide.
    const wide = { terms: ink.tiers[1]!.terms, tolerance: toleranceOfBand(0.5) };
    expect(order(withTier(1, wide))).toBe(1);
    const bends = { terms: [{ measure: "route.crossings" }, { measure: "route.bends", weight: 9 }] };
    expect(order({ ...ink, tiers: [ink.tiers[0]!, wide, bends] })).toBe(-1);
  });

  it("take a target gap as a term of the last tier, with the id of its best setting", () => {
    for (const o of TUNE_OBJECTIVES) for (const target of TUNE_TARGETS) {
      const spec = gapSpec(o.spec, target);
      expect(spec.id).toBe(bestKey(o, target));
      expect(spec.tiers.at(-1)!.terms.at(-1)).toEqual({ measure: GAP_MEASURE, target });
      expect(spec.tiers.slice(0, -1)).toEqual(o.spec.tiers.slice(0, -1));
    }
  });

  it.each([
    ["does not have three tiers", { ...ink, tiers: ink.tiers.slice(1) }],
    ["alone in its first tier", withTier(0, { terms: [{ measure: "route.bends" }] })],
    ["one measure with a tolerance", withTier(1, { terms: [{ measure: "route.ink" }] })],
    ["no sweep has that measure", withTier(2, { terms: [{ measure: "route.detour.q95" }] })],
    ["in two tiers", withTier(2, { terms: [{ measure: "route.ink" }] })],
    ["reads an interaction state", { ...ink, state: "highlight" }],
    ["reads an interaction state", withTier(2, { terms: [{ measure: "route.bends", state: "highlight" }] })],
    ["combines a tier by its worst term", withTier(2, { ...ink.tiers[2]!, combine: "worst" })],
    ["a tolerance out of its second tier", withTier(0, { ...ink.tiers[0]!, tolerance: 0.1 })],
    ["a tolerance out of its second tier", withTier(2, { ...ink.tiers[2]!, tolerance: 0.1 })],
    ["has the tolerance 0,", withTier(1, { ...ink.tiers[1]!, tolerance: 0 })],
    ["has the tolerance 0.5,", withTier(1, { ...ink.tiers[1]!, tolerance: 0.5 })],
    ["has a target", withTier(2, { terms: [{ measure: "route.bends", target: 2 }] })],
  ] as readonly (readonly [string, ObjectiveSpec])[])("refuses a spec that the harness cannot read: %s", (text, spec) => {
    expect(() => readObjective(spec)).toThrow(text);
  });
});
