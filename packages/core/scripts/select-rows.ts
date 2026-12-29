/**
 * This module makes the record `select/1` and reads it. The study asks if features of an input can pick the members of the portfolio.
 * The selector and the portfolio use the same greedy choice. The portfolio trains it on all the train boards of a size band.
 * The selector trains it on the train boards whose features are nearest to the features of the input. Thus the only difference is the choice of the train boards.
 *
 * The features come from the input alone. The name of the family is not a feature, because a real input has no family.
 */
import { bootstrapClusters, mean, quantile, signTest, summarize } from "@mark1russell7/rigor-statistics";
import { exactStretches } from "../src/bench/exact/index.ts";
import { inkSaved } from "../src/bench/measures/bundles.ts";
import { benchRun } from "../src/bench/run.ts";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_V3, SCREEN_V3_HELD_OUT, screenInputs } from "../src/bench/screen/set.ts";
import { highwaysRegistry, WEEKLY_FAMILIES } from "../src/families/index.ts";
import { highwayRouterStrategy } from "../src/highways/router.ts";
import type { Graph, Result } from "../src/model.ts";
import { portfolioBand, PORTFOLIO_BASE_MEMBER, portfolioFacts, portfolioMember, guardBreaks, type PortfolioRule } from "../src/portfolio/index.ts";
import { MEMBER_FORMS } from "../src/portfolio/members.ts";
import { byCollection } from "../src/routers/trunks.ts";
import { highwayStrategies } from "../src/strategies/builtins.ts";
import { asRouter } from "../src/strategies/model.ts";
import { boardFeatures, CHOICE_FEATURES } from "../src/whole/choice/index.ts";
import type { MemberTimes } from "./portfolio-sets.ts";

/** The version of the record. */
export const SCHEMA = "select/1";
/** The stretch cap of each run of the study. It is the default cap of the portfolio router. */
export const CAP = 1.5;
/** The members of the pool: each member of the portfolio router, without the base. */
export const POOL: readonly string[] = Object.keys(MEMBER_FORMS).filter((name) => name !== PORTFOLIO_BASE_MEMBER);
/**
 * The count of the weekly families that the study reads. The study has its verdict, so a family of a later week does not change its boards.
 * A new test of the selector on the later families is a new study, with predictions of its own.
 */
export const STUDY_FAMILIES = 16;
/** The seeds of each unseen family. */
export const UNSEEN_SEEDS = 3;
/** The least count of edges with one key that makes a dense group. */
export const DENSE_GROUP = 4;
/** The count of the train boards that the selector reads for one input. It is fixed before the run, so no test board changes it. */
export const NEAR = 7;

/** The features of the study that `boardFeatures` of the strategy `choice` does not give. */
const MORE_FEATURES = ["groups", "groupMedian", "groupSpread", "denseShare", "nodeDensity", "clustering", "gridRegularity", "hubShare"] as const;
/** The names of the features, in the order of a feature vector. */
export const FEATURES: readonly string[] = [...CHOICE_FEATURES, ...MORE_FEATURES];

/** This function gives the transitivity of the undirected simple graph: three times the triangles over the pairs of edges at one node. */
function transitivity(graph: Graph): number {
  const near = new Map<string, Set<string>>(graph.nodes.map((v) => [v.id, new Set<string>()]));
  for (const e of graph.edges) {
    if (e.source.node === e.target.node) continue;
    near.get(e.source.node)?.add(e.target.node);
    near.get(e.target.node)?.add(e.source.node);
  }
  let closed = 0;
  let pairs = 0;
  for (const set of near.values()) {
    const list = [...set];
    pairs += (list.length * (list.length - 1)) / 2;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (near.get(list[i]!)?.has(list[j]!)) closed++;
  }
  return pairs > 0 ? closed / pairs : 0;
}

