// The plan of the drawn sweeps (SPACE-INPUTS). This file reads no file, so its test gives it the records.
// Each committed record `<step>-screen-v1<part>.json` needs a twin `<step>-drawn<part>.json` with the same strategies on drawn inputs.
// One dispatch of the workflow `Sweep` with the input `plan` gives one job for each twin that does not exist.
import { parseResponseRecord } from "@mark1russell7/rigor-statistics";
import { FAMILY_DIMENSION } from "./sweep-inputs.ts";

/** The drawn inputs of each family in a drawn record. With 2 families, a record has 20 inputs and its models have 10 folds. */
export const PLAN_DRAW = 10;

/** The families of a drawn record. A record from before SPACE-INPUTS does not name its families, and each one has these two. */
export const PLAN_FAMILIES: readonly string[] = ["tiny-uniform", "small-clustered"];

/**
 * The families of a step whose drawn inputs of {@link PLAN_FAMILIES} do not run.
 * A room rule opens each gap by its lanes. So the drawn board of `small-clustered` with 959 edges becomes 300,000 px wide.
 * Before the limit of the lattice (LATTICE-LIMIT), its corner graph had 3 million free points, and the sweep did not fit in memory.
 * The committed record has `hub-chain`, so the plan keeps that family. A drawn board of `hub-chain` has fewer than 1,000 points.
 */
export const STEP_FAMILIES: Readonly<Record<string, readonly string[]>> = { room: ["tiny-uniform", "hub-chain"] };

/** One job of the plan: the arguments of `sweep.ts` and the name of its record. */
export interface SweepCell {
  readonly record: string;
  readonly step: string;
  readonly strategies: string;
  readonly families: string;
  readonly draw: string;
}

/** This function gives the name of the drawn twin of a screen record, or `undefined` for a record with no twin, for example a sample. */
export function drawnName(screenRecord: string): string | undefined {
  const m = /^([a-z]+)-screen-v1(-part-\d+)?\.json$/.exec(screenRecord);
  return m === null ? undefined : `${m[1]}-drawn${m[2] ?? ""}.json`;
}

/** This function gives the levels of a categorical dimension of a record. A record with no such dimension gives an empty list. */
function levels(record: unknown, id: string): readonly string[] {
  const dimensions = (record as { readonly dimensions?: readonly { readonly id: string; readonly levels?: readonly string[] }[] }).dimensions ?? [];
  return dimensions.find((d) => d.id === id)?.levels ?? [];
}

/**
 * This function gives the job of each drawn record that does not exist, in the order of the names.
 *
 * @param records - Each committed record by its file name.
 * @throws Error when a screen record does not name one step and its strategies.
 */
export function missingDrawn(records: ReadonlyMap<string, unknown>): SweepCell[] {
  const cells: SweepCell[] = [];
  for (const name of [...records.keys()].sort()) {
    const twin = drawnName(name);
    if (twin === undefined || records.has(twin)) continue;
    const [step, ...more] = levels(records.get(name), "step");
    const strategies = levels(records.get(name), "strategy");
    if (step === undefined || more.length > 0 || strategies.length === 0) throw new Error(`The record ${name} does not name one step and its strategies.`);
    cells.push({ record: twin, step, strategies: strategies.join(","), families: (STEP_FAMILIES[step] ?? PLAN_FAMILIES).join(","), draw: String(PLAN_DRAW) });
  }
  return cells;
}

/**
 * This function examines a drawn record before it lands. It gives each fault as one sentence, and an empty list for a good record.
 *
 * @param cell - The job of the plan that made the record.
 * @param record - The parsed JSON of the record.
 */
export function drawnFaults(cell: SweepCell, record: unknown): string[] {
  // A sweep writes its points before the fit, so a fit that fails leaves a record with no model. The parser refuses it.
  const parsed = parseResponseRecord(record);
  if (!parsed.ok) return [`${cell.record} is not a record of the form response-records/1: ${parsed.faults[0]?.path} ${parsed.faults[0]?.message}`];
  const faults: string[] = [];
  const same = (id: string, want: string): void => {
    const got = levels(record, id).join(",");
    if (got !== want) faults.push(`${cell.record} has the ${id} "${got}", and the plan has "${want}".`);
  };
  same("step", cell.step);
  same("strategy", cell.strategies);
  same(FAMILY_DIMENSION, cell.families);
  const inputs = new Set(parsed.record.points.map((p) => p.group)).size;
  const want = Number(cell.draw) * cell.families.split(",").length;
  if (inputs !== want) faults.push(`${cell.record} has ${inputs} inputs, and the plan has ${want}.`);
  return faults;
}

/** This function gives the row of a drawn record for the table of `docs/research/sweeps/README.md`. A record with no run comes from a local machine. */
export function drawnRow(cell: SweepCell, record: unknown, run?: string): string {
  const points = (record as { readonly points: readonly { readonly group?: string }[] }).points;
  const inputs = new Set(points.map((p) => p.group)).size;
  const dimensions = (record as { readonly dimensions: readonly { readonly id: string }[] }).dimensions.filter((d) => d.id.startsWith("input:")).length;
  const source = run === undefined ? "local" : `[${run}](https://github.com/metrograph-labs/highways/actions/runs/${run})`;
  // Each setting has one point on each input.
  return `| \`${cell.record}\` | ${points.length / inputs} | ${points.length} | ${dimensions} | ${source} |`;
}
