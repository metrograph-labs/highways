// The step of `Screen` that puts the stamps of a full read on a branch. The job `stamps-pr` then opens the pull request.
// Start: `node packages/site/scripts/stamps-land.ts <folder>`. The folder holds the artifact `stamps-<sha>`.
// The script writes nothing when one file differs from the committed snapshot in a line that is not the stamp. It then gives the exit code 1.
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stampFault } from "../src/results-data.ts";
import { RESULT_FILES, snapshotFiles } from "../src/results-files.ts";

const dir = process.argv[2];
if (dir === undefined) {
  console.error("Start: node packages/site/scripts/stamps-land.ts <folder of the artifact>");
  process.exit(2);
}
const root = fileURLToPath(new URL("../../../", import.meta.url));
const committed = snapshotFiles(root);
const names = readdirSync(dir).filter((f) => f.endsWith(".json"));
const faults = names.filter((n) => !committed.some((c) => c.name === n)).map((n) => `${n}: the main branch has no such snapshot`);
const changed: { readonly name: string; readonly text: string }[] = [];
for (const { name, text } of committed) {
  if (!names.includes(name)) {
    faults.push(`${name}: the artifact does not hold it`);
    continue;
  }
  const stamped = readFileSync(join(dir, name), "utf8");
  const fault = stampFault(text, stamped);
  if (fault !== undefined) faults.push(`${name}: ${fault}`);
  else if (stamped !== text) changed.push({ name, text: stamped });
}
if (faults.length > 0) {
  for (const f of faults) console.error(`::error::${f}`);
  process.exit(1);
}
for (const c of changed) writeFileSync(join(root, RESULT_FILES.verdicts, c.name), c.text);
console.log(`${changed.length} of ${committed.length} snapshots get a new stamp. No other line changes.`);
const output = process.env["GITHUB_OUTPUT"];
if (output !== undefined) appendFileSync(output, `changed=${changed.length}\n`);
