/**
 * This script writes the record `move-others/1`. The module `move-others-rows.ts` makes the rows and tells what they hold.
 * The first argument is the out file. The record holds no time, so a local run gives the same record as a run in CI.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { MEMBER_SETS, moveRows, readSet, SCHEMA, sliceRows } from "./move-others-rows.ts";

const OUT = process.argv[2] ?? "out/move-others.json";
const sets = MEMBER_SETS.map((members) => readSet(members, undefined, (line) => console.log(line)));
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify({ schema: SCHEMA, boards: sets.reduce((n, s) => n + s.reads.length, 0), sets: MEMBER_SETS.length, ...moveRows(sets), slice: sliceRows() }, null, 1)}\n`);
