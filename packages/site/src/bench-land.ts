// The rules of the branch `bench-data`. The nightly run of `Bench` lands its record on that branch, and the Pages build reads it.
import type { BenchMeta } from "./bench-label.ts";
import { recordFault } from "./bench-rows.ts";

/** The name of the branch that holds the newest record. */
export const BENCH_BRANCH = "bench-data";

/** The facts of one run of `Bench`. */
export interface BenchRun {
  readonly run: number;
  readonly sha: string;
  /** The start of the run in UTC. The data gate of the pages counts the age from this time. */
  readonly time: string;
  /** The version of the engine at the commit of the run. */
  readonly core: string;
  /** The largest fixture of the run, in nodes. */
  readonly max: number;
}

/** This function gives the fields of `bench-meta.json` of a run. */
export function metaOfRun(run: BenchRun): BenchMeta {
  return { run: run.run, sha: run.sha, date: run.time.slice(0, 10), time: run.time, core: run.core, max: run.max };
}

/** This function tells if `next` comes from a later run than `current`. A record with no valid time is not later than a record. */
export function isLaterRecord(next: BenchMeta, current: BenchMeta | undefined): boolean {
  const at = (meta: BenchMeta | undefined): number => Date.parse(meta?.time ?? "");
  if (Number.isNaN(at(next))) return false;
  return Number.isNaN(at(current)) || at(next) > at(current);
}

/** The record of the branch: the two files as text, and the facts of the run. */
export interface BranchRecord {
  readonly metaText: string;
  readonly rowsText: string;
  readonly meta: BenchMeta;
}

/** The record that a reader takes, with its source and one line for the log. */
export interface NewestRecord {
  readonly meta: BenchMeta;
  readonly source: "branch" | "committed";
  readonly line: string;
}

/**
 * This function gives the newest record: the record of the branch when its run is later, or else the committed snapshot.
 * The Pages build and the test of the lag use this one rule. A bad record on the branch gives an error.
 *
 * @param committed - The committed `bench-meta.json`.
 * @param branch - The record of the branch, or `undefined` when the checkout has no branch.
 */
export function newestRecord(committed: BenchMeta, branch: BranchRecord | undefined): NewestRecord {
  if (branch === undefined) return { meta: committed, source: "committed", line: `The branch ${BENCH_BRANCH} gives nothing, so the committed snapshot stays.` };
  const fault = recordFault(branch.rowsText, branch.metaText);
  if (fault !== undefined) throw new Error(`The branch ${BENCH_BRANCH} holds a bad record.\n${fault}`);
  if (isLaterRecord(branch.meta, committed)) return { meta: branch.meta, source: "branch", line: `The reader takes run ${branch.meta.run} of the branch ${BENCH_BRANCH}.` };
  return { meta: committed, source: "committed", line: `The committed snapshot is not older than run ${branch.meta.run}, so it stays.` };
}
