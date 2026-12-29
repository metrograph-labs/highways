// The measures of the layout space program in `kpi.json`: the operators of each step, the strategies of the grammar, the screened
// and measured strategies, the input families and the fitted share (SPACE-KPI). Each value comes from the registry or from a committed record.
// This module reads no file. The module `kpi-files.ts` gives it the facts.
import type { SiteMeasure } from "./kpi.ts";
import { target, TARGET_DATES } from "./kpi-targets.ts";

/** The record of the count of the grammar, relative to the root of the repository. The script `space-size.ts` of the core writes it. */
export const SPACE_SIZE_FILE = "docs/research/space-size/record.json";

/** The form of a time in UTC that `kpi.json` takes, with or without seconds. */
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z$/;

/** The least count of operators of a step that the measure `steps-with-20-operators` counts. */
export const STEP_OPERATOR_BAR = 20;

/** This function counts the operators of each step: the built-in strategies of the registry, by their step. */
export function operatorsByStep(strategies: readonly { readonly step: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of strategies) out[s.step] = (out[s.step] ?? 0) + 1;
  return out;
}

/**
 * This function gives the distinct strategies of the rows of the verdict snapshots, in the form `step/strategy`.
 * A snapshot with no step, or a row with no strategy name, gives no strategy. With `sets`, it reads only the snapshots of those sets.
 */
export function screenedStrategies(snapshots: readonly unknown[], sets?: readonly string[]): string[] {
  const out = new Set<string>();
  for (const s of snapshots) {
    if (typeof s !== "object" || s === null) continue;
    const { step, rows, set } = s as { readonly step?: unknown; readonly rows?: unknown; readonly set?: unknown };
    if (typeof step !== "string" || !Array.isArray(rows)) continue;
    if (sets !== undefined && (typeof set !== "string" || !sets.includes(set))) continue;
    for (const r of rows as unknown[]) {
      const name = typeof r === "object" && r !== null ? (r as { readonly strategy?: unknown }).strategy : undefined;
      if (typeof name === "string" && name !== "") out.add(`${step}/${name}`);
    }
  }
  return [...out].sort();
}

/**
 * This function gives the screen sets of the full corpus: each set with a family of each name of `families`.
 * A set of the full corpus measures a strategy on each input family of the corpus.
 */
export function fullCorpusSets(sets: readonly { readonly id: string; readonly families: readonly { readonly name: string }[] }[], families: readonly { readonly name: string }[]): string[] {
  return sets.filter((set) => families.every((f) => set.families.some((m) => m.name === f.name))).map((set) => set.id).sort();
}

/** The record of the distinctness gate, relative to the root of the repository. The script `variants.ts` of the core writes it. */
export const VARIANTS_FILE = "packages/core/scripts/data/variants/record.json";

/** The record of the grammar screen, relative to the root of the repository. The script `grammar-land.ts` of the core writes it from a run of `Grammar screen`. */
export const GRAMMAR_SCREEN_FILE = "packages/core/scripts/data/grammar-screen/record.json";

/** The record of the table of the physical methods, relative to the root of the repository. The script `physical-fits.ts` of the core writes it. */
export const PHYSICAL_FITS_FILE = "packages/core/scripts/data/physical-fits/record.json";

/** This function gives the physical operators of each step from the record `physical-fits/1`. It gives `undefined` for a value that is not such a record. */
export function physicalOperatorsOf(record: unknown): Record<string, number> | undefined {
  if (typeof record !== "object" || record === null) return undefined;
  const { schema, operators } = record as { readonly schema?: unknown; readonly operators?: unknown };
  if (schema !== "physical-fits/1" || typeof operators !== "object" || operators === null) return undefined;
  const counts = Object.entries(operators as Record<string, unknown>);
  return counts.length > 0 && counts.every(([, n]) => Number.isInteger(n) && (n as number) >= 0) ? (Object.fromEntries(counts) as Record<string, number>) : undefined;
}

/** The count of the grammar from its record. */
export interface GrammarCount {
  readonly points: number;
  readonly levels: number;
  readonly date: string;
}

/**
 * This function gives the count and the date of the record of the count of the grammar, in the form `space-size/1`.
 * It gives `undefined` for a value that is not such a record, or for a date that is not a time in UTC. Then the file has no measure of the grammar.
 */
export function spaceSizeOf(record: unknown): GrammarCount | undefined {
  if (typeof record !== "object" || record === null) return undefined;
  const { schema, base, levels, date } = record as { readonly schema?: unknown; readonly base?: unknown; readonly levels?: unknown; readonly date?: unknown };
  if (schema !== "space-size/1" || typeof base !== "string" || !/^\d+$/.test(base) || typeof levels !== "number" || typeof date !== "string" || !UTC_TIME.test(date)) return undefined;
  return { points: Number(base), levels, date };
}

