// The rules of the tuning harness: the best setting of each strategy under an objective, from the points of the sweep records.
// This file reads no file and no strategy, so the site ranks its cards with the same rules. The script `tune.ts` reads the records and writes the result.
//
// An objective puts one measure first. Two settings are equal on that measure when their ratios to the reference are in one band of 5%.
// Then the other measures decide, each with its weight. So "ink first" means that no gain of crossings pays for a clear loss of ink.
// A weighted sum of all the measures does not have this property: a ratio of crossings moves much more than a ratio of ink.
//
// The objectives are data of the format `layout-objective/1` of `@mark1russell7/layout-contract` (`objective-spec.ts`). This file reads them, and it has no objective of its own.
import { paretoFront, type Objective } from "../src/bench/measures/pareto.ts";
import { bandOfTolerance, SPEC_MEASURES, THROUGH_MEASURE, TUNE_SPECS, type ObjectiveSpec, type TuneMeasure } from "./objective-spec.ts";

export { gapSpec, OBJECTIVE_SCHEMA, TUNE_SPECS, type ObjectiveSpec, type TuneMeasure } from "./objective-spec.ts";

/** The format of the committed record of the settings. */
export const TUNE_SCHEMA = "tune-record/1";

/** The measures that an objective reads, by their id in a sweep record. Lower is better for each. */
export const TUNE_MEASURES: readonly TuneMeasure[] = Object.freeze(["length", "crossings", "clearance", "bends"]);

/**
 * The value that the ratio of a measure adds to both sides: `(x + offset) / (reference + offset)`.
 * A count and a share can be 0, and a ratio to 0 has no value. The offset of a count is 1. The offset of the clearance is 1% of the ink.
 */
export const RATIO_OFFSETS: Readonly<Record<TuneMeasure, number>> = Object.freeze({ length: 0, crossings: 1, clearance: 0.01, bends: 1 });

/** One objective as the harness reads it: the measure that comes first, its band, and the weights of the measures that decide inside one band. */
export interface TuneObjective {
  readonly id: string;
  readonly label: string;
  /** The spec that gives the other fields. */
  readonly spec: ObjectiveSpec;
  readonly first: TuneMeasure;
  /** The width of the band in which two ratios of the first measure are equal, for example 0.05 for 5%. */
  readonly band: number;
  readonly weights: Readonly<Partial<Record<TuneMeasure, number>>>;
}

/**
 * This function reads a spec of the format `layout-objective/1` for the harness. The harness needs this form:
 *
 * 1. a tier with only the routes through a box,
 * 2. a tier with one measure and a tolerance,
 * 3. a tier with other measures and their weights.
 *
 * A spec with another form gives an error, and so does a measure that no sweep has. So no part of a spec is without effect.
 * The harness has no interaction states and no worst term, so a spec that asks for one of them gives an error too.
 * A target gap is not a part of the spec here: a caller gives it to `compareScores`, and `gapSpec` puts it into the data.
 */
export function readObjective(spec: ObjectiveSpec, label: string = spec.id): TuneObjective {
  const fail = (text: string): never => {
    throw new Error(`The objective ${spec.id} ${text}.`);
  };
  const [guard, head, rest, ...more] = spec.tiers;
  if (guard === undefined || head === undefined || rest === undefined || more.length > 0) return fail("does not have three tiers");
  if (guard.terms.length !== 1 || guard.terms[0]!.measure !== THROUGH_MEASURE) return fail(`does not have ${THROUGH_MEASURE} alone in its first tier`);
  if (head.terms.length !== 1 || head.tolerance === undefined) return fail("does not have one measure with a tolerance in its second tier");
  const idOf = (measure: string): TuneMeasure => SPEC_MEASURES[measure] ?? fail(`reads ${measure}, and no sweep has that measure`);
  for (const t of [...guard.terms, ...head.terms, ...rest.terms]) if (t.target !== undefined) return fail(`has a target for ${t.measure}`);
  if (spec.state !== undefined || spec.tiers.some((tier) => tier.terms.some((t) => t.state !== undefined))) return fail("reads an interaction state, and no sweep has one");
  if (spec.tiers.some((tier) => tier.combine === "worst")) return fail("combines a tier by its worst term, and the harness reads only the mean");
  if (guard.tolerance !== undefined || rest.tolerance !== undefined) return fail("has a tolerance out of its second tier");
  // The reference has the loss 0.5, so a tolerance of 0.5 holds each ratio, and a tolerance of 0 holds none.
  if (!(head.tolerance > 0 && head.tolerance < 0.5)) return fail(`has the tolerance ${head.tolerance}, and it must be above 0 and below 0.5`);
  const first = idOf(head.terms[0]!.measure);
  const weights = Object.fromEntries(rest.terms.map((t) => [idOf(t.measure), t.weight ?? 1])) as TuneObjective["weights"];
  if (first in weights) return fail(`reads ${head.terms[0]!.measure} in two tiers`);
  return { id: spec.id, label, spec, first, band: bandOfTolerance(head.tolerance), weights };
}

