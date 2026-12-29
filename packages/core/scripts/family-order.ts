/**
 * This script writes the record `family-order/1`. The module `family-order-rows.ts` makes it and tells the rule.
 * Usage: `node packages/core/scripts/family-order.ts <out.json>`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BATCH_9 } from "../src/families/batch-9.ts";
import { HIGHWAYS_FAMILIES } from "../src/families/index.ts";
import { CANDIDATES } from "./family-candidates.ts";
import { orderRecord } from "./family-order-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/family-order.ts <out.json>");
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
// The families of today are the ones before the batch, so a later batch does not change this record.
const today = HIGHWAYS_FAMILIES.slice(0, HIGHWAYS_FAMILIES.indexOf(BATCH_9[0]!));
const record = orderRecord(today, CANDIDATES, version, (line) => console.log(line));
mkdirSync(dirname(out), { recursive: true });
// One line for each family keeps the difference of two records small.
const rows = (list: readonly object[]): string => `[\n${list.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]`;
const { today: reads, candidates, placed, ...head } = record;
writeFileSync(out, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "placed": ${rows(placed)},\n "today": ${rows(reads)},\n "candidates": ${rows(candidates)}\n}\n`);