/**
 * This function gives the count of the distinct variants of the record of the distinctness gate, in the form `variant-gate/1`.
 * It gives `undefined` for a value that is not such a record. Then the measure reads 0.
 */
export function distinctVariantsOf(record: unknown): number | undefined {
  if (typeof record !== "object" || record === null) return undefined;
  const { schema, total } = record as { readonly schema?: unknown; readonly total?: { readonly distinct?: unknown } };
  const distinct = total?.distinct;
  return schema === "variant-gate/1" && typeof distinct === "number" && Number.isInteger(distinct) && distinct >= 0 ? distinct : undefined;
}

/** The result of the grammar screen from its record. */
export interface GrammarScreenCount {
  /** The points of the grammar in the screen. */
  readonly points: number;
  /** The points with an output of their own. */
  readonly distinct: number;
}

/** This function gives the counts of the record of the grammar screen, in the form `grammar-screen/1`. It gives `undefined` for a value that is not such a record. */
export function grammarScreenOf(record: unknown): GrammarScreenCount | undefined {
  if (typeof record !== "object" || record === null) return undefined;
  const { schema, n, distinct } = record as { readonly schema?: unknown; readonly n?: unknown; readonly distinct?: unknown };
  return schema === "grammar-screen/1" && Number.isInteger(n) && Number.isInteger(distinct) ? { points: n as number, distinct: distinct as number } : undefined;
}

/** The facts of the layout space measures. */
export interface SpaceFacts {
  /** The operators of each step, from `operatorsByStep`. */
  readonly operators: Readonly<Record<string, number>>;
  /** The operators by key of each step, from `operatorsByStep`: the opt-in strategies and the strategies with no time from CI. Without them, the file has no such measure. */
  readonly keyed?: Readonly<Record<string, number>>;
  /** The physical operators of each step, from `physicalOperatorsOf`. Without them, the file has no such measure. */
  readonly physical?: Readonly<Record<string, number>>;
  /** The count of the grammar, from `spaceSizeOf`. Without it, the file has no measure `grammar-strategies`. */
  readonly grammar?: GrammarCount;
  /** The distinct variants, from `distinctVariantsOf`. Without them, the measure `distinct-variants` reads 0. */
  readonly variants?: number;
  /** The counts of the grammar screen, from `grammarScreenOf`. Without them, the file has no measure of the screened points. */
  readonly grammarScreen?: GrammarScreenCount;
  /** The distinct strategies of the verdict snapshots, from `screenedStrategies`. */
  readonly screened: number;
  /** The distinct strategies of the snapshots of the sets of the full corpus, from `screenedStrategies` and `fullCorpusSets`. */
  readonly measuredFull: number;
  /** The count of the input families of the corpus. */
  readonly inputFamilies: number;
  /** The percent of the cells of the space with a fitted model, from the record `space-coverage/1`. */
  readonly fittedShare: number;
}

/** The things that each layout space measure does not count, by its id. */
export const SPACE_NOT_COUNTED = {
  operators: "A param value, a preset and a variant of an operator. An operator by key is in keyed-operators and not here. The registry gives each operator once, with its step.",
  keyed: "A built-in operator, a param value, and the baselines and controls of the screens. Each operator has a key and is not a default.",
  physical: "An operator with no physical method. An operator with two methods counts one time. The table of the steps and the methods is in physical-fits.ts of the core.",
  variants: "Each variant. A variant counts only when the gate `distinctness` of `strategy-space` gives it the verdict `distinct`, and duplicates count one time.",
  grammar: "A combinator of two or more strategies, because the space has none. Each numeric param has a few levels, so most configs differ only in a param value.",
  grammarScreen: "A point of the grammar with the same output as another point on each input, or with a skipped input. The points are a sample of the space.",
  screened: "A strategy that a screen ran with no committed verdict snapshot.",
  measuredFull: "A strategy of a screen set without each family of the corpus. The benchmark has 12 fixtures and not the families, so it does not count.",
  families: "A generator outside the corpus registry of the core.",
  fitted: "A fit that does not beat the mean on each held-out input, or has a mean skill below 0.05. A cell is one measure on one dimension.",
  views: "The cards and the pages, because each card shows one strategy. This measure counts each view of a measure over a dimension of the whole space.",
  solved: "Each part of the space, because no part has a verdict that a solver proves.",
} as const;

/** The reasons of the layout space measures that have no target. */
const SPACE_NO_TARGET = {
  operators: "The plan is on steps-with-20-operators, so that no step stays thin behind a large total.",
  physical: "Each method has an operator at a step, or a reason for none. More operators of one method are not better by themselves.",
  keyed: "An operator by key moves to the registry after a screen in CI. The plan is on steps-with-20-operators.",
  grammar: "This count follows the declared options. A larger space is not better by itself. The plan is on grammar-points-screened.",
  distinct: "This count is the result of a screen, not a plan. The plan is on grammar-points-screened.",
  views: "No tool generates the views yet. The target comes with the tool.",
  solved: "No solver proves a part of the space yet. The target comes with the solver.",
} as const;