/** This function gives the share of the boxes that have a box with the same left side and a box with the same top side. */
function gridRegularity(graph: Graph): number {
  const count = (of: (v: Graph["nodes"][number]) => number): Map<number, number> => {
    const out = new Map<number, number>();
    for (const v of graph.nodes) out.set(Math.round(of(v)), (out.get(Math.round(of(v))) ?? 0) + 1);
    return out;
  };
  const xs = count((v) => v.box.x);
  const ys = count((v) => v.box.y);
  const regular = graph.nodes.filter((v) => xs.get(Math.round(v.box.x))! > 1 && ys.get(Math.round(v.box.y))! > 1).length;
  return graph.nodes.length > 0 ? regular / graph.nodes.length : 0;
}

/**
 * This function gives the features of a board, in the order of `FEATURES`. The first 9 are the features of the strategy `choice`.
 * - `groups`, `groupMedian` and `groupSpread` are the count of the edge keys, and the median and the relative spread of the edges of each key.
 * - `denseShare` is the share of the edges in a key with `DENSE_GROUP` edges or more. An edge with no key is in no group.
 * - `nodeDensity` is the area of the boxes over the area of the board.
 * - `clustering` is the transitivity of the graph, and `gridRegularity` is the share of the boxes in a row and in a column.
 * - `hubShare` is the largest degree over the count of the edges.
 */
export function selectFeatures(graph: Graph): number[] {
  const size = new Map<string, number>();
  const degree = new Map<string, number>();
  for (const e of graph.edges) {
    const key = byCollection(e);
    if (key !== undefined) size.set(key, (size.get(key) ?? 0) + 1);
    for (const v of [e.source.node, e.target.node]) degree.set(v, (degree.get(v) ?? 0) + 1);
  }
  const sizes = [...size.values()];
  const s = sizes.length > 0 ? summarize(sizes) : undefined;
  const boxes = graph.nodes.map((v) => v.box);
  const width = Math.max(...boxes.map((b) => b.x + b.w)) - Math.min(...boxes.map((b) => b.x));
  const height = Math.max(...boxes.map((b) => b.y + b.h)) - Math.min(...boxes.map((b) => b.y));
  const m = Math.max(1, graph.edges.length);
  return [
    ...boardFeatures(graph),
    sizes.length,
    s?.median ?? 0,
    s !== undefined && s.median > 0 ? s.iqr / s.median : 0,
    sizes.filter((n) => n >= DENSE_GROUP).reduce((a, b) => a + b, 0) / m,
    boxes.reduce((a, b) => a + b.w * b.h, 0) / Math.max(1, width * height),
    transitivity(graph),
    gridRegularity(graph),
    Math.max(0, ...degree.values()) / m,
  ].map((v) => Math.round(v * 1e4) / 1e4);
}

/** The measures of the hypotheses: the ink saved, the crossings and the q95 of the stretch of the exact model. */
export type HypothesisMeasure = "B1" | "R1" | "stretch";

/**
 * One hypothesis: `arm` beats `shared` on `measure` on the side `side` of a threshold of `feature`.
 * The side is a prediction from the family results of the earlier screens. It is written before the run, and the fit of the threshold cannot turn it.
 */
export interface Hypothesis {
  readonly id: string;
  readonly arm: string;
  readonly measure: HypothesisMeasure;
  readonly feature: string;
  readonly side: "below" | "above";
}

const hypotheses = (arms: readonly string[], measure: HypothesisMeasure, feature: string, side: "below" | "above"): Hypothesis[] =>
  arms.map((arm) => ({ id: `${arm} ${measure} ${side} ${feature}`, arm, measure, feature, side }));

/** The hypotheses of the study. Each arm is a built-in highway strategy with its defaults. */
export const HYPOTHESES: readonly Hypothesis[] = [
  // `corridors` won B1 on the boards where `shared` bundles little, and `shared` won it on the boards with dense groups.
  ...hypotheses(["corridors"], "B1", "denseShare", "below"),
  // The winners of B1 lost on the two families whose keys have many edges.
  ...hypotheses(["select", "p-hub", "flow-clusters"], "B1", "groupMedian", "below"),
  // The winners of the stretch lost on the groups of cards. Such a board has a low nearest-neighbour ratio.
  ...hypotheses(["corridors", "nested", "quickbundles"], "stretch", "neighbourRatio", "above"),
  // The winners of R1 lost on the chain of hubs. A chain has few edges for each node.
  ...hypotheses(["cubu", "mlseb", "stubs", "kdeeb"], "R1", "edgesPerNode", "above"),
];

