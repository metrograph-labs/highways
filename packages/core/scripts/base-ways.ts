// The statement of the ways of the base of a snapshot: `node scripts/base-ways.ts <snapshot.json ...>`.
// A verdict of the workflow `Screen` has the field `baseWays` in its header. A snapshot from before that field has none.
// The script runs only the base on the boards of the set, and it writes the field into the header of each file. The rows and the stamp stay as they are.
// A count is exact and it measures no time, so the read does not need CI.
import { readFileSync, writeFileSync } from "node:fs";
import { screen, SCREEN_SETS, type ScreenStep } from "../src/bench/screen/index.ts";
import { baseWays, baseWaysLine } from "./screen-verdict.ts";

for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, "utf8");
  const { set, step, base } = JSON.parse(text) as { readonly set: string; readonly step: ScreenStep; readonly base: string };
  const known = SCREEN_SETS[set];
  if (known === undefined) throw new Error(`The file ${file} names the set "${set}", and no set has that id.`);
  // The base of the step `highway` is a router of the screen, not a highway strategy.
  const run = step === "highway" ? "router" : step;
  const ways = baseWays(screen(run, [base], { set: known, baseline: false }).records, base);
  if (ways === undefined) throw new Error(`The base "${base}" of ${file} has no read of its ways.`);
  const kept = text.replace(/^ {2}"baseWays": .*\n/m, "");
  const out = kept.replace(/^ {2}"rows": \[/m, (rows) => `  "baseWays": ${JSON.stringify(ways)},\n${rows}`);
  if (out === kept) throw new Error(`The file ${file} has no line of its rows.`);
  writeFileSync(file, out);
  console.log(`${set} ${step}: ${baseWaysLine(base, ways)}`);
}
