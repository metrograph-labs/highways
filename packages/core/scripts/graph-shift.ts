/**
 * This script writes the record `graph-shift/2`. The module `graph-shift-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/graph-shift.ts <out.json>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { GRID_ROUTERS, shiftMoves, shiftRecord, snapRead } from "./graph-shift-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/graph-shift.ts <out.json>");
const record = shiftRecord(shiftMoves(), GRID_ROUTERS.map((by) => ({ on: snapRead(by, false), off: snapRead(by, true) })));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(record, null, 1)}\n`);
console.log(JSON.stringify({ ...record, moves: undefined }, null, 1));