/** The arms of the hypotheses, one time each. */
export const HYPOTHESIS_ARMS: readonly string[] = [...new Set(HYPOTHESES.map((h) => h.arm))];

/** One board of the record. */
export interface SelectBoard {
  readonly id: string;
  readonly family: string;
  /** The member of the family. */
  readonly member: number;
  /** `known` is a board of `screen-v3`. `unseen` is a board of a family that is in no screen set. */
  readonly part: "known" | "unseen";
  readonly nodes: number;
  readonly features: readonly number[];
  /** The ink saved of `shared`. */
  readonly base: number;
  /**
   * The ink saved of each member of `pool`, in its order. The first list has the runs that pass the guard of the rule `collection`, the second list the rule `all`.
   * A run that fails the guard, or that does not run at this size, is `null`.
   */
  readonly b1: Readonly<Record<PortfolioRule, readonly (number | null)[]>>;
  /** The measures of `shared` and of each arm of the hypotheses. */
  readonly arms: Readonly<Record<string, Readonly<Record<HypothesisMeasure, number>>>>;
}

/** The record `select/1`. */
export interface SelectRecord {
  readonly schema: string;
  readonly cap: number;
  readonly pool: readonly string[];
  readonly features: readonly string[];
  readonly boards: readonly SelectBoard[];
}

/** One board to route. */
export interface SelectInput {
  readonly id: string;
  readonly family: string;
  readonly member: number;
  readonly part: "known" | "unseen";
  readonly graph: () => Graph;
}

/** This function gives the boards of the study: the 150 boards of `screen-v3`, then `UNSEEN_SEEDS` boards of each of the first `STUDY_FAMILIES` weekly families. */
export function selectInputs(): SelectInput[] {
  const seen = new Map<string, number>();
  const known = screenInputs(SCREEN_V3).map((input): SelectInput => {
    const family = input.id.split("/")[1]!;
    const member = seen.get(family) ?? 0;
    seen.set(family, member + 1);
    return { id: input.id, family, member, part: "known", graph: () => inputGraph(input) };
  });
  const registry = highwaysRegistry();
  const unseen = WEEKLY_FAMILIES.slice(0, STUDY_FAMILIES).flatMap((f) =>
    Array.from({ length: UNSEEN_SEEDS }, (_, member): SelectInput => ({ id: `unseen/${f.name}/${member}`, family: f.name, member, part: "unseen", graph: () => registry.generate(f.name, member).graph })),
  );
  return [...known, ...unseen];
}

const r5 = (v: number): number => Math.round(v * 1e5) / 1e5;

/** This function routes one board with `shared`, each member of `pool` and each arm of `arms`. */
export function selectBoard(input: SelectInput, pool: readonly string[] = POOL, arms: readonly string[] = HYPOTHESIS_ARMS): SelectBoard {
  const graph = input.graph();
  const facts = portfolioFacts(graph);
  const base = asRouter(portfolioMember(PORTFOLIO_BASE_MEMBER)!).route(graph);
  const baseFacts = facts(base);
  const b1: Record<PortfolioRule, (number | null)[]> = { collection: [], all: [] };
  for (const name of pool) {
    const s = portfolioMember(name)!;
    const run = graph.nodes.length <= (s.maxNodes ?? Infinity) ? asRouter(s).route(graph) : undefined;
    const f = run && facts(run);
    for (const rule of ["collection", "all"] as const) b1[rule].push(run && f && guardBreaks(f, baseFacts, rule, CAP) === 0 ? r5(inkSaved(run.routes)) : null);
  }
  const stretch = exactStretches(graph);
  const measured = (route: () => Result): Record<HypothesisMeasure, number> => {
    const { row, result } = benchRun({ name: "arm", route }, input.id, graph, 1);
    // A board of boxes that touch has no channel, so no edge has a stretch. Then each arm reads 0, and the hypothesis has a tie.
    const stretches = [...stretch(result.routes).values()];
    return { B1: r5(inkSaved(result.routes)), R1: row.quality.crossings, stretch: stretches.length > 0 ? r5(quantile(stretches, 0.95)) : 0 };
  };
  const named = Object.fromEntries(
    arms.map((name) => [name, measured(() => asRouter(highwayRouterStrategy(highwayStrategies[name as keyof typeof highwayStrategies] as Parameters<typeof highwayRouterStrategy>[0])).route(graph))]),
  );
  return { id: input.id, family: input.family, member: input.member, part: input.part, nodes: graph.nodes.length, features: selectFeatures(graph), base: r5(inkSaved(base.routes)), b1, arms: { shared: measured(() => base), ...named } };
}

