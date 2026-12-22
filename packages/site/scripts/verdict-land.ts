// The step of `Screen` that prepares a full read for the branch `verdict-data`. It writes the stamped snapshots, or it stops with the reason.
// Start: `node packages/site/scripts/verdict-land.ts <stamps> <tree> <run>`.
// The folder `stamps` holds the artifact `stamps-<sha>` of the run, and the folder `tree` holds the branch.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { snapshotsOf } from "../src/snapshot-files.ts";
import { landFault } from "../src/verdict-land.ts";

const [stamps, tree, run] = process.argv.slice(2);
if (stamps === undefined || tree === undefined || run === undefined) throw new Error("Give the folder of the stamps, the tree and the run.");

const files = snapshotsOf(stamps);
const fault = landFault(files, Number(run), snapshotsOf(tree));
if (fault !== undefined) throw new Error(fault);
for (const f of files) writeFileSync(join(tree, f.name), f.text);
console.log(`The ${files.length} snapshots of run ${run} land.`);
