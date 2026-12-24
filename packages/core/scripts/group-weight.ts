// The record of the group term (`groupWeight`): the bundle purity and the ink of each strategy with the compatibility of FDEB, for weights from 0 to 1.
// The run counts and reads no clock, so each machine gives the same record. Write it from the root of the repository: `node packages/core/scripts/group-weight.ts <file>`.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { groupWeightRecord } from "./group-weight-rows.ts";

const OUT = process.argv[2] ?? "out/group-weight/record.json";
const record = groupWeightRecord();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(record, null, 1)}\n`);
for (const r of record.rows) console.log(`${r.strategy} weight ${r.weight}: purity ${r.purity}, ink ${r.ink}`);