/** This function gives the ink saved of the pick on a board: the best run of `set` that passes the guard, or `shared`. */
export function pickValue(board: SelectBoard, rule: PortfolioRule, set: readonly number[]): number {
  let best = board.base;
  for (const i of set) best = Math.max(best, board.b1[rule][i] ?? -Infinity);
  return best;
}

/** This function gives the mean of a list, or 0 for an empty list. */
const meanOf = (values: readonly number[]): number => (values.length > 0 ? mean(values) : 0);

/**
 * This function gives the greedy set of up to `k` members on the boards `train`. Each step adds the member with the largest mean of `pickValue`.
 * It stops when no member adds ink saved. A tie goes to the first member of the pool.
 */
export function greedyMembers(train: readonly SelectBoard[], rule: PortfolioRule, k: number): number[] {
  const set: number[] = [];
  const best = train.map((b) => b.base);
  const rows = train.map((b) => b.b1[rule]);
  const count = rows[0]?.length ?? 0;
  const gains = new Float64Array(count);
  while (set.length < k) {
    // The report calls this loop some thousand times, so it is a plain loop over the boards. Each sum adds the boards in their order.
    gains.fill(0);
    rows.forEach((row, j) => {
      const now = best[j]!;
      for (let i = 0; i < count; i++) {
        const value = row[i];
        if (value != null && value > now) gains[i]! += value - now;
      }
    });
    let top = { i: -1, gain: 1e-9 };
    gains.forEach((gain, i) => {
      if (gain > top.gain) top = { i, gain };
    });
    if (top.i < 0) break;
    set.push(top.i);
    train.forEach((b, j) => (best[j] = Math.max(best[j]!, b.b1[rule][top.i] ?? -Infinity)));
  }
  return set;
}

/** This function gives the `n` boards of `train` with the features nearest to `features`. Each feature is scaled by its median and its interquartile range over `train`. */
export function nearestBoards(features: readonly number[], train: readonly SelectBoard[], n: number = NEAR): SelectBoard[] {
  const spread = features.map((_, i) => summarize(train.map((b) => b.features[i]!)).iqr || 1);
  return train
    .map((board, row) => ({ board, row, d: features.reduce((a, v, i) => a + ((v - board.features[i]!) / spread[i]!) ** 2, 0) }))
    .sort((a, b) => a.d - b.d || a.row - b.row)
    .slice(0, n)
    .map((x) => x.board);
}

/** A way to pick an ordered list of members for a board, from the train boards. */
export type Picker = (board: SelectBoard) => readonly number[];

/** The names of the arms of the study, in the order of the tables. */
export const ARMS = ["shared", "flat", "band", "rule", "near", "oracle"] as const;
/** The name of one arm. */
export type ArmName = (typeof ARMS)[number];

/** A one-feature rule: the greedy set of the train boards below the threshold, and the set of the other boards. */
export interface SplitRule {
  readonly feature: string;
  readonly threshold: number;
  readonly below: readonly number[];
  readonly above: readonly number[];
}

/** This function gives the thresholds of a feature: the middles between the neighbour values, thinned to at most 12. */
export function thresholdsOf(values: readonly number[]): number[] {
  const v = [...new Set(values)].sort((a, b) => a - b);
  const mids = v.slice(1).map((x, i) => (x + v[i]!) / 2);
  const step = Math.max(1, Math.ceil(mids.length / 12));
  return mids.filter((_, i) => i % step === 0);
}

