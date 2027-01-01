/**
 * This script prints the time of one router against `shared`, over nightly runs of the workflow `Bench`. The note of an opt-in router on the compare page needs it.
 *
 * Usage: `node packages/core/scripts/opt-in-times.ts --router <name> --night <folder> --night <folder>...`.
 * Each folder has the files `bench.json` and `bench-meta.json` of one commit of the branch `bench-data`. An interval needs 2 nights or more.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { nightOf, timeLine, timeRows } from "./seam-verdict-rows.ts";

const { values } = parseArgs({ options: { router: { type: "string" }, night: { type: "string", multiple: true, default: [] } } });
const router = values.router;
if (router === undefined) throw new Error("The option --router is missing.");
const json = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const nights = values.night.map((folder) => nightOf(json(join(folder, "bench.json")) as Parameters<typeof nightOf>[0], json(join(folder, "bench-meta.json")) as Parameters<typeof nightOf>[1], router));
if (new Set(nights.map((n) => n.run)).size < nights.length) throw new Error("Two folders have the same run. One night twice makes the interval too small.");
console.log(`The runs are ${nights.map((n) => `${n.run} (${n.date}, core ${n.core})`).join(", ")}.\n`);
console.log(`| Board | Boxes | Time of \`${router}\` against \`shared\` | Interval of 95% | Verdict |\n|---|---:|---:|---:|---|`);
console.log(timeRows(nights).map(timeLine).join("\n"));
