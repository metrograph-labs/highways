/**
 * This script writes the record `level-ideas/1`. The module `level-ideas-rows.ts` tells what the record holds.
 * Usage: `node packages/core/scripts/level-ideas.ts [<out.json>]`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { levelRecord } from "./level-ideas-rows.ts";

const out = resolve(process.argv[2] ?? fileURLToPath(new URL("./data/level-ideas/record.json", import.meta.url)));
const record = levelRecord((line) => process.stderr.write(`${line}\n`));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(record, null, 1)}\n`);
process.stdout.write(`${out}\n`);
