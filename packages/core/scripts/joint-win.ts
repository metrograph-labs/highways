/**
 * This script writes the record `joint-win/1`. The module `joint-win-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/joint-win.ts <out.json> [families, with commas]`. It routes 600 boards with 11 routers, so it takes some minutes on one core.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { CLAIM_SEEDS, FAMILIES, jointRecord, jointText, readJoint, SEEN_SEEDS } from "./joint-win-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/joint-win.ts <out.json> [families]");
const families = process.argv[3]?.split(",") ?? FAMILIES;
const start = performance.now();
const log = (line: string): void => console.log(`${((performance.now() - start) / 1000).toFixed(0)} s ${line}`);
const record = jointRecord(readJoint(families, CLAIM_SEEDS, log), readJoint(families, SEEN_SEEDS));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, jointText(record));
for (const [name, read] of [["with route.through", record.summary.whole.with], ["without route.through", record.summary.whole.without]] as const)
  for (const r of read.rows) console.log(`${name}: ${r.router} ${r.verdict}${r.dominatedBy.length ? `, dominated by ${r.dominatedBy.join(", ")}` : ""}${r.notAhead.length ? `, not ahead on ${r.notAhead.join(", ")}` : ""}${r.equalledBy.length ? `, equal to ${r.equalledBy.join(", ")}` : ""}`);
console.log(`Families won: ${JSON.stringify(record.summary.familiesWon)}. No win: ${record.summary.familiesWithNoWin.join(", ") || "none"}.`);