/** This function gives the one-feature rule with the largest mean of `pickValue` on the train boards. It is `undefined` when no split is better than one set. */
export function bestSplit(train: readonly SelectBoard[], rule: PortfolioRule, k: number): SplitRule | undefined {
  const score = (boards: readonly SelectBoard[], set: readonly number[]): number => boards.reduce((a, b) => a + pickValue(b, rule, set), 0);
  let best: { split: SplitRule; score: number } | undefined;
  const one = score(train, greedyMembers(train, rule, k));
  FEATURES.forEach((feature, i) => {
    for (const threshold of thresholdsOf(train.map((b) => b.features[i]!))) {
      const lo = train.filter((b) => b.features[i]! < threshold);
      const hi = train.filter((b) => b.features[i]! >= threshold);
      const below = greedyMembers(lo, rule, k);
      const above = greedyMembers(hi, rule, k);
      const s = score(lo, below) + score(hi, above);
      if (s > Math.max(one, best?.score ?? -Infinity) + 1e-9) best = { split: { feature, threshold, below, above }, score: s };
    }
  });
  return best?.split;
}

/**
 * This function gives the pickers of the study on the boards `train`, each with up to `k` members.
 * - `flat` is the greedy set of all the train boards. `band` is the greedy set of the train boards of the size band, as the portfolio router has it.
 * - `rule` is the best one-feature rule. `near` is the greedy set of the `NEAR` nearest train boards.
 * - `oracle` is the best member of the board itself. It is a bound, not a picker that can run.
 */
export function pickers(train: readonly SelectBoard[], rule: PortfolioRule, k: number): Record<ArmName, Picker> {
  const flat = greedyMembers(train, rule, k);
  const bands = new Map<string, number[]>();
  for (const id of new Set(train.map((b) => portfolioBand(b.nodes).id))) bands.set(id, greedyMembers(train.filter((b) => portfolioBand(b.nodes).id === id), rule, k));
  const split = bestSplit(train, rule, Math.min(k, 3));
  const at = split ? FEATURES.indexOf(split.feature) : -1;
  return {
    shared: () => [],
    flat: () => flat,
    band: (b) => bands.get(portfolioBand(b.nodes).id) ?? flat,
    rule: (b) => (split === undefined ? flat : b.features[at]! < split.threshold ? split.below : split.above),
    near: (b) => greedyMembers(nearestBoards(b.features, train), rule, k),
    oracle: (b) => greedyMembers([b], rule, 1),
  };
}

/** One fold: the boards that train, and the boards that test. */
export interface SelectFold {
  readonly train: readonly SelectBoard[];
  readonly test: readonly SelectBoard[];
}

/** The names of the splits of the study. */
export const SPLITS = ["held-out", "family-out", "unseen"] as const;
/** The name of one split. */
export type SplitName = (typeof SPLITS)[number];

/**
 * This function gives the folds of a split.
 * - `held-out` trains on the members 0 to 6 of each known family, and tests on the members 7 to 9.
 * - `family-out` has one fold for each known family. It trains on the members 0 to 6 of the other families, and tests on each member of the family.
 * - `unseen` trains as `held-out`, and tests on the families that are in no screen set.
 */
export function foldsOf(boards: readonly SelectBoard[], split: SplitName): SelectFold[] {
  const known = boards.filter((b) => b.part === "known");
  const train = known.filter((b) => !SCREEN_V3_HELD_OUT.includes(b.member));
  if (split === "held-out") return [{ train, test: known.filter((b) => SCREEN_V3_HELD_OUT.includes(b.member)) }];
  if (split === "unseen") return [{ train, test: boards.filter((b) => b.part === "unseen") }];
  return [...new Set(known.map((b) => b.family))].map((family) => ({ train: train.filter((b) => b.family !== family), test: known.filter((b) => b.family === family) }));
}

