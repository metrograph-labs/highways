// The objectives of the tuning harness as data: the format `layout-objective/1` of `@mark1russell7/layout-contract` (`docs/OBJECTIVE.md` of that repository).
// A page or a bench that reads the format can use them with no change. This file reads no file and no strategy.
//
// The schema and the types come from the contract. `objective-file.ts` reads an objective from a file with the check of the contract.
import { OBJECTIVE_SCHEMA, type Objective } from "@mark1russell7/layout-contract";

export { OBJECTIVE_SCHEMA };

/** An objective of the contract. This package has another `Objective` (`src/bench/measures/pareto.ts`), so the harness uses this name. */
export type ObjectiveSpec = Objective;

/** A measure of a sweep that an objective reads as a ratio to the reference. */
export type TuneMeasure = "length" | "crossings" | "clearance" | "bends";

/** The id in a sweep record of each measure of a spec. A test compares the two names with the table `ROUTE_MEASURES`. */
export const SPEC_MEASURES: Readonly<Record<string, TuneMeasure>> = Object.freeze({
  "route.ink": "length",
  "route.crossings": "crossings",
  "route.clearance.tight": "clearance",
  "route.bends": "bends",
});

/** The measure of the first tier: a route through a box is short, so no gain of another measure pays for it. */
export const THROUGH_MEASURE = "route.through";

/** The measure that a target gap reads. */
export const GAP_MEASURE = "route.balance.gap";

/**
 * This function gives the band of a ratio for a tolerance of the loss.
 * The loss of a ratio `r` to the reference is `r / (1 + r)`: the rule `scale` of the contract with the reference as its half. So the reference has the loss 0.5.
 * A tolerance `t` then holds the ratios from 1 to `(0.5 + t) / (0.5 - t)`.
 */
export const bandOfTolerance = (tolerance: number): number => Number(((0.5 + tolerance) / (0.5 - tolerance) - 1).toFixed(9));

/** This function gives the tolerance of a band. It is the inverse of `bandOfTolerance`. */
export const toleranceOfBand = (band: number): number => band / (2 * (2 + band));

/** This function gives the spec that puts one measure first, with a band of 5%. Each other measure has the weight 1 in the last tier. */
const firstOf = (id: string, measure: string): ObjectiveSpec => ({
  schema: OBJECTIVE_SCHEMA,
  id,
  tiers: [
    { terms: [{ measure: THROUGH_MEASURE }] },
    { terms: [{ measure }], tolerance: toleranceOfBand(0.05) },
    { terms: Object.keys(SPEC_MEASURES).filter((m) => m !== measure).map((m) => ({ measure: m })) },
  ],
});

/** The specs of the objectives that the site offers. */
export const TUNE_SPECS: readonly ObjectiveSpec[] = Object.freeze([firstOf("ink", "route.ink"), firstOf("crossings", "route.crossings"), firstOf("clearance", "route.clearance.tight")]);

/** This function adds a target gap to the last tier of a spec, with the weight 1. The id then has the target, for example `ink/8`. */
export function gapSpec(spec: ObjectiveSpec, target: number): ObjectiveSpec {
  const last = spec.tiers.length - 1;
  return { ...spec, id: `${spec.id}/${target}`, tiers: spec.tiers.map((tier, i) => (i === last ? { ...tier, terms: [...tier.terms, { measure: GAP_MEASURE, target }] } : tier)) };
}
