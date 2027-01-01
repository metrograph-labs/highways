/**
 * This script writes the record of the verdicts of the router `seams`, `scripts/data/seam-verdict/record.json`.
 *
 * Usage: `node packages/core/scripts/seam-verdict.ts [--night <folder>]... [--since <date>] [--tables]`.
 * It screens `seams`, `corners` and `shared` on `screen-v2` and `screen-v3`, which takes approximately one minute. The times of that screen are not in the record.
 * `--night` adds one nightly run of the workflow `Bench`. Give it one time for each night. The folder has the files `bench.json` and `bench-meta.json` of one commit of the branch `bench-data`.
 * `--since` drops each night before that day. Use it after a change of the router. A mean of an old time and a new time has no meaning.
 * `--tables` prints the rows of the tables of `docs/research/CATALOG.md`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { screen, screenInputs, SCREEN_V2, SCREEN_V3 } from "../src/bench/screen/index.ts";
import { cornersRouter, seamsRouter } from "../src/routers/index.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { asRouter, getStrategy } from "../src/strategies/model.ts";
import { seamsStrategy } from "../src/routers/seams/index.ts";
import { boardRow, catalogRows, nightOf, PACKED, PACKED_MEASURES, qualityRows, REGENERATE, ROUTER_MEASURES, timeRows, type Night, type SeamVerdict } from "./seam-verdict-rows.ts";

const FILE = fileURLToPath(new URL("data/seam-verdict/record.json", import.meta.url));
const { values } = parseArgs({ options: { night: { type: "string", multiple: true, default: [] }, since: { type: "string", default: "" }, tables: { type: "boolean", default: false } } });
const json = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

const nights: Night[] = existsSync(FILE) ? [...(json(FILE) as SeamVerdict).nights] : [];
for (const folder of values.night) {
  const night = nightOf(json(join(folder, "bench.json")) as Parameters<typeof nightOf>[0], json(join(folder, "bench-meta.json")) as Parameters<typeof nightOf>[1]);
  if (!nights.some((n) => n.run === night.run)) nights.push(night);
}
nights.splice(0, nights.length, ...nights.filter((n) => n.date >= values.since).sort((a, b) => a.date.localeCompare(b.date)));

const routers = [asRouter(getStrategy(STRATEGIES, "router", "shared")), cornersRouter({ name: "corners" }), seamsRouter({ name: "seams" })];
const packed = screenInputs(SCREEN_V2).filter((i) => i.id.includes(`/${PACKED}/`));
const recordsOf = (set: typeof SCREEN_V2) => screen("router", [seamsStrategy], { set, baselines: ["shared", "corners"] }).records;
const v2 = recordsOf(SCREEN_V2);
const v3 = recordsOf(SCREEN_V3);
const record: SeamVerdict = {
  schema: "seam-verdict/1",
  core: (json(fileURLToPath(new URL("../package.json", import.meta.url))) as { version: string }).version,
  boards: packed.map((i) => boardRow(i, routers)),
  quality: qualityRows(v2.filter((r) => r.input.includes(`/${PACKED}/`)), SCREEN_V2.id, "corners", PACKED_MEASURES),
  families: [
    [v2, SCREEN_V2.id, "corners"],
    [v2, SCREEN_V2.id, "shared"],
    [v3, SCREEN_V3.id, "corners"],
    [v3, SCREEN_V3.id, "shared"],
  ].flatMap(([records, id, base]) => qualityRows(records as typeof v2, id as string, base as string, ROUTER_MEASURES)),
  nights,
  time: nights.length < 2 ? [] : timeRows(nights),
};
writeFileSync(FILE, JSON.stringify(record, null, 1) + "\n");
console.log(`The record is ${FILE}. The command is \`${REGENERATE}\`.`);
if (values.tables) for (const [name, rows] of Object.entries(catalogRows(record))) console.log(`\n${name}\n${rows.join("\n")}`);