/** This function gives the cost of a member at a node count in ms, on the line between the two nearest sizes of the times. It is `undefined` for a member without times. */
export function costAt(times: MemberTimes, strategy: string, nodes: number): number | undefined {
  const row = times.ms[strategy];
  if (row === undefined) return undefined;
  const cost = (size: number): number => row[String(size)]! + (times.keyMs?.[strategy]?.[String(size)] ?? 0);
  const sizes = times.sizes.filter((s) => row[String(s)] !== undefined);
  if (sizes.length < 2) return sizes.length === 1 ? cost(sizes[0]!) : undefined;
  let hi = sizes.findIndex((s) => s >= nodes);
  hi = hi === -1 ? sizes.length - 1 : Math.max(1, hi);
  const a = sizes[hi - 1]!;
  const b = sizes[hi]!;
  return Math.max(0, cost(a) + ((cost(b) - cost(a)) * (nodes - a)) / (b - a));
}

/** This function keeps the members of an ordered list that fit a time budget. A member that does not fit gives its place to the next one. */
export function withinBudget(set: readonly number[], pool: readonly string[], nodes: number, times: MemberTimes, budgetMs: number): number[] {
  let left = budgetMs;
  return set.filter((i) => {
    const cost = costAt(times, pool[i]!, nodes) ?? Infinity;
    if (cost > left) return false;
    left -= cost;
    return true;
  });
}

/** The limit of an evaluation: a count of members, or a time budget in ms with up to 8 members. */
export type SelectLimit = { readonly k: number } | { readonly budgetMs: number };

/** The limits of the tables. */
export const LIMITS: readonly SelectLimit[] = [{ k: 1 }, { k: 3 }, { budgetMs: 50 }, { budgetMs: 100 }, { budgetMs: 200 }];

/** The comparison of two arms, with the interval of a bootstrap over whole families. */
export interface ArmDifference {
  readonly mean: number;
  readonly low: number;
  readonly high: number;
  /** The count of the families with a better mean, and with a worse mean. */
  readonly families: readonly [better: number, worse: number];
  /** The p of the two-sided sign test over the families. */
  readonly p: number;
}

/** One row of the tables of the study. */
export interface SelectRow {
  readonly split: SplitName;
  readonly rule: PortfolioRule;
  readonly limit: SelectLimit;
  readonly boards: number;
  /** The mean ink saved of each arm over the test boards. */
  readonly mean: Readonly<Record<ArmName, number>>;
  /** The selector `near` minus the portfolio `band`. */
  readonly difference: ArmDifference;
  /** The portfolio `flat` minus the portfolio `band`. It tells if the size band, which is also a feature, helps. */
  readonly flatDifference: ArmDifference;
}

/** This function compares two lists of values over the same boards. The interval draws whole families, because the boards of one family are alike. */
export function compareArms(boards: readonly SelectBoard[], a: readonly number[], b: readonly number[]): ArmDifference {
  const rows = boards.map((board, i) => ({ family: board.family, d: a[i]! - b[i]! }));
  const interval = bootstrapClusters(
    rows,
    (r) => r.family,
    (r) => meanOf(r.map((x) => x.d)),
  );
  const means = [...new Set(rows.map((r) => r.family))].map((f) => meanOf(rows.filter((r) => r.family === f).map((r) => r.d)));
  const better = means.filter((m) => m > 1e-6).length;
  const worse = means.filter((m) => m < -1e-6).length;
  return { mean: r5(meanOf(rows.map((r) => r.d))), low: r5(interval.low), high: r5(interval.high), families: [better, worse], p: better + worse > 0 ? r5(signTest(better, worse, 2)) : 1 };
}

