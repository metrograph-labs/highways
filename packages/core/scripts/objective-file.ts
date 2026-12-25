// The reader of an objective from a file: the text of `tune.ts --spec <file>`.
// The contract decides if the data is a good objective, and `readObjective` of `tune-rows.ts` decides if the harness can read its form.
// The pages do not import this file, because they show only the specs of `objective-spec.ts`. So the registry adds no byte to a page.
import { measureEntry, objectiveProblems, type MeasureEntry, type Objective } from "@mark1russell7/layout-contract";
import { MEASURES } from "../src/bench/screen/measures.ts";
import { GAP_MEASURE, SPEC_MEASURES, THROUGH_MEASURE } from "./objective-spec.ts";

const NAMES: ReadonlySet<string> = new Set([...Object.keys(SPEC_MEASURES), THROUGH_MEASURE, GAP_MEASURE]);

/** The measures that a sweep has, as entries of the measure registry of the contract. The unit, the direction and the range come from `MEASURES` of the screen. */
export const TUNE_REGISTRY: readonly MeasureEntry[] = Object.freeze(
  Object.values(MEASURES)
    .filter((m) => NAMES.has(m.name))
    .map((m) => measureEntry({ id: m.name, unit: m.unit, direction: m.better, min: m.min, max: m.max }, { source: "@mark1russell7/highways" })),
);

/** This function reads an objective from a JSON text. A text that is not a good objective of `layout-objective/1` gives a `RangeError` with each fault. */
export function parseObjective(text: string): Objective {
  const value = JSON.parse(text) as Objective | null;
  const problems = value === null || typeof value !== "object" ? ["the text is not an object"] : objectiveProblems(value, TUNE_REGISTRY);
  if (problems.length > 0) throw new RangeError(`The objective is not good: ${problems.join("; ")}.`);
  return value!;
}
