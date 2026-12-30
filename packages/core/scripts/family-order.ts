/**
 * This script writes the record `family-order/1`. The module `family-order-rows.ts` makes it and tells the rule.
 * Usage: `node packages/core/scripts/family-order.ts <out.json> [batch]`. The batch is 9 or 10, and the default is 9.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BATCH_9 } from "../src/families/batch-9.ts";
import { HIGHWAYS_FAMILIES } from "../src/families/index.ts";
import { CANDIDATES, CANDIDATES_10 } from "./family-candidates.ts";
import { BATCH_10_SIZE, nextRecord, orderRecord, type OrderRecord } from "./family-order-rows.ts";

const [out, batch = "9"] = process.argv.slice(2);
if (!out || !["9", "10"].includes(batch)) throw new Error("Usage: node packages/core/scripts/family-order.ts <out.json> [9|10]");
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
// The families of today are the ones before the batch, so a later batch does not change this record.
const today = HIGHWAYS_FAMILIES.slice(0, HIGHWAYS_FAMILIES.indexOf(BATCH_9[0]!));
const log = (line: string): void => console.log(line);
const before = (): OrderRecord => JSON.parse(readFileSync(new URL("data/family-order/record.json", import.meta.url), "utf8")) as OrderRecord;
const record = batch === "9" ? orderRecord(today, CANDIDATES, version, log) : nextRecord(before(), CANDIDATES_10, version, BATCH_10_SIZE, log);
mkdirSync(dirname(out), { recursive: true });
// One line for each family keeps the difference of two records small.
const rows = (list: readonly object[]): string => `[\n${list.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]`;
const { today: reads, candidates, placed, ...head } = record;
writeFileSync(out, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "placed": ${rows(placed)},\n "today": ${rows(reads)},\n "candidates": ${rows(candidates)}\n}\n`);
