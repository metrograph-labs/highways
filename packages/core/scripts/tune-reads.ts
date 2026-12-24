// The committed reads of the tuning harness: the measures of each setting on each board, from the sweep records.
// A sweep record has 16 measures and the dimensions of each point, so the records of all the strategies have 30 MB. The harness reads 6 measures.
// The file `docs/research/tune/reads.json` keeps those numbers. Thus `tune.ts` makes its result again with no sweep, also under a new objective.
import { type SettingRuns } from "./tune-rows.ts";

/** The format of the reads. */
export const READS_SCHEMA = "tune-reads/1";

/** The measures of a read, in the order of a row. The value `null` tells that the run gave no value. */
export const READ_MEASURES = ["length", "crossings", "clearance", "bends", "gap", "through"] as const;

/** The settings of each strategy of each step. */
export type StepReads = ReadonlyMap<string, ReadonlyMap<string, readonly SettingRuns[]>>;

type Row = readonly (number | null)[];
type SettingRow = readonly [options: Readonly<Record<string, number>>, ...rows: Row[]];

interface ReadsFile {
  readonly schema: string;
  readonly measures: readonly string[];
  readonly steps: readonly { readonly step: string; readonly boards: readonly string[]; readonly strategies: Readonly<Record<string, readonly SettingRow[]>> }[];
}

const byName = ([a]: readonly [string, unknown], [b]: readonly [string, unknown]): number => (a < b ? -1 : 1);

/** This function gives the text of the reads: one setting on each line. Each strategy of a step must have the same boards. */
export function readsText(steps: StepReads): string {
  const stepText = ([step, strategies]: readonly [string, ReadonlyMap<string, readonly SettingRuns[]>]): string => {
    const boards = [...new Set([...strategies.values()].flatMap((settings) => settings.flatMap((s) => [...s.runs.keys()])))].sort();
    const settingText = (name: string, s: SettingRuns): string => {
      if (s.runs.size !== boards.length) throw new Error(`The sweep of ${step}/${name} has ${s.runs.size} of the ${boards.length} boards of its step.`);
      return `        ${JSON.stringify([s.options, ...boards.map((b) => READ_MEASURES.map((m) => s.runs.get(b)![m] ?? null))])}`;
    };
    const lines = [...strategies].sort(byName).map(([name, settings]) => `      ${JSON.stringify(name)}: [\n${settings.map((s) => settingText(name, s)).join(",\n")}\n      ]`);
    return `    {"step": ${JSON.stringify(step)}, "boards": ${JSON.stringify(boards)}, "strategies": {\n${lines.join(",\n")}\n    }}`;
  };
  return `{\n  "schema": ${JSON.stringify(READS_SCHEMA)},\n  "measures": ${JSON.stringify(READ_MEASURES)},\n  "steps": [\n${[...steps].sort(byName).map(stepText).join(",\n")}\n  ]\n}\n`;
}

/** This function reads the text of the reads. It throws an error for another format or for other measures. */
export function parseReads(text: string): Map<string, Map<string, SettingRuns[]>> {
  const value = JSON.parse(text) as ReadsFile;
  if (value.schema !== READS_SCHEMA || JSON.stringify(value.measures) !== JSON.stringify(READ_MEASURES)) throw new Error(`The reads do not have the format ${READS_SCHEMA}.`);
  const runsOf = (boards: readonly string[], rows: readonly Row[]): SettingRuns["runs"] => new Map(boards.map((b, i) => [b, Object.fromEntries(READ_MEASURES.map((m, k) => [m, rows[i]![k] ?? null]))]));
  return new Map(value.steps.map((s) => [s.step, new Map(Object.entries(s.strategies).map(([name, rows]) => [name, rows.map(([options, ...values]) => ({ options, runs: runsOf(s.boards, values) }))]))]));
}

/** The text of the options of a setting, for a compare of two reads. */
const optionsKey = (s: SettingRuns): string => JSON.stringify(Object.entries(s.options).sort(byName));

/** One strategy whose new sweep gives another number than the reads. */
export interface ChangedRead {
  readonly step: string;
  readonly name: string;
  /** The measures with another number, in the order of `READ_MEASURES`. */
  readonly measures: readonly string[];
  /** The boards with another number. */
  readonly boards: readonly string[];
}

/** This function gives the measures and the boards where a new read of a setting has another number than the old read. A board that the old read does not have gives nothing. */
function changesOf(old: SettingRuns, fresh: SettingRuns): { readonly measure: string; readonly board: string }[] {
  return [...fresh.runs].flatMap(([board, values]) => {
    const before = old.runs.get(board);
    return before === undefined ? [] : READ_MEASURES.filter((m) => (values[m] ?? null) !== (before[m] ?? null)).map((measure) => ({ measure, board }));
  });
}

/**
 * This function names each strategy of a new sweep that has another number for a setting that the reads have.
 * The measures are deterministic, so the code of the strategy or of a measure changed after the sweep of the reads. A sweep at the defaults alone is sufficient for this check.
 */
export function changedReads(reads: StepReads, fresh: StepReads): ChangedRead[] {
  return [...fresh].flatMap(([step, strategies]) =>
    [...strategies].flatMap(([name, settings]) => {
      const known = new Map((reads.get(step)?.get(name) ?? []).map((s) => [optionsKey(s), s]));
      const changes = settings.flatMap((s) => {
        const old = known.get(optionsKey(s));
        return old === undefined ? [] : changesOf(old, s);
      });
      const measures = READ_MEASURES.filter((m) => changes.some((c) => c.measure === m));
      return changes.length === 0 ? [] : [{ step, name, measures, boards: [...new Set(changes.map((c) => c.board))].sort() }];
    }),
  );
}

/**
 * This function puts new sweeps into the reads. A setting of a new sweep goes to its strategy, and the other settings and strategies stay.
 * So a sweep of one strategy does not need the sweeps of all the others.
 *
 * It throws an error for other boards, and for another number of a setting that the reads have.
 * The measures are deterministic, so another number tells that the strategy changed. `replace` then takes all the settings of the new sweep in place of the old ones.
 */
export function joinReads(reads: StepReads, fresh: StepReads, replace = false): Map<string, Map<string, readonly SettingRuns[]>> {
  const out = new Map([...reads].map(([step, strategies]) => [step, new Map(strategies)]));
  for (const [step, strategies] of fresh) {
    const own = out.get(step) ?? out.set(step, new Map()).get(step)!;
    const boards = [...(own.values().next().value?.[0]?.runs.keys() ?? [])].sort().join(" ");
    for (const [name, settings] of strategies) {
      for (const s of settings) if (boards !== "" && [...s.runs.keys()].sort().join(" ") !== boards) throw new Error(`The new sweep of ${step}/${name} does not have the boards of its step.`);
      const before = replace ? [] : (own.get(name) ?? []);
      const known = new Map(before.map((s) => [optionsKey(s), s]));
      const added = settings.filter((s) => {
        const old = known.get(optionsKey(s));
        if (old === undefined) return true;
        const [change] = changesOf(old, s);
        if (change) throw new Error(`The new sweep of ${step}/${name} has another ${change.measure} for ${JSON.stringify(s.options)} on ${change.board}. The strategy changed, so sweep all its settings and use --replace yes.`);
        return false;
      });
      own.set(name, [...before, ...added]);
    }
  }
  return out;
}
