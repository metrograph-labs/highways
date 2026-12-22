/// <reference types="node" />
// The record of the branch `bench-data` in a git checkout. Only a build, a script or a test reads this module, because it starts git.
import { execFileSync } from "node:child_process";
import type { BenchMeta } from "./bench-label.ts";
import { BENCH_BRANCH, type BranchRecord } from "./bench-land.ts";

/** The ref of the branch in a checkout with each branch, as the checkout of CI with `fetch-depth: 0`. */
export const BENCH_REF = `refs/remotes/origin/${BENCH_BRANCH}`;

/** This function gives the record of the texts of its two files. */
export function branchRecord(metaText: string, rowsText: string): BranchRecord {
  return { metaText, rowsText, meta: JSON.parse(metaText) as BenchMeta, rows: JSON.parse(rowsText) as unknown };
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
