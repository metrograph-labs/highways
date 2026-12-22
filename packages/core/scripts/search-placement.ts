/**
 * This script writes the record `search-placement/1`. The module `search-placement-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/search-placement.ts <out.json>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { placementArms, placementRecord, placementRow, SIZE, SLICE_SIZE, storedWindow } from "./search-placement-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/search-placement.ts <out.json>");
const rows = placementArms(SIZE).map((arm) => {
  const from = performance.now();
  const row = placementRow(arm);
  // The time is for the reader of the run only. The record holds no time.
  console.log(`${row.arm}\taspect ${row.aspect}\twork ${row.work}\tmost ${row.mostOnSegment}\tpairs ${row.pairs}\t${Math.round(performance.now() - from)} ms`);
  return row;
});
const record = placementRecord(SIZE, rows, placementArms(SLICE_SIZE).map(placementRow), storedWindow(SIZE).edges.length);
for (const p of record.predictions) console.log(`${p.met ? "met" : "not met"}\t${p.value}\t${p.claim} (${p.limit})`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(record, null, 1)}\n`);
