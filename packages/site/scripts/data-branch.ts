// The read of a data branch of the repository, for the steps before the Pages build. `Bench` and `Screen` push their records to such branches.
// Start the scripts that use it from the root of the repository.
import { execFileSync } from "node:child_process";

/** The files of a data branch at its newest commit. */
export interface DataBranch {
  /** The names of the files at the top of the branch. */
  readonly names: readonly string[];
  /** This function gives the text of a file. */
  readonly read: (name: string) => string;
}

/** This function fetches a data branch of `origin`. It gives `undefined` when the fetch gives nothing, for example before the first landing. */
export function fetchDataBranch(branch: string): DataBranch | undefined {
  try {
    execFileSync("git", ["fetch", "--depth", "1", "origin", branch], { stdio: "pipe" });
  } catch {
    return undefined;
  }
  const git = (args: readonly string[]): string => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  // The next fetch moves FETCH_HEAD, so the reader keeps the commit.
  const commit = git(["rev-parse", "FETCH_HEAD"]).trim();
  return {
    names: git(["ls-tree", "--name-only", commit]).split("\n").filter((name) => name !== ""),
    read: (name) => git(["show", `${commit}:${name}`]),
  };
}
