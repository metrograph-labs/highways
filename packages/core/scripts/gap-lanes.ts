/**
 * This script writes the record `gap-lanes/1`. The module `gap-lanes-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/gap-lanes.ts <out.json>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { boundRows, laneRecord, laneRows } from "./gap-lanes-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/gap-lanes.ts <out.json>");
const record = laneRecord(laneRows(), boundRows());
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(record, null, 1)}\n`);
console.log(JSON.stringify({ keep: record.keep, bounds: record.bounds }, null, 1));
