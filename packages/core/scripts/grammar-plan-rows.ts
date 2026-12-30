// The plan of the parts of a grammar screen (D23-PARTS): each part gets a similar share of the measured time, and not a similar count of points.
// The first dispatch with shards by index stopped in 3 of 7 parts at the limit of 40 minutes, because a few points take most of the time.
// `grammar-times.ts` writes the times of a run. `grammar-points.ts` reads them and writes the parts in the file of the points.
import type { StrategyConfig } from "@mark1russell7/layout-contract";
import type { GrammarPart, GrammarPoint } from "./grammar-points-rows.ts";

/** The form of the file of the times. */
export const GRAMMAR_TIMES_SCHEMA = "grammar-times/1";

/** The parameters of a routing option that count its steps. The time of a point grows with their product. */
const WORK_KEYS: readonly string[] = ["steps", "samples", "iterations", "evaluations"];

/** The facts of a point that its time depends on. */
export interface PointKind {
  /** The option of the stage `routing`. */
  readonly option: string;
  /** The product of the counts of steps in the parameters of the option, or 1 when it has none. */
  readonly work: number;
  /** The parameters with a text as their value, each as `name=value`. */
  readonly kinds: readonly string[];
}

/** The measured time of one point. */
export interface PointTime extends PointKind {
  readonly id: string;
  /** The median time of the route on each input of the file, in milliseconds of the slowest processor of the runners. */
  readonly ms: readonly number[];
  /** The time after which the limit stopped the point, in seconds of the slowest processor. The values of `ms` are then not the whole time. A finished point has no such value. */
  readonly stopped?: number;
}

/** The file of the times of the points of a run. */
export interface GrammarTimes {
  readonly schema: string;
  /** The id of the run that gave the times. */
  readonly run: string;
  readonly set: string;
  readonly inputs: readonly string[];
  /** The law of the time of a part: `perRecord` seconds for each record, and `perRouteSecond` seconds for each second of a route. */
  readonly law: { readonly perRecord: number; readonly perRouteSecond: number };
  readonly points: readonly PointTime[];
}

/** The expected time of one point, in seconds. */
export interface PointCost {
  readonly index: number;
  /** The expected time on each input, in the order of the inputs. */
  readonly seconds: readonly number[];
  /** The value is true when a run measured the point. The time of another point is an estimate. */
  readonly measured: boolean;
}

/** This function gives the facts of a config that its time depends on. */
export function pointKind(config: StrategyConfig): PointKind {
  const routing = config.stages["routing"];
  const params = Object.entries(routing?.params ?? {});
  let work = 1;
  for (const [name, value] of params) if (WORK_KEYS.includes(name) && typeof value === "number" && value > 0) work *= value;
  return { option: routing?.option ?? "none", work, kinds: params.filter(([, v]) => typeof v === "string").map(([name, v]) => `${name}=${v}`).sort() };
}

const total = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

/** This function gives the most similar measured points: those of the same option with the most equal texts. When the option has no time, it gives each measured point. */
function similar(kind: PointKind, times: readonly PointTime[]): readonly PointTime[] {
  const own = times.filter((t) => t.option === kind.option);
  if (own.length === 0) return times;
  const score = (t: PointTime): number => t.kinds.filter((k) => kind.kinds.includes(k)).length;
  const best = Math.max(...own.map(score));
  return own.filter((t) => score(t) === best);
}

/**
 * This function gives the expected time of each point.
 *
 * A measured point has its own time. Another point gets a time from the most similar measured points.
 * That time is their largest time for each step, times the steps of the point.
 * The estimate is high on purpose. A part that is too short costs less than a part that stops at its limit and loses its records.
 *
 * A point that the limit stopped counts with the time of its stop, shared over its inputs.
 * No point costs more than the limit, because the screen stops it there. So an estimate that is much too high takes no more than that from its part.
 *
 * @param limit - The time limit of one point, in seconds.
 * @throws Error when the file of the times has another form or no point.
 */
