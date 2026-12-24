/// <reference types="node" />
// The snapshots of the branch `verdict-data` in a git checkout. Only a build, a script or a test reads this module, because it starts git.
import { execFileSync } from "node:child_process";
import { isSnapshotFile } from "./results-data.ts";
import { snapshotFiles } from "./results-files.ts";
import { overlayStamps, VERDICT_BRANCH, type OverlayOutcome, type SnapshotFile } from "./verdict-land.ts";

/** The ref of the branch in a checkout with each branch, as the checkout of CI with `fetch-depth: 0`. */
export const VERDICT_REF = `refs/remotes/origin/${VERDICT_BRANCH}`;

/**
 * This function reads the landed snapshots of a ref. It gives `undefined` when the checkout has no such ref. It starts no fetch.
 *
 * @param root - A folder of the checkout.
 * @param ref - The ref with the snapshots. The default is the branch `verdict-data` of `origin`.
 */
export function readLandedSnapshots(root: string, ref: string = VERDICT_REF): SnapshotFile[] | undefined {
  const git = (...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  try {
    git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
  } catch {
    return undefined;
  }
  const names = git("ls-tree", "--name-only", "--full-tree", ref).split("\n").filter(isSnapshotFile);
  return names.map((name) => ({ name, text: git("show", `${ref}:${name}`) }));
}

/** The committed snapshots with the later stamps of the branch, and one line for the log. */
export interface NewestSnapshots {
  readonly snapshots: readonly OverlayOutcome[];
  readonly line: string;
}

/**
 * This function gives the committed snapshots with the later stamps of the branch, by the rule of the Pages build (STAMP-PR).
 * The rows are always the committed rows. A snapshot whose rows changed after the read keeps its committed stamp.
 */
export function newestSnapshots(root: string, landed: readonly SnapshotFile[] | undefined = readLandedSnapshots(root)): NewestSnapshots {
  const snapshots = overlayStamps(snapshotFiles(root), landed ?? []);
  if (landed === undefined) return { snapshots, line: `the checkout has no branch ${VERDICT_BRANCH}, so the committed stamps stay` };
  const stamped = snapshots.filter((s) => s.status === "stamped").length;
  return { snapshots, line: `${stamped} of ${snapshots.length} verdict snapshots get a later stamp of the branch ${VERDICT_BRANCH}` };
}
