// The read of the key of the edges (`docs/research/KEY-ARMS.md`): `node packages/core/scripts/key-arms.ts [<out file>]`.
// It screens the routers that read the key, `shared` and `trunks`, against `corners` on `screen-v5`, for each value of `edgeKey`.
// The arm `one` gives each edge the same key with the rule `all`. That rule does not read the key, so the boards of `none` are sufficient.
// It prints a table, and it writes the rows to the file. The verdicts are exact on each computer, and the script measures no time.
import { writeFileSync } from "node:fs";
import { keyArmRows, KEY_ARMS } from "./key-arms-rows.ts";

const rows = KEY_ARMS.flatMap((arm) => {
  console.error(`arm ${arm}`);
  return keyArmRows(arm);
});
console.log("| Router | Key | Shared ways | Boards with a way | Guard | Label | Mean gain | p | Families against |");
console.log("|---|---|---:|---:|---|---|---:|---:|---:|");
for (const r of rows) {
  for (const g of r.guards) {
    console.log(`| ${r.router} | ${r.arm} | ${r.ways.ways} | ${r.ways.boards} of ${r.ways.of} | ${g.guard} | ${g.label} | ${g.mean.toFixed(3)} | ${g.p.toFixed(4)} | ${g.against} of ${g.of} |`);
  }
}
const out = process.argv[2];
if (out !== undefined) writeFileSync(out, `{\n "schema": "key-arms/1",\n "rows": [\n${rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n ]\n}\n`);