export function pointCosts(points: readonly GrammarPoint[], times: GrammarTimes, limit = Number.POSITIVE_INFINITY): PointCost[] {
  if (times.schema !== GRAMMAR_TIMES_SCHEMA || times.points.length === 0) throw new Error(`The file of the times is not of the form ${GRAMMAR_TIMES_SCHEMA}, or it has no point.`);
  const { perRecord, perRouteSecond } = times.law;
  const byId = new Map(times.points.map((t) => [t.id, t]));
  const seconds = (t: PointTime, factor: number): number[] => t.ms.map((v) => (t.stopped === undefined ? perRecord + (perRouteSecond * v * factor) / 1000 : (t.stopped * factor) / t.ms.length));
  const capped = (values: readonly number[]): number[] => {
    const all = total(values);
    return values.map((v) => (all > limit ? (v * limit) / all : v));
  };
  return points.map((p) => {
    const own = byId.get(p.id);
    if (own !== undefined) return { index: p.index, seconds: capped(seconds(own, 1)), measured: true };
    const kind = pointKind(p.config);
    // An option with no measured point has no unit of work of its own, so its steps do not count.
    const near = similar(kind, times.points);
    const factorOf = (t: PointTime): number => (t.option === kind.option ? kind.work / t.work : 1);
    const slowest = near.map((t) => seconds(t, factorOf(t))).reduce((a, b) => (total(b) > total(a) ? b : a));
    return { index: p.index, seconds: capped(slowest), measured: false };
  });
}

/**
 * This function shares the points over `count` parts of similar time: each item goes to the part with the least time, the longest item first.
 * A point that is longer than the share of one part is cut by input, so that no point holds a part alone.
 *
 * @param inputs - The ids of the inputs, in the order of the times of each cost.
 */
export function planParts(costs: readonly PointCost[], inputs: readonly string[], count: number): GrammarPart[] {
  if (!Number.isInteger(count) || count < 1) throw new Error(`The count of parts ${count} is not a whole number of 1 or more.`);
  const share = total(costs.map((c) => total(c.seconds))) / count;
  const items = costs.flatMap((c): { index: number; input: number; seconds: number }[] => {
    const all = total(c.seconds);
    return all > share && c.seconds.length > 1 ? c.seconds.map((seconds, input) => ({ index: c.index, input, seconds })) : [{ index: c.index, input: -1, seconds: all }];
  });
  items.sort((a, b) => b.seconds - a.seconds || a.index - b.index || a.input - b.input);
  const parts = Array.from({ length: count }, () => ({ seconds: 0, points: [] as number[], split: new Map<number, number[]>() }));
  for (const item of items) {
    const part = parts.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    part.seconds += item.seconds;
    if (item.input < 0) part.points.push(item.index);
    else part.split.set(item.index, [...(part.split.get(item.index) ?? []), item.input]);
  }
  return parts.map((p) => ({
    seconds: Math.round(p.seconds),
    points: p.points.sort((a, b) => a - b),
    split: [...p.split].sort(([a], [b]) => a - b).map(([point, own]) => ({ point, inputs: own.sort((a, b) => a - b).map((i) => inputs[i]!) })),
  }));
}

/**
 * This function gives the smallest count of parts in which no part takes longer than `budget` seconds.
 * One route on one input is the smallest item. When it is longer than the budget, it sets the limit.
 */
export function partsForBudget(costs: readonly PointCost[], inputs: readonly string[], budget: number): GrammarPart[] {
  if (!(budget > 0)) throw new Error(`The budget of ${budget} seconds is not more than 0.`);
  const limit = Math.max(budget, ...costs.flatMap((c) => c.seconds));
  const longest = (parts: readonly GrammarPart[]): number => Math.max(...parts.map((p) => p.seconds));
  let count = Math.max(1, Math.ceil(total(costs.map((c) => total(c.seconds))) / limit));
  let parts = planParts(costs, inputs, count);
  while (longest(parts) > Math.ceil(limit) && count < costs.length * inputs.length) parts = planParts(costs, inputs, ++count);
  return parts;
}
