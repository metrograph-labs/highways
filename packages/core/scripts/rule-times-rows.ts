/**
 * The record `rule-times/1`: the times of the solvers of the rule files, from runs of the workflow `Screen` with the modules `screens/rule-times.ts` and `screens/rule-untimed.ts`.
 *
 * - `runs`: the paired time reports of the jobs of each run, and the median time of each router on each board of its screen.
 * - `claims`: the time part of the keep rule of each idea. The bench home gives the outcome: `within` the limit, `beyond` it or `cannot decide`.
 * - `shared`: the time of each router divided by the time of `shared`. The screen gives these times, and they are not paired. So they have no outcome.
 *
 * A time comes only from CI. The functions of this module calculate each claim again from the reports, so a test can do the same.
 */
import { pooledLimitVerdict, type JobRecords, type LimitOutcome } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { aaId, type PairedReport } from "./gates/paired.ts";
import { jobRecords } from "./gates/win-time.ts";

/** The command that writes the record. */
export const REGENERATE = "node packages/core/scripts/rule-times.ts";

/** The time part of one keep rule: the router `arm` needs at most `limit` times the time of `base`. */
export interface RuleClaim {
  /** The id of the idea in `docs/research/ideas/`. */
  readonly idea: string;
  readonly base: string;
  readonly arm: string;
  readonly limit: number;
}

/** The time parts of the keep rules of the solvers. The limits come from the field `screen` of each idea. */
export const RULE_CLAIMS: readonly RuleClaim[] = Object.freeze([
  { idea: "RULE-011", base: "rules-elastic", arm: "rules-moves", limit: 2 },
  { idea: "RULE-022", base: "rules-elastic", arm: "xpbd", limit: 0.5 },
  { idea: "RULE-023", base: "rules-energy", arm: "energy", limit: 2 },
]);

/** The level of the interval of each board, and the share of the boards that a claim needs within the limit. They are the values of the time tail of `promotion.ts`. */
export const CLAIM_LEVEL = 0.95;
export const CLAIM_SHARE = 0.95;

/** The number of jobs that a run needs, each one on its own computer. It is the value `timeJobs` of `promotion.ts`. */
export const RUN_JOBS = 5;

/** The median time of each router on one board of a screen, in milliseconds. The median is over the jobs of the run. */
export interface BoardTimes {
  readonly board: string;
  readonly ms: Readonly<Record<string, number>>;
}

/** One run of the workflow `Screen`. */
export interface TimeRun {
  readonly run: number;
  readonly set: string;
  /** The commit of the run. */
  readonly commit: string;
  readonly reports: readonly PairedReport[];
  readonly boards: readonly BoardTimes[];
}

/** The outcome of one claim on one set. */
export interface ClaimRow extends RuleClaim {
  readonly set: string;
  readonly boards: number;
  /** The median over the boards of the ratio `arm` / `base`. */
  readonly ratio: number;
  /** The largest ratio of a board. */
  readonly largest: number;
  /** The number of boards within the limit, and the number beyond it. */
  readonly within: number;
  readonly beyond: number;
  readonly outcome: LimitOutcome;
}

/** The time of one router divided by the time of `shared` on one set: the median over the boards. */
export interface SharedRow {
  readonly set: string;
  readonly router: string;
  readonly ratio: number;
}

/** The part of the record with the results. The reports are in one compressed file for each run. */
export interface RuleTimes {
  readonly schema: "rule-times/1";
  readonly runs: readonly { readonly run: number; readonly set: string; readonly commit: string; readonly jobs: number; readonly cpus: readonly string[] }[];
  readonly claims: readonly ClaimRow[];
  readonly shared: readonly SharedRow[];
}

const round = (x: number): number => Number(x.toPrecision(4));

/**
 * This function gives the records of the home for one claim: the two arms, and the A/A arm of the base of the reports.
 * The base of a claim can be another arm than the base of the reports. The arms of a round ran in turn on one computer, so each two arms of a round are a pair.
 */
function claimRecords(reports: readonly PairedReport[], claim: RuleClaim): JobRecords[] {
  const noise = jobRecords(reports, aaId(reports[0]!.base), undefined);
  return jobRecords(reports.map((r) => ({ ...r, base: claim.base })), claim.arm, undefined).map((job, i) => ({ ...job, aa: noise[i]!.candidate }));
}

/** This function refuses a run with fewer than `RUN_JOBS` reports, and a run with a report that is not in mode `fresh`. */
function checkJobs({ run, reports }: TimeRun): void {
  if (reports.length < RUN_JOBS) throw new Error(`The run ${run} has ${reports.length} paired time reports, and a run needs ${RUN_JOBS}.`);
  if (reports.some((r) => r.mode !== "fresh")) throw new Error(`The run ${run} has a report that is not in mode fresh.`);
}

