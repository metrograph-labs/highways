/**
 * This script writes the record `graph-shift/1`. The module `graph-shift-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/graph-shift.ts <out.json>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { shiftMoves, shiftRecord, snapRead } from "./graph-shift-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/graph-shift.ts <out.json>");
const record = shiftRecord(shiftMoves(), { on: snapRead(false), off: snapRead(true) });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(record, null, 1)}\n`);
console.log(JSON.stringify({ ...record, moves: undefined }, null, 1));
