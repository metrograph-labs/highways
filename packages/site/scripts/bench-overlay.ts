// The first step of the Pages build: it replaces the committed snapshot with the newer record of the branch `bench-data`.
// The committed snapshot stays when the branch is absent or older, and the data gate of the pages then reads its age.
// Start from the root of the repository: `node packages/site/scripts/bench-overlay.ts`.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readBranchRecord } from "../src/bench-branch.ts";
import type { BenchMeta } from "../src/bench-label.ts";
import { BENCH_BRANCH, newestRecord, type BranchRecord } from "../src/bench-land.ts";
import { RESULT_FILES } from "../src/results-files.ts";

/** This function fetches the branch and gives its record, or `undefined` when the remote has no branch. */
function fetchedRecord(): BranchRecord | undefined {
  try {
    execFileSync("git", ["fetch", "--depth", "1", "origin", BENCH_BRANCH], { stdio: "pipe" });
  } catch {
    return undefined;
  }
  return readBranchRecord(".", "FETCH_HEAD");
}

const branch = fetchedRecord();
const newest = newestRecord(JSON.parse(readFileSync(join(RESULT_FILES.bench, "bench-meta.json"), "utf8")) as BenchMeta, branch);
if (branch !== undefined && newest.source === "branch") {
  writeFileSync(join(RESULT_FILES.bench, "bench.json"), branch.rowsText);
  writeFileSync(join(RESULT_FILES.bench, "bench-meta.json"), branch.metaText);
}
console.log(newest.line);