/** The label of each objective on the pages. */
const LABELS: Readonly<Record<string, string>> = { ink: "Least ink first", crossings: "Fewest crossings first", clearance: "Most room around the boxes first" };

/** The objectives that the site offers. */
export const TUNE_OBJECTIVES: readonly TuneObjective[] = Object.freeze(TUNE_SPECS.map((spec) => readObjective(spec, LABELS[spec.id])));

/** The target gaps between two parallel routes, in units of the board. Without a target, the gap does not count. */
export const TUNE_TARGETS: readonly number[] = Object.freeze([4, 8, 16]);

/** The least gap that the penalty reads. Two routes on one line have the gap 0, and the logarithm of 0 has no value. */
export const GAP_FLOOR = 0.5;

/**
 * This function gives the penalty of a gap against a target: the size of the logarithm of their ratio.
 * Half of the target and two times the target have the same penalty. A board with no parallel routes has no gap, so it has no penalty.
 */
export function gapPenalty(gap: number | null, target: number): number {
  return gap === null ? 0 : Math.abs(Math.log(Math.max(gap, GAP_FLOOR) / target));
}

/** One value of a measure on one input. The value `null` tells that the run gave no value. */
type InputValues = Readonly<Record<string, number | null>>;

/** The runs of one setting: the options that differ from the defaults, and the measures of each input. */
export interface SettingRuns {
  readonly options: Readonly<Record<string, number>>;
  readonly runs: ReadonlyMap<string, InputValues>;
}

/** A point of a sweep record, with the fields that this file reads. */
export interface SweepPoint {
  readonly id: string;
  readonly values: Readonly<Record<string, number | string | null>>;
  readonly measures: Readonly<Record<string, number | null>>;
  readonly group?: string;
}

/**
 * This function gives the settings of each strategy of a sweep record, by the name of the strategy. The first setting of a strategy is its defaults.
 * The id of a point is `<strategy>/<defaults or option=value,...>/<input>`.
 */
export function settingsOf(points: readonly SweepPoint[]): Map<string, SettingRuns[]> {
  const byName = new Map<string, Map<string, { options: Record<string, number>; runs: Map<string, InputValues> }>>();
  for (const p of points) {
    const [name, text] = p.id.split("/", 2) as [string, string];
    if (p.group === undefined || p.values["strategy"] !== name) throw new Error(`The point ${p.id} has no input, or its id does not have its strategy.`);
    const settings = byName.get(name) ?? byName.set(name, new Map()).get(name)!;
    let setting = settings.get(text);
    if (setting === undefined) {
      const options = text === "defaults" ? {} : Object.fromEntries(text.split(",").map((t) => [t.slice(0, t.indexOf("=")), Number(t.slice(t.indexOf("=") + 1))]));
      settings.set(text, (setting = { options, runs: new Map() }));
    }
    setting.runs.set(p.group, p.measures);
  }
  return new Map([...byName].map(([name, settings]) => [name, [...settings.values()].sort((a, b) => Object.keys(a.options).length - Object.keys(b.options).length)]));
}

