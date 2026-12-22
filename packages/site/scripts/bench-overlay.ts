// The first step of the Pages build: it replaces the committed snapshot with the newer record of the branch `bench-data`.
// The committed snapshot stays when the branch is absent or older, and the data gate of the pages then reads its age.
// Start from the root of the repository: `node packages/site/scripts/bench-overlay.ts`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { BenchMeta } from "../src/bench-label.ts";
import { BENCH_BRANCH, newestRecord, type BranchRecord } from "../src/bench-land.ts";
import { RESULT_FILES } from "../src/results-files.ts";
import { fetchDataBranch } from "./data-branch.ts";

/** This function fetches the branch and gives its record, or `undefined` when the remote has no branch. */
function fetchedRecord(): BranchRecord | undefined {
  const branch = fetchDataBranch(BENCH_BRANCH);
  if (branch === undefined) return undefined;
  const metaText = branch.read("bench-meta.json");
  const rowsText = branch.read("bench.json");
  return { metaText, rowsText, meta: JSON.parse(metaText) as BenchMeta, rows: JSON.parse(rowsText) as unknown };
}

const branch = fetchedRecord();
const newest = newestRecord(JSON.parse(readFileSync(join(RESULT_FILES.bench, "bench-meta.json"), "utf8")) as BenchMeta, branch);
if (branch !== undefined && newest.source === "branch") {
  writeFileSync(join(RESULT_FILES.bench, "bench.json"), branch.rowsText);
  writeFileSync(join(RESULT_FILES.bench, "bench-meta.json"), branch.metaText);
}
console.log(newest.line);