/** The first power of ten of each count above its value of 2026-12-22. */
export const SPACE_RUNGS = Object.freeze({ variants: 1000, grammarPoints: 10_000, families: 100, fittedPercent: 10 });

/** This function gives the total of one kind of operators and the count of each step. A step with no such operator reads 0. */
function kindMeasures(kind: "keyed" | "physical", counts: Readonly<Record<string, number>> | undefined, steps: readonly string[], dated: { readonly at?: string }): SiteMeasure[] {
  if (counts === undefined) return [];
  const all = [...new Set([...steps, ...Object.keys(counts)])].sort();
  const measure = (id: string, value: number): SiteMeasure => ({ id, value, unit: "operators", notCounted: SPACE_NOT_COUNTED[kind], noTarget: SPACE_NO_TARGET[kind], ...dated });
  return [measure(`${kind}-operators`, all.reduce((sum, s) => sum + (counts[s] ?? 0), 0)), ...all.map((s) => measure(`${kind}-operators-${s}`, counts[s] ?? 0))];
}

/**
 * This function gives the layout space measures of `kpi.json`, in a fixed order.
 * The measures of the views and the solved share read 0 until their tools and records exist, and each says so.
 *
 * @param facts - The facts of the registry and of the committed records.
 * @param at - The time of the data of the registry: the date of the commit of the build.
 */
export function spaceMeasures(facts: SpaceFacts, at?: string): SiteMeasure[] {
  const dated = at === undefined ? {} : { at };
  const steps = Object.keys(facts.operators).sort();
  const total = steps.reduce((sum, s) => sum + facts.operators[s]!, 0);
  return [
    { id: "operators", value: total, unit: "operators", notCounted: SPACE_NOT_COUNTED.operators, noTarget: SPACE_NO_TARGET.operators, ...dated },
    ...steps.map((s) => ({ id: `operators-${s}`, value: facts.operators[s]!, unit: "operators", notCounted: SPACE_NOT_COUNTED.operators, noTarget: SPACE_NO_TARGET.operators, ...dated })),
    ...kindMeasures("keyed", facts.keyed, steps, dated),
    ...kindMeasures("physical", facts.physical, steps, dated),
    { id: "steps-with-20-operators", value: steps.filter((s) => facts.operators[s]! >= STEP_OPERATOR_BAR).length, unit: "steps", targets: target(steps.length, TARGET_DATES.rung), ...dated },
    { id: "distinct-variants", value: facts.variants ?? 0, unit: "variants", notCounted: SPACE_NOT_COUNTED.variants, targets: target(SPACE_RUNGS.variants, TARGET_DATES.rung), ...dated },
    // The count of the grammar has the date of its record, because a script writes it and not the build.
    ...(facts.grammar === undefined ? [] : [{ id: "grammar-strategies", value: facts.grammar.points, unit: "configs", notCounted: SPACE_NOT_COUNTED.grammar, noTarget: SPACE_NO_TARGET.grammar, at: facts.grammar.date }]),
    ...(facts.grammarScreen === undefined
      ? []
      : [
          { id: "grammar-points-screened", value: facts.grammarScreen.points, unit: "configs", notCounted: SPACE_NOT_COUNTED.grammarScreen, targets: target(SPACE_RUNGS.grammarPoints, TARGET_DATES.rung), ...dated },
          { id: "grammar-points-distinct", value: facts.grammarScreen.distinct, unit: "configs", notCounted: SPACE_NOT_COUNTED.grammarScreen, noTarget: SPACE_NO_TARGET.distinct, ...dated },
        ]),
    { id: "strategies-screened", value: facts.screened, unit: "strategies", notCounted: SPACE_NOT_COUNTED.screened, targets: target(total, TARGET_DATES.runs), ...dated },
    { id: "strategies-measured-full", value: facts.measuredFull, unit: "strategies", notCounted: SPACE_NOT_COUNTED.measuredFull, targets: target(total, TARGET_DATES.rung), ...dated },
    { id: "input-families", value: facts.inputFamilies, unit: "families", notCounted: SPACE_NOT_COUNTED.families, targets: target(SPACE_RUNGS.families, TARGET_DATES.rung), ...dated },
    { id: "fitted-share", value: facts.fittedShare, unit: "%", notCounted: SPACE_NOT_COUNTED.fitted, targets: target(SPACE_RUNGS.fittedPercent, TARGET_DATES.rung), ...dated },
    { id: "views-generated", value: 0, unit: "views", notCounted: SPACE_NOT_COUNTED.views, noTarget: SPACE_NO_TARGET.views, ...dated },
    { id: "solved-share", value: 0, unit: "%", notCounted: SPACE_NOT_COUNTED.solved, noTarget: SPACE_NO_TARGET.solved, ...dated },
  ];
}
