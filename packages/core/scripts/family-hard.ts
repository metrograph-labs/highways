/**
 * This script writes the record `family-hard/1`. The module `family-hard-rows.ts` makes it and tells what it holds.
 * Usage: `node packages/core/scripts/family-hard.ts <family> <out.json> [batch]`. The batch is 9 or 10, and the default is 9. Each batch has its own families of today.
 *
 * The first read of batch 10 put no candidate in. The limit had gone up from 0.091 to 0.1154, and the farthest candidate, `treemap`, had the distance 0.0957.
 * The limit stays. The search of this script looks for other defaults of the four farthest candidates, as it did for `snare` in batch 9. The other five are not searched.
 *
 * The predictions, from before the four searches:
 * 1. After its search, each of the four is above the limit on the 20 seeds of the order record, which the search does not read.
 * 2. The distance on these 20 seeds is smaller than the best distance of the search, for each of the four.
 * 3. `macro-pins` is the farthest one.
 *
 * The results: 1 and 2 are right for each of the four. 3 is wrong, because `treemap` has the distance 0.527 and `macro-pins` has 0.350.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { CANDIDATES, CANDIDATES_10 } from "./family-candidates.ts";
import { EVALUATIONS, hardRecord, REGENERATE, regenerate10 } from "./family-hard-rows.ts";
import type { OrderRecord } from "./family-order-rows.ts";

const [name, out, batch = "9"] = process.argv.slice(2);
const candidates = batch === "10" ? CANDIDATES_10 : CANDIDATES;
const family = candidates.find((f) => f.name === name);
if (!family || !out) throw new Error(`Usage: node packages/core/scripts/family-hard.ts <${candidates.map((f) => f.name).join("|")}> <out.json> [9|10]`);
const order = JSON.parse(readFileSync(new URL(`data/family-order/${batch === "10" ? "batch-10" : "record"}.json`, import.meta.url), "utf8")) as OrderRecord;
const { rows, ...head } = hardRecord(family, order, EVALUATIONS, batch === "10" ? regenerate10(family.name) : REGENERATE);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]\n}\n`);
