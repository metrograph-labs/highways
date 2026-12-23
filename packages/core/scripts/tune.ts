// The command line of the tuning harness: `node scripts/tune.ts --in <folder of sweep records> [--out <file>] [--step <step> --objective <id> --gap <units>]`.
// It reads each `*.json` of the folder, gives the best setting of each strategy under each objective, and writes `docs/research/tune/settings.json`.
// Make the records with `node scripts/sweep.ts --fit no`, or download the artifact `sweep` of the workflow `Sweep`. Two records of one step join by the strategy.
// The measures of the routes are deterministic, so a record of any machine is correct. The time is not in an objective.
// With `--step` and `--objective`, the script also prints the rank of the strategies of that step.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BASELINE_STRATEGIES, KEYED_STRATEGIES, STEP_DEFAULTS } from "../src/strategies/opt-in.ts";
import { listStrategies, type Step } from "../src/strategies/model.ts";
import { rankStep, settingsOf, TUNE_OBJECTIVES, TUNE_SCHEMA, TUNE_TARGETS, tuneStep, tuneText, type SettingRuns, type SweepPoint, type TuneRecord } from "./tune-rows.ts";

/** The committed record of the settings. */
export const TUNE_FILE = new URL("../../../docs/research/tune/settings.json", import.meta.url);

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

if (process.argv[1]?.endsWith("tune.ts")) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const folder = opt("--in");
  if (folder === undefined) throw new Error("Give the folder of the sweep records with --in.");
  const out = opt("--out") ?? TUNE_FILE;
  const files = readdirSync(folder).filter((f) => f.endsWith(".json")).sort();
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
  const joined = joinSweeps(files.map((f) => readFileSync(join(folder, f), "utf8")));
  const record: TuneRecord = {
    schema: TUNE_SCHEMA,
    core: version,
    steps: [...joined].sort(([a], [b]) => (a < b ? -1 : 1)).map(([step, strategies]) => tuneStep(step, strategies, referenceOf(step))),
  };
  if (typeof out === "string") mkdirSync(dirname(out), { recursive: true });
  else mkdirSync(new URL(".", out), { recursive: true });
  writeFileSync(out, tuneText(record));
  for (const s of record.steps) {
    const tuned = TUNE_OBJECTIVES.map((o) => `${o.id} ${s.strategies.filter((x) => x.best[o.id] !== 0).length}`).join(", ");
    console.log(`${s.step}: ${s.strategies.length} strategies on ${s.inputs} inputs. A setting beats the defaults: ${tuned}. No read: ${s.noRead.join(", ") || "none"}.`);
  }
  const step = record.steps.find((s) => s.step === opt("--step"));
  const objective = TUNE_OBJECTIVES.find((o) => o.id === (opt("--objective") ?? "ink"))!;
  const gap = opt("--gap") === undefined ? undefined : TUNE_TARGETS.find((t) => t === Number(opt("--gap")));
  if (step) for (const r of rankStep(step, objective, gap)) console.log(`${r.place}. ${r.name} ${JSON.stringify(r.options)}${r.through ? " (through a box)" : ""}`);
}
