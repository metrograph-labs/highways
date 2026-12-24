// The rules of the objective selector: a reader picks what neat means, and the cards and the atlas rank each strategy at its best setting under that objective.
// The numbers come from the committed record of the tuning harness, and the order comes from its rule `rankStep`. So the site has no second rule of an order.
// This file has no DOM and reads no file, so the tests start its functions directly.
import { bestKey, gapSpec, rankStep, TUNE_OBJECTIVES, TUNE_TARGETS, type ObjectiveSpec, type RankedStrategy, type TunedStrategy, type TuneMeasure, type TuneObjective, type TuneRecord } from "@mark1russell7/highways/tune";

/** The committed record of the tuning harness, relative to the root of the repository. */
export const TUNE_PATH = "docs/research/tune/settings.json";

/** The choice of the reader. With no objective, the pages keep their usual order. */
export interface ObjectiveChoice {
  readonly objective?: TuneObjective;
  /** The target gap between two parallel routes, in units of the board. Only a choice with an objective has it. */
  readonly target?: number;
}

/** The record as a page reads it. The strategies are the same, and only the settings that a choice can show stay. */
export interface TuneView extends Pick<TuneRecord, "core" | "steps"> {
  /** The strategies with a card on the strategies page, as `<step>/<name>`. A strategy with no screen has a rank and no card. */
  readonly cards: readonly string[];
}

/**
 * This function makes the small record of a page. Each strategy keeps its defaults and each setting that is the best one of a choice.
 * The full record has each setting of each sweep, and a page does not show them. `cards` gives the strategies with a card.
 */
export function tuneView(record: TuneRecord, cards: readonly string[] = []): TuneView {
  const strategy = (s: TunedStrategy): TunedStrategy => {
    const kept = [...new Set([0, ...Object.values(s.best)])].sort((a, b) => a - b);
    return {
      name: s.name,
      settings: kept.map((i) => s.settings[i]!),
      front: s.front.flatMap((i) => (kept.includes(i) ? [kept.indexOf(i)] : [])),
      best: Object.fromEntries(Object.entries(s.best).map(([k, i]) => [k, kept.indexOf(i)])),
    };
  };
  return { core: record.core, cards, steps: record.steps.map((step) => ({ ...step, strategies: step.strategies.map(strategy) })) };
}

/** This function reads the choice from the search part of an address, for example `?objective=ink&gap=8`. An unknown value gives no objective, or no target. */
export function choiceOf(search: string): ObjectiveChoice {
  const params = new URLSearchParams(search);
  const objective = TUNE_OBJECTIVES.find((o) => o.id === params.get("objective"));
  if (objective === undefined) return {};
  const target = TUNE_TARGETS.find((t) => String(t) === params.get("gap"));
  return target === undefined ? { objective } : { objective, target };
}

/** This function gives the search part of the address of a choice. It is the inverse of `choiceOf`. */
export function searchOf({ objective, target }: ObjectiveChoice): string {
  return objective === undefined ? "" : `?objective=${objective.id}${target === undefined ? "" : `&gap=${target}`}`;
}

/**
 * This function gives the objective of a choice as data of the format `layout-objective/1`. A target gap is a term of its last tier.
 * The page shows it, so a reader can give the same objective to another bench of the format.
 */
export function specOf({ objective, target }: ObjectiveChoice): ObjectiveSpec | undefined {
  return objective === undefined || target === undefined ? objective?.spec : gapSpec(objective.spec, target);
}

/** The rank of a strategy in its step under a choice. */
export interface StrategyRank extends RankedStrategy {
  /** The count of the strategies with a rank in the step. */
  readonly of: number;
}

/** This function gives the rank of each strategy with a read, by `<step>/<name>`. A choice with no objective gives an empty map. */
export function ranksOf(view: Pick<TuneView, "steps">, { objective, target }: ObjectiveChoice): Map<string, StrategyRank> {
  if (objective === undefined) return new Map();
  return new Map(view.steps.flatMap((step) => rankStep(step, objective, target).map((r, _, all) => [`${step.step}/${r.name}`, { ...r, of: all.length }] as const)));
}

/**
 * This function puts the cards in the order of a choice. The steps keep their sequence.
 * In a step, the strategies with a rank come first, and the strategies with no read keep their usual order after them.
 */
export function orderCards<T extends { readonly step: string; readonly name: string }>(cards: readonly T[], ranks: ReadonlyMap<string, StrategyRank>): T[] {
  if (ranks.size === 0) return [...cards];
  const steps = [...new Set(cards.map((c) => c.step))];
  const place = (c: T): number => ranks.get(`${c.step}/${c.name}`)?.place ?? Infinity;
  return steps.flatMap((step) => cards.filter((c) => c.step === step).sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b))));
}

/** The name of each measure on the pages. */
export const MEASURE_LABELS: Readonly<Record<TuneMeasure, string>> = Object.freeze({ length: "ink", crossings: "crossings", clearance: "routes near a box", bends: "bends" });

/** This function gives a change in whole percent as text, for example `+12%`. The record has the number, from `percentOf` of the harness. */
export function changeText(percent: number): string {
  return percent > 0 ? `+${percent}%` : percent < 0 ? `−${-percent}%` : "0%";
}

/** This function gives the options of a setting as text. The defaults have no option that differs. */
export function settingText(options: Readonly<Record<string, number>>): string {
  const parts = Object.entries(options).map(([k, v]) => `${k} = ${v}`);
  return parts.length === 0 ? "its defaults" : parts.join(", ");
}

/** This function gives the changes of a rank against the reference, with the first measure of the objective first. */
export function changesOf(rank: Pick<StrategyRank, "score">, objective: TuneObjective): { readonly measure: TuneMeasure; readonly label: string; readonly text: string }[] {
  const measures = Object.keys(MEASURE_LABELS) as TuneMeasure[];
  return [objective.first, ...measures.filter((m) => m !== objective.first)].map((m) => ({ measure: m, label: MEASURE_LABELS[m], text: changeText(rank.score.percents[m]) }));
}

/** This function gives the count of the strategies whose best setting under a choice is not their defaults. */
export function tunedCount(view: TuneView, { objective, target }: ObjectiveChoice): number {
  return objective === undefined ? 0 : view.steps.reduce((n, s) => n + s.strategies.filter((x) => (x.best[bestKey(objective, target)] ?? 0) !== 0).length, 0);
}