/** The numbers of one setting over a set of inputs. */
export interface TuneScore {
  /** The mean logarithm of the ratio to the reference strategy at its defaults, on the same input. A value below 0 is better than the reference. */
  readonly ratios: Readonly<Record<TuneMeasure, number>>;
  /** Each ratio as a change in whole percent, from `percentOf`. A page shows this number, so it calculates no exponent. */
  readonly percents: Readonly<Record<TuneMeasure, number>>;
  /** The mean penalty of the gap for each target of `TUNE_TARGETS`, in their order. */
  readonly gaps: readonly number[];
  /** The mean count of routes through a box. */
  readonly through: number;
}

/** This function rounds a value to 4 decimals, so a record is small and two runs on two machines give the same text. */
const round = (x: number): number => Number(x.toFixed(4)) + 0;

/** This function gives the logarithm of a ratio as a change in whole percent, for example 12 for the ratio 1.12. */
export const percentOf = (log: number): number => Math.round((Math.exp(log) - 1) * 100) + 0;

/**
 * This function gives the numbers of a setting over the inputs, against the runs of the reference strategy at its defaults.
 * It gives `undefined` when an input has no value of a measure, because a mean over fewer inputs does not compare with the others.
 */
export function scoreOf(runs: SettingRuns["runs"], reference: SettingRuns["runs"], inputs: readonly string[]): TuneScore | undefined {
  if (inputs.length === 0) return undefined;
  const sums: Record<TuneMeasure, number> = { length: 0, crossings: 0, clearance: 0, bends: 0 };
  const gaps = TUNE_TARGETS.map(() => 0);
  let through = 0;
  for (const input of inputs) {
    const own = runs.get(input);
    const base = reference.get(input);
    for (const m of TUNE_MEASURES) {
      const x = own?.[m];
      const r = base?.[m];
      if (typeof x !== "number" || typeof r !== "number" || r + RATIO_OFFSETS[m] <= 0 || x + RATIO_OFFSETS[m] <= 0) return undefined;
      sums[m] += Math.log((x + RATIO_OFFSETS[m]) / (r + RATIO_OFFSETS[m]));
    }
    const count = own?.["through"];
    if (typeof count !== "number") return undefined;
    through += count;
    TUNE_TARGETS.forEach((target, i) => (gaps[i]! += gapPenalty(own?.["gap"] ?? null, target)));
  }
  const n = inputs.length;
  const ratios = Object.fromEntries(TUNE_MEASURES.map((m) => [m, round(sums[m] / n)])) as Record<TuneMeasure, number>;
  return {
    ratios,
    percents: Object.fromEntries(TUNE_MEASURES.map((m) => [m, percentOf(ratios[m])])) as Record<TuneMeasure, number>,
    gaps: gaps.map((g) => round(g / n)),
    through: round(through / n),
  };
}

/** This function gives the band of the first measure. Band 0 holds a ratio within half a band of the reference, and each band more adds one. */
export const bandOf = (score: TuneScore, objective: TuneObjective): number => Math.round(score.ratios[objective.first] / Math.log(1 + objective.band)) + 0;

/** This function gives the weighted mean of the logarithms of the other measures. With a target, it adds the penalty of the gap. */
export function restOf(score: TuneScore, objective: TuneObjective, target?: number): number {
  let sum = 0;
  let weight = 0;
  for (const m of TUNE_MEASURES) {
    const w = m === objective.first ? 0 : (objective.weights[m] ?? 0);
    sum += w * score.ratios[m];
    weight += w;
  }
  if (target !== undefined) {
    const i = TUNE_TARGETS.indexOf(target);
    if (i < 0) throw new Error(`There is no target gap ${target}. The targets are ${TUNE_TARGETS.join(", ")}.`);
    sum += score.gaps[i]!;
    weight += 1;
  }
  return weight === 0 ? 0 : sum / weight;
}