/** This function gives one row of the study. */
export function selectRow(record: SelectRecord, times: MemberTimes, split: SplitName, rule: PortfolioRule, limit: SelectLimit): SelectRow {
  const k = "k" in limit ? limit.k : 8;
  const values: Record<ArmName, number[]> = { shared: [], flat: [], band: [], rule: [], near: [], oracle: [] };
  const boards: SelectBoard[] = [];
  for (const fold of foldsOf(record.boards, split)) {
    const arms = pickers(fold.train, rule, k);
    for (const board of fold.test) {
      boards.push(board);
      for (const arm of ARMS) {
        const set = arms[arm](board);
        values[arm].push(pickValue(board, rule, "k" in limit ? set : arm === "oracle" ? set : withinBudget(set, record.pool, board.nodes, times, limit.budgetMs)));
      }
    }
  }
  const mean = Object.fromEntries(ARMS.map((arm) => [arm, r5(meanOf(values[arm]))])) as Record<ArmName, number>;
  return { split, rule, limit, boards: boards.length, mean, difference: compareArms(boards, values.near, values.band), flatDifference: compareArms(boards, values.flat, values.band) };
}

/** This function gives each row of the study. */
export function selectRows(record: SelectRecord, times: MemberTimes): SelectRow[] {
  return SPLITS.flatMap((split) => (["collection", "all"] as const).flatMap((rule) => LIMITS.map((limit) => selectRow(record, times, split, rule, limit))));
}

/** The result of one hypothesis on one group of test boards. */
export interface HypothesisScore {
  /** The boards where the two arms differ. */
  readonly boards: number;
  /** The share of those boards where the rule names the winner. */
  readonly hit: number;
  /** The share where the arm with the most wins on the train boards is the winner. */
  readonly constant: number;
}

/** The result of one hypothesis. It holds when the rule beats the constant choice on the held-out members and on the unseen families. */
export interface HypothesisResult extends Hypothesis {
  readonly threshold: number;
  readonly train: HypothesisScore;
  readonly heldOut: HypothesisScore;
  readonly unseen: HypothesisScore;
  readonly holds: boolean;
}

/** This function tells which side wins: 1 for the arm, -1 for `shared` and 0 for a tie. More ink saved is better, and fewer crossings and less stretch are better. */
function winnerOf(board: SelectBoard, h: Hypothesis): -1 | 0 | 1 {
  const d = board.arms[h.arm]![h.measure] - board.arms["shared"]![h.measure];
  if (Math.abs(d) <= 1e-6) return 0;
  return d > 0 === (h.measure === "B1") ? 1 : -1;
}

/** This function tests one hypothesis. The threshold comes from the train boards. The side comes from the hypothesis. */
export function testHypothesis(boards: readonly SelectBoard[], h: Hypothesis): HypothesisResult {
  const at = FEATURES.indexOf(h.feature);
  const [fold] = foldsOf(boards, "held-out");
  const { train, test } = fold!;
  const says = (b: SelectBoard, t: number): 1 | -1 => (b.features[at]! < t === (h.side === "below") ? 1 : -1);
  const wins = meanOf(train.map((b) => winnerOf(b, h)));
  const score = (part: readonly SelectBoard[], t: number): HypothesisScore => {
    const live = part.filter((b) => winnerOf(b, h) !== 0);
    const share = (of: (b: SelectBoard) => number): number => r5(meanOf(live.map((b) => (of(b) === winnerOf(b, h) ? 1 : 0))));
    return { boards: live.length, hit: share((b) => says(b, t)), constant: share(() => (wins >= 0 ? 1 : -1)) };
  };
  let threshold = Number.NaN;
  let top = -1;
  for (const t of thresholdsOf(train.map((b) => b.features[at]!))) {
    const { hit } = score(train, t);
    if (hit > top + 1e-9) [threshold, top] = [t, hit];
  }
  const heldOut = score(test, threshold);
  const unseen = score(boards.filter((b) => b.part === "unseen"), threshold);
  return { ...h, threshold: r5(threshold), train: score(train, threshold), heldOut, unseen, holds: heldOut.hit > heldOut.constant && unseen.hit > unseen.constant };
}

/** This function gives the share of the `NEAR` nearest train boards of a held-out board that have its family. A value near 1 means that the features find the generator. */
export function sameFamilyShare(boards: readonly SelectBoard[]): number {
  const [fold] = foldsOf(boards, "held-out");
  return r5(meanOf(fold!.test.map((b) => nearestBoards(b.features, fold!.train).filter((x) => x.family === b.family).length / NEAR)));
}
