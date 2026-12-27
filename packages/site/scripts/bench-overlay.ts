// The first step of the Pages build: it replaces the committed snapshot with the newer record of the branch `bench-data`.
// Then it reads the two served files through the reader of the pages, and a field that the pages cannot read stops the build.
// The committed snapshot stays when the branch is absent or older, and the data gate of the pages then reads its age.
// Start from the root of the repository: `node packages/site/scripts/bench-overlay.ts`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readServedSet, servedSetLines } from "@mark1russell7/site-pages/served-data";
import { branchRecord, newestRecord } from "../src/bench-branch.ts";
import type { BenchMeta } from "../src/bench-label.ts";
import { BENCH_BRANCH } from "../src/bench-land.ts";
import { BENCH_FILES, BENCH_READERS } from "../src/bench-rows.ts";
import { RESULT_FILES } from "../src/results-files.ts";
import { fetchDataBranch } from "./data-branch.ts";

const data = fetchDataBranch(BENCH_BRANCH);
const branch = data && branchRecord(data.read("bench-meta.json"), data.read("bench.json"));
const newest = newestRecord(JSON.parse(readFileSync(join(RESULT_FILES.bench, "bench-meta.json"), "utf8")) as BenchMeta, branch);
if (branch !== undefined && newest.source === "branch") {
  writeFileSync(join(RESULT_FILES.bench, "bench.json"), branch.rowsText);
  writeFileSync(join(RESULT_FILES.bench, "bench-meta.json"), branch.metaText);
}
console.log(newest.line);

// The build reads the files that the site serves, and not only the files of the branch. A fault stops the build before the page gets the file.
const served = readServedSet(new Map(BENCH_FILES.map((name) => [name, readFileSync(join(RESULT_FILES.bench, name), "utf8")])), BENCH_READERS);
for (const line of servedSetLines(served)) console.log(line);
if (served.faults.length > 0) process.exitCode = 1;
