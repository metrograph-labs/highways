// The command line of the tuning harness: `node scripts/tune.ts [--in <folder of sweep records> [--replace yes] [--core <version>]] [--step <step> --objective <id> --gap <units>] [--spec <file>] [--check <folder>]`.
// It reads the committed reads `docs/research/tune/reads.json`, gives the best setting of each strategy under each objective, and writes `docs/research/tune/settings.json`.
// With `--in`, each `*.json` of the folder goes into the reads first. The other settings and strategies stay. With `--replace yes`, a strategy of the folder loses its old settings.
// Make the records with `node scripts/sweep.ts --fit no`, or download the artifact `sweep` of the workflow `Sweep`. Two records of one step join by the strategy.
// The measures of the routes are deterministic, so a record of any machine is correct. The time is not in an objective.
// With `--step` and `--objective`, the script also prints the rank of the strategies of that step.
// With `--spec <file>`, the objective is a file of the format `layout-objective/1`. The contract checks the file first. The script tunes and ranks under it, and it writes no file, because no page offers that objective.
// With `--check <folder>`, the script compares the sweeps of the folder with the reads. It names each changed strategy, it writes no file, and its exit code is 1 when there is one.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BASELINE_STRATEGIES, KEYED_STRATEGIES, STEP_DEFAULTS } from "../src/strategies/opt-in.ts";
import { listStrategies, type Step } from "../src/strategies/model.ts";
import { parseObjective } from "./objective-file.ts";
import { changedReads, joinReads, parseReads, readsText, type StepReads } from "./tune-reads.ts";
import { rankStep, readObjective, settingsOf, TUNE_OBJECTIVES, TUNE_SCHEMA, TUNE_TARGETS, tuneStep, tuneText, type SettingRuns, type SweepPoint, type TuneObjective, type TuneRecord } from "./tune-rows.ts";

/** The committed record of the settings. */
export const TUNE_FILE = new URL("../../../docs/research/tune/settings.json", import.meta.url);

/** The committed reads: the input of the record. */
export const READS_FILE = new URL("../../../docs/research/tune/reads.json", import.meta.url);

/** The reference strategy of a step: its default. The step `highway` has no default, so its reference is `shared-ways`, the ways of the default router. */
export const referenceOf = (step: string): string => STEP_DEFAULTS[step as Step] ?? "shared-ways";

/** This function tells if a strategy of a step gets a rank. Such a strategy has a key, and it is not a baseline or a control. */
export const isRanked = (step: string, name: string): boolean => listStrategies(KEYED_STRATEGIES, step as Step).some((s) => s.name === name) && !BASELINE_STRATEGIES.some((s) => s.step === step && s.name === name);

/**
 * This function gives the settings of each step from the texts of the sweep records. Two records with one strategy of one step are an error.
 * A sweep of a step also reads the controls of the screens, for example `shared-ways-all`. No chooser offers a control, so the result leaves it out.
 */
export function joinSweeps(texts: readonly string[]): Map<string, Map<string, SettingRuns[]>> {
  const steps = new Map<string, Map<string, SettingRuns[]>>();
  for (const text of texts) {
    const { points } = JSON.parse(text) as { points: SweepPoint[] };
    const step = String(points[0]?.values["step"]);
    const strategies = steps.get(step) ?? steps.set(step, new Map()).get(step)!;
    for (const [name, settings] of settingsOf(points)) {
      if (!isRanked(step, name)) continue;
      if (strategies.has(name)) throw new Error(`Two records have the strategy ${step}/${name}.`);
      strategies.set(name, settings);
    }
  }
  return steps;
}

/** This function tunes each step of the reads. `core` is the version of the package that ran the sweeps. */
export const tuneReads = (reads: StepReads, core: string, objectives: readonly TuneObjective[] = TUNE_OBJECTIVES): TuneRecord => ({
  schema: TUNE_SCHEMA,
  core,
  steps: [...reads].sort(([a], [b]) => (a < b ? -1 : 1)).map(([step, strategies]) => tuneStep(step, strategies, referenceOf(step), objectives)),
});

if (process.argv[1]?.endsWith("tune.ts")) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  const old: StepReads = existsSync(READS_FILE) ? parseReads(readFileSync(READS_FILE, "utf8")) : new Map();
  const sweepsOf = (folder: string): StepReads => joinSweeps(readdirSync(folder).filter((f) => f.endsWith(".json")).sort().map((f) => readFileSync(join(folder, f), "utf8")));
  const checked = opt("--check");
  if (checked !== undefined) {
    const fresh = sweepsOf(checked);
    const changed = changedReads(old, fresh);
    for (const c of changed) console.log(`${c.step}/${c.name}: another ${c.measures.join(", ")} on ${c.boards.length} boards. Sweep it again, and join it with --replace yes.`);
    console.log(`${changed.length} of ${[...fresh.values()].reduce((n, s) => n + s.size, 0)} strategies changed after their sweep.`);
    process.exit(changed.length === 0 ? 0 : 1);
  }
  const folder = opt("--in");
  const reads = folder === undefined ? old : joinReads(old, sweepsOf(folder), opt("--replace") === "yes");
  const specFile = opt("--spec");
  const objectives = specFile === undefined ? TUNE_OBJECTIVES : [readObjective(parseObjective(readFileSync(specFile, "utf8")))];
  // The record keeps the version of its first sweeps: a join proves that a new sweep has the same numbers. After a new sweep of all the strategies, give the version with `--core`.
  const core = opt("--core") ?? (existsSync(TUNE_FILE) ? (JSON.parse(readFileSync(TUNE_FILE, "utf8")) as TuneRecord).core : version);
  const record = tuneReads(reads, core, objectives);
  if (specFile === undefined) {
    if (folder !== undefined) writeFileSync(READS_FILE, readsText(reads));
    writeFileSync(TUNE_FILE, tuneText(record));
  }
  for (const s of record.steps) {
    const tuned = objectives.map((o) => `${o.id} ${s.strategies.filter((x) => x.best[o.id] !== 0).length}`).join(", ");
    console.log(`${s.step}: ${s.strategies.length} strategies on ${s.inputs} inputs. A setting beats the defaults: ${tuned}. No read: ${s.noRead.join(", ") || "none"}.`);
  }
  const step = record.steps.find((s) => s.step === opt("--step"));
  const objective = objectives.find((o) => o.id === (opt("--objective") ?? objectives[0]!.id));
  if (objective === undefined) throw new Error(`There is no objective ${opt("--objective")}. The objectives are ${objectives.map((o) => o.id).join(", ")}.`);
  const gap = opt("--gap") === undefined ? undefined : TUNE_TARGETS.find((x) => x === Number(opt("--gap")));
  if (step) for (const r of rankStep(step, objective, gap)) console.log(`${r.place}. ${r.name} ${JSON.stringify(r.options)}${r.through ? " (through a box)" : ""}`);
}
