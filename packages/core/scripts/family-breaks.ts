/**
 * This script writes the record `family-breaks/1` of the candidates of batch 10. The module `family-breaks-rows.ts` makes it and has the predictions.
 * Usage: `node packages/core/scripts/family-breaks.ts <out.json>`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { breaksRecord } from "./family-breaks-rows.ts";
import { CANDIDATES_10 } from "./family-candidates.ts";
import { ORDER_ROUTERS } from "./family-order-rows.ts";

const out = process.argv[2];
if (!out) throw new Error("Usage: node packages/core/scripts/family-breaks.ts <out.json>");
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
const { rows, ...head } = breaksRecord(CANDIDATES_10, ORDER_ROUTERS.map((r) => ({ ...r.router, name: r.name })), version, (line) => console.log(line));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]\n}\n`);
