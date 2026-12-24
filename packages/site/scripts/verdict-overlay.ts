// A step before the Pages build: it writes the newest stamps of the branch `verdict-data` into the committed verdict snapshots.
// A committed snapshot stays when the branch is absent, not later, or from other rows. The data gate of the pages then reads its age.
// Start from the root of the repository: `node packages/site/scripts/verdict-overlay.ts`.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { isSnapshotFile } from "../src/results-data.ts";
import { RESULT_FILES, snapshotFiles } from "../src/results-files.ts";
import { overlayStamps, VERDICT_BRANCH } from "../src/verdict-land.ts";
import { fetchDataBranch } from "./data-branch.ts";

const branch = fetchDataBranch(VERDICT_BRANCH);
if (branch === undefined) {
  console.log(`The branch ${VERDICT_BRANCH} gives nothing, so the committed stamps stay.`);
} else {
  const outcomes = overlayStamps(
    snapshotFiles("."),
    branch.names.filter(isSnapshotFile).map((name) => ({ name, text: branch.read(name) })),
  );
  for (const o of outcomes) if (o.status === "stamped") writeFileSync(join(RESULT_FILES.verdicts, o.name), o.text);
  const stamped = outcomes.filter((o) => o.status === "stamped").length;
  console.log(`${stamped} of ${outcomes.length} verdict snapshots get a later stamp of the branch ${VERDICT_BRANCH}.`);
  for (const o of outcomes) if (o.status === "other rows" || o.status === "no read") console.log(`- ${o.name}: ${o.status}, so the committed stamp stays.`);
}