/**
 * This function compares two scores under an objective. A negative value puts `a` first.
 * A route through a box is short and has few crossings. So a setting with more of them than `throughLimit` comes after each setting that keeps the limit.
 */
export function compareScores(a: TuneScore, b: TuneScore, objective: TuneObjective, throughLimit: number, target?: number): number {
  const over = (s: TuneScore): number => (s.through > throughLimit ? 1 : 0);
  return (
    over(a) - over(b) || bandOf(a, objective) - bandOf(b, objective) || restOf(a, objective, target) - restOf(b, objective, target) || a.ratios[objective.first] - b.ratios[objective.first]
  );
}

/** One setting of a record. */
export interface TunedSetting extends TuneScore {
  readonly options: Readonly<Record<string, number>>;
}

/** One strategy of a record. */
export interface TunedStrategy {
  readonly name: string;
  /** Each setting with a full read. The first one is the defaults. */
  readonly settings: readonly TunedSetting[];
  /** The indexes of the settings that no other setting of this strategy dominates, on the measures and on the routes through a box. */
  readonly front: readonly number[];
  /** The index of the best setting for each key of `bestKey`. The value 0 tells that no setting beats the defaults on the inputs that did not choose it. */
  readonly best: Readonly<Record<string, number>>;
}

/** One step of a record. */
export interface TunedStep {
  readonly step: string;
  /** The strategy whose defaults give the ratio 1. */
  readonly reference: string;
  readonly inputs: number;
  readonly strategies: readonly TunedStrategy[];
  /** Each strategy with no full read at its defaults. */
  readonly noRead: readonly string[];
}

/** The committed record: the settings of each strategy, with the best one for each objective. */
export interface TuneRecord {
  readonly schema: typeof TUNE_SCHEMA;
  /** The version of the package that ran the sweeps. */
  readonly core: string;
  readonly steps: readonly TunedStep[];
}

/** This function gives the key of an objective with a target gap in the field `best`, for example `ink` or `ink/8`. */
export const bestKey = (objective: Pick<TuneObjective, "id">, target?: number): string => (target === undefined ? objective.id : `${objective.id}/${target}`);

const FRONT_OBJECTIVES: readonly Objective[] = [...TUNE_MEASURES, "through"].map((key) => ({ key, better: "min" }));

/** This function gives the least index of the best score of a list. */
function firstOf(scores: readonly (TuneScore | undefined)[], objective: TuneObjective, limit: number, target?: number): number {
  let best = -1;
  scores.forEach((s, i) => {
    if (s !== undefined && (best < 0 || compareScores(s, scores[best]!, objective, limit, target) < 0)) best = i;
  });
  return best;
}

/**
 * This function tunes the strategies of one step.
 * One half of the inputs chooses the best setting. The setting stays only when it also beats the defaults on the other half, so chance alone gives no setting.
 * When a setting of two options does not stay, the best setting of one option gets the same check. So a sweep of the pairs does not take away a setting that stays.
 * The numbers of the result come from all the inputs.
 *
 * @param step - The step of the strategies.
 * @param strategies - The settings of each strategy, from `settingsOf`.
 * @param reference - The name of the strategy whose defaults give the ratio 1.
 * @param objectives - The objectives. The default is `TUNE_OBJECTIVES`.
 */
