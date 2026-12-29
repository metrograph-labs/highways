/**
 * This script writes the record `family-hard/1`. The module `family-hard-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/family-hard.ts <family> <out.json>`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { CANDIDATES } from "./family-candidates.ts";
import { hardRecord } from "./family-hard-rows.ts";
import type { OrderRecord } from "./family-order-rows.ts";

const [name, out] = process.argv.slice(2);
const family = CANDIDATES.find((f) => f.name === name);
if (!family || !out) throw new Error(`Usage: node packages/core/scripts/family-hard.ts <${CANDIDATES.map((f) => f.name).join("|")}> <out.json>`);
const order = JSON.parse(readFileSync(new URL("data/family-order/record.json", import.meta.url), "utf8")) as OrderRecord;
const { rows, ...head } = hardRecord(family, order);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]\n}\n`);
