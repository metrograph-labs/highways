/// <reference types="node" />
// The record of the branch `bench-data` in a git checkout. Only a build, a script or a test reads this module, because it starts git.
import { execFileSync } from "node:child_process";
import type { BenchMeta } from "./bench-label.ts";
import { BENCH_BRANCH, type BranchRecord } from "./bench-land.ts";
import { recordFault } from "./bench-rows.ts";

/** The ref of the branch in a checkout with each branch, as the checkout of CI with `fetch-depth: 0`. */
export const BENCH_REF = `refs/remotes/origin/${BENCH_BRANCH}`;

/** This function gives the record of the texts of its two files. */
export function branchRecord(metaText: string, rowsText: string): BranchRecord {
  return { metaText, rowsText, meta: JSON.parse(metaText) as BenchMeta };
}

/**
 * This function reads the record of a ref. It gives `undefined` when the checkout has no such ref. It starts no fetch.
 *
 * @param root - A folder of the checkout.
 * @param ref - The ref with `bench.json` and `bench-meta.json`. The default is the branch `bench-data` of `origin`.
 */
export function readBranchRecord(root: string, ref: string = BENCH_REF): BranchRecord | undefined {
  const git = (...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  try {
    git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
  } catch {
    return undefined;
  }
  return branchRecord(git("show", `${ref}:bench-meta.json`), git("show", `${ref}:bench.json`));
}

/** The record that a reader takes, with its source and one line for the log. */
export interface NewestRecord {
  readonly meta: BenchMeta;
  readonly source: "branch" | "committed";
  readonly line: string;
}

/**
 * This function gives the newest record: the record of the branch when its run is later, or else the committed snapshot.
 * The Pages build and the test of the lag use this one rule. A bad record on the branch gives an error,
 * but not when the committed snapshot is as new. No page gets the record of the branch then, so the line tells the fault and the build continues.
 *
 * @param committed - The committed `bench-meta.json`.
 * @param branch - The record of the branch, or `undefined` when the checkout has no branch.
 */
export function newestRecord(committed: BenchMeta, branch: BranchRecord | undefined): NewestRecord {
  if (branch === undefined) return { meta: committed, source: "committed", line: `The branch ${BENCH_BRANCH} gives nothing, so the committed snapshot stays.` };
  const fault = recordFault(branch.rowsText, branch.metaText);
  if (Date.parse(branch.meta.time ?? "") <= Date.parse(committed.time ?? "")) {
    const line = `The committed snapshot is not older than run ${branch.meta.run}, so it stays.`;
    return { meta: committed, source: "committed", line: fault === undefined ? line : `${line} The record of the branch is bad.\n${fault}` };
  }
  if (fault !== undefined) throw new Error(`The branch ${BENCH_BRANCH} holds a bad record.\n${fault}`);
  // The time of a good record is valid, so its run is later than the snapshot.
  return { meta: branch.meta, source: "branch", line: `The reader takes run ${branch.meta.run} of the branch ${BENCH_BRANCH}.` };
}