export function tuneStep(step: string, strategies: ReadonlyMap<string, readonly SettingRuns[]>, reference: string, objectives: readonly TuneObjective[] = TUNE_OBJECTIVES): TunedStep {
  const base = strategies.get(reference)?.[0];
  if (base === undefined || Object.keys(base.options).length > 0) throw new Error(`The records of the step ${step} have no run of the reference ${reference} at its defaults.`);
  const inputs = [...base.runs.keys()].sort();
  const choose = inputs.filter((_, i) => i % 2 === 0);
  const hold = inputs.filter((_, i) => i % 2 === 1);
  const limit = (over: readonly string[]): number => scoreOf(base.runs, base.runs, over)?.through ?? 0;
  const out: TunedStrategy[] = [];
  const noRead: string[] = [];
  for (const [name, all] of [...strategies].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const read = all.flatMap((s) => {
      const score = scoreOf(s.runs, base.runs, inputs);
      return score === undefined ? [] : [{ setting: { options: s.options, ...score }, choose: scoreOf(s.runs, base.runs, choose), hold: scoreOf(s.runs, base.runs, hold) }];
    });
    if (read.length === 0 || Object.keys(read[0]!.setting.options).length > 0) {
      noRead.push(name);
      continue;
    }
    const settings = read.map((r) => r.setting);
    const best: Record<string, number> = {};
    for (const objective of objectives)
      for (const target of [undefined, ...TUNE_TARGETS]) {
        const stays = (i: number): boolean => {
          const [own, defaults] = [read[i]?.hold, read[0]!.hold];
          return own !== undefined && defaults !== undefined && compareScores(own, defaults, objective, limit(hold), target) < 0;
        };
        const winners = [2, 1].map((most) => firstOf(read.map((r) => (Object.keys(r.setting.options).length <= most ? r.choose : undefined)), objective, limit(choose), target));
        best[bestKey(objective, target)] = winners.find(stays) ?? 0;
      }
    const front = new Set(paretoFront(settings, (s) => ({ ...s.ratios, through: s.through }), FRONT_OBJECTIVES));
    out.push({ name, settings, front: settings.flatMap((s, i) => (front.has(s) ? [i] : [])), best });
  }
  return { step, reference, inputs: inputs.length, strategies: out, noRead };
}

/** One strategy in the order of an objective. */
export interface RankedStrategy {
  readonly name: string;
  /** The place, from 1. */
  readonly place: number;
  /** The best setting of the strategy under the objective. An empty object is its defaults. */
  readonly options: Readonly<Record<string, number>>;
  readonly score: TuneScore;
  /** This value is `true` when more routes go through a box than with the reference. Such a strategy comes last. */
  readonly through: boolean;
}

/** This function ranks the strategies of a step, each one at its best setting under the objective. Two equal strategies keep the order of their names. */
export function rankStep(step: TunedStep, objective: TuneObjective, target?: number): RankedStrategy[] {
  const limit = step.strategies.find((s) => s.name === step.reference)?.settings[0]?.through ?? 0;
  return step.strategies
    .map((s) => ({ name: s.name, setting: s.settings[s.best[bestKey(objective, target)] ?? 0]! }))
    .sort((a, b) => compareScores(a.setting, b.setting, objective, limit, target) || (a.name < b.name ? -1 : 1))
    .map(({ name, setting: { options, ...score } }, i) => ({ name, place: i + 1, options, score, through: score.through > limit }));
}

/** This function gives the text of a record: one setting on each line, so a diff shows each change. */
export function tuneText(record: TuneRecord): string {
  const strategy = (s: TunedStrategy): string =>
    `      {"name":${JSON.stringify(s.name)},"front":${JSON.stringify(s.front)},"best":${JSON.stringify(s.best)},"settings":[\n${s.settings.map((x) => `        ${JSON.stringify(x)}`).join(",\n")}\n      ]}`;
  const step = (s: TunedStep): string =>
    `    {"step":${JSON.stringify(s.step)},"reference":${JSON.stringify(s.reference)},"inputs":${s.inputs},"noRead":${JSON.stringify(s.noRead)},"strategies":[\n${s.strategies.map(strategy).join(",\n")}\n    ]}`;
  return `{\n  "schema": ${JSON.stringify(record.schema)},\n  "core": ${JSON.stringify(record.core)},\n  "steps": [\n${record.steps.map(step).join(",\n")}\n  ]\n}\n`;
}

/** This function reads the text of a record. It throws an error for another format. */
export function parseTune(text: string): TuneRecord {
  const value = JSON.parse(text) as Partial<TuneRecord>;
  if (value.schema !== TUNE_SCHEMA || !Array.isArray(value.steps)) throw new Error(`The record does not have the format ${TUNE_SCHEMA}.`);
  return value as TuneRecord;
}