/** This function gives the outcome of one claim on one run. A run with fewer than `RUN_JOBS` reports throws. So does a report that is not in mode `fresh`, or that has no such arm. */
export function claimRow(run: TimeRun, claim: RuleClaim): ClaimRow {
  checkJobs(run);
  for (const r of run.reports) for (const arm of [claim.base, claim.arm, aaId(r.base)]) if (!r.arms.includes(arm)) throw new Error(`The run ${run.run} has a report with no time of ${arm}.`);
  const { pooled, outcome } = pooledLimitVerdict(claimRecords(run.reports, claim), { limit: claim.limit, caseLevel: CLAIM_LEVEL, share: CLAIM_SHARE });
  const ratios = pooled.cases.map((c) => c.ratio);
  const of = (word: LimitOutcome): number => pooled.cases.filter((c) => c.outcome === word).length;
  return { ...claim, set: run.set, boards: ratios.length, ratio: round(median(ratios)), largest: round(Math.max(...ratios)), within: of("within"), beyond: of("beyond"), outcome };
}

/** This function gives the median time of each router on each board, from the lines of `screen.jsonl` of each job. */
export function boardTimes(jobs: readonly (readonly { readonly input: string; readonly strategy: string; readonly ms: number; readonly skipped?: string }[])[]): BoardTimes[] {
  const times = new Map<string, Map<string, number[]>>();
  for (const { input, strategy, ms, skipped } of jobs.flat()) {
    // A skipped router has the time 0 in the screen. It is no time, so `sharedRows` throws for that board.
    if (skipped !== undefined) continue;
    const board = times.get(input) ?? new Map<string, number[]>();
    times.set(input, board);
    board.set(strategy, [...(board.get(strategy) ?? []), ms]);
  }
  return [...times].map(([board, of]) => ({ board, ms: Object.fromEntries([...of].map(([router, ms]) => [router, round(median(ms))])) }));
}

/** This function gives the time of each router of a run divided by the time of `shared`, in the order of the boards. A router with no time on one of the boards throws. */
export function sharedRows(run: TimeRun): SharedRow[] {
  const routers = [...new Set(run.boards.flatMap((b) => Object.keys(b.ms)))].filter((r) => r !== "shared");
  return routers.map((router) => {
    const ratios = run.boards.map(({ board, ms }) => {
      if (ms["shared"] === undefined || ms[router] === undefined) throw new Error(`The board ${board} has no time of ${router} and of shared.`);
      return ms[router] / ms["shared"];
    });
    return { set: run.set, router, ratio: round(median(ratios)) };
  });
}

/** This function gives the kept runs with the added runs. An added run replaces a kept run of the same number. */
export function withRuns(kept: readonly TimeRun[], added: readonly TimeRun[]): TimeRun[] {
  return [...new Map([...kept, ...added].map((r) => [r.run, r])).values()];
}

/**
 * This function tells if a claim reads a run: a report of the run has one of its two arms.
 * A run of other routers gives only its rows of `shared`. A run with one of the two arms goes to `claimRow`, which refuses it.
 */
function reads(claim: RuleClaim, run: TimeRun): boolean {
  return run.reports.some((r) => r.arms.includes(claim.arm) || r.arms.includes(claim.base));
}

/** This function gives the record of the runs, in the order of their sets. Each run needs its `RUN_JOBS` reports, also a run that no claim reads. */
export function ruleTimes(runs: readonly TimeRun[]): RuleTimes {
  for (const run of runs) checkJobs(run);
  const sorted = [...runs].sort((a, b) => a.set.localeCompare(b.set) || a.run - b.run);
  return {
    schema: "rule-times/1",
    runs: sorted.map(({ run, set, commit, reports }) => ({ run, set, commit, jobs: reports.length, cpus: [...new Set(reports.map((r) => r.env.cpu))].sort() })),
    claims: RULE_CLAIMS.flatMap((claim) => sorted.filter((run) => reads(claim, run)).map((run) => claimRow(run, claim))),
    shared: sorted.flatMap(sharedRows),
  };
}

/** This function gives the rows of the two tables of the catalog. With two runs of one set, a router has the time of the last run. */
export function timeTables(record: RuleTimes): { readonly claims: readonly string[]; readonly shared: readonly string[] } {
  const sets = [...new Set(record.shared.map((r) => r.set))];
  const routers = [...new Set(record.shared.map((r) => r.router))];
  return {
    claims: record.claims.map((c) => `| ${c.idea} | \`${c.arm}\` / \`${c.base}\` | ${c.limit} | \`${c.set}\` | ${c.ratio.toFixed(2)} | ${c.largest.toFixed(2)} | ${c.within} of ${c.boards} | ${c.outcome} |`),
    shared: routers.map((router) => `| \`${router}\` | ${sets.map((set) => record.shared.findLast((r) => r.set === set && r.router === router)?.ratio.toFixed(2) ?? "no read").join(" | ")} |`),
  };
}
