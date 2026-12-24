/**
 * This script writes the record `route-tie/1`. The module `route-tie-rows.ts` makes the rows and tells what the record holds.
 * Usage: `node packages/core/scripts/route-tie.ts <out.json>`. A child arm has the usage `route-tie.ts --arm <out.json> <options as JSON>`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { HIGHWAYS_FAMILIES } from "../src/families/index.ts";
import { CHANGED } from "./route-tie-hook.ts";
import {
  armRows,
  BEFORE,
  CHOSEN,
  FLOORS,
  measureFloors,
  NAMES,
  keyRow,
  REGENERATE,
  routerRow,
  SCHEMA,
  SEEDS,
  shiftKinds,
  shiftOf,
  SHIFT,
  sliceRows,
  TABLE_ROUTER,
  TOLERANCES,
  toleranceRow,
  VECTORS,
  type ArmOptions,
  type ArmRow,
  type RouteTieRecord,
  type Side,
} from "./route-tie-rows.ts";

const SCRIPT = fileURLToPath(import.meta.url);
const HOOK = join(dirname(SCRIPT), "route-tie-hook.ts");

if (process.argv[2] === "--arm") {
  writeFileSync(process.argv[3]!, JSON.stringify(armRows(JSON.parse(process.argv[4]!) as ArmOptions)));
} else {
  const out = process.argv[2];
  if (!out) throw new Error("Usage: node packages/core/scripts/route-tie.ts <out.json>");
  const temp = mkdtempSync(join(tmpdir(), "route-tie-"));

  /** This function writes one file of the search before the rule into the folder of the arms. A checkout with one commit fetches it first. */
  const beforeFile = (name: string): void => {
    const show = (): ReturnType<typeof spawnSync> => spawnSync("git", ["show", `${BEFORE}:packages/core/${name}`], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    let shown = show();
    if (shown.status !== 0) {
      spawnSync("git", ["fetch", "--depth", "1", "https://github.com/metrograph-labs/highways", BEFORE], { encoding: "utf8" });
      shown = show();
    }
    if (shown.status !== 0) throw new Error(`The script cannot read the commit ${BEFORE}: ${String(shown.stderr)}`);
    writeFileSync(join(temp, basename(name)), String(shown.stdout));
  };
  for (const name of CHANGED) beforeFile(name);

  let count = 0;
  /** This function runs one arm in a fresh process, with its own text of the search. */
  const arm = (hook: { readonly before?: boolean; readonly tie?: number; readonly floor?: number; readonly key?: "index" }, options: ArmOptions): ArmRow[] => {
    const file = join(temp, `arm-${count++}.json`);
    const env: NodeJS.ProcessEnv = { ...process.env, ROUTE_TIE_HOOK: "1" };
    if (hook.before) env["ROUTE_TIE_BEFORE"] = temp;
    if (hook.tie !== undefined) env["ROUTE_TIE_TIE"] = String(hook.tie);
    if (hook.key !== undefined) env["ROUTE_TIE_KEY"] = hook.key;
    if (hook.floor !== undefined && hook.floor !== 1) env["ROUTE_TIE_FLOOR"] = String(hook.floor);
    const child = spawnSync(process.execPath, ["--import", pathToFileURL(HOOK).href, SCRIPT, "--arm", file, JSON.stringify(options)], { env, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    if (child.status !== 0) throw new Error(`The arm ${JSON.stringify(hook)} failed: ${child.stderr}`);
    const rows = JSON.parse(readFileSync(file, "utf8")) as ArmRow[];
    rmSync(file);
    return rows;
  };

  const shifts = VECTORS.map((name) => shiftOf(name));
  const table: ArmOptions = { routers: [TABLE_ROUTER] };

  const chosen = arm({ tie: CHOSEN }, table);
  const tolerances = TOLERANCES.map((tie) => {
    console.log(`The table: the distance ${tie}.`);
    return toleranceRow(
      tie,
      chosen,
      arm({ tie }, table),
      FLOORS.slice(1).map((floor) => arm({ tie, floor }, table)),
      shifts.map((shift) => arm({ tie }, { ...table, shift })),
    );
  });

  const all: ArmOptions = { routers: NAMES };
  const side = (hook: { readonly before?: boolean; readonly key?: "index" }, options: ArmOptions): Side => ({
    // The law reads the routes alone, so only the arm at the floor 1 and the shifts read the measures.
    floors: FLOORS.map((floor) => arm({ ...hook, floor }, floor === 1 ? options : all)),
    shifts: shifts.map((shift) => arm(hook, { ...options, shift })),
  });
  console.log("The routers: the search before the rule.");
  // The search before the rule also reads the measures, so the table of the keys compares the quality with it.
  const old = side({ before: true }, { ...all, measures: true });
  console.log("The routers: the rule with the key index, with the measures.");
  const index = side({ key: "index" }, { ...all, measures: true });
  console.log("The routers: the search with the rule, with the measures.");
  const now = side({}, { ...all, measures: true });

  const record: RouteTieRecord = {
    schema: SCHEMA,
    regenerate: REGENERATE,
    before: BEFORE,
    chosen: CHOSEN,
    shift: SHIFT,
    vectors: [...VECTORS],
    boards: HIGHWAYS_FAMILIES.length * SEEDS,
    choice: "The distance 1e-9 is a choice from the table. It stands far above the rounding of a sum of lengths. Each distance of the table from 1e-12 to 1e-3 gives the same routes and holds the law. The distance 0 breaks the law.",
    predictionNote:
      "The outcome routes-moved-under-8pct-of-routes named no router, so it reads against the widest row. That row is shared-all with 5.1 % of its routes, so the outcome holds on each router.",
    tolerances,
    routers: NAMES.map((router) => routerRow(router, old, now)),
    keys: { before: NAMES.map((r) => keyRow(r, old, old)), index: NAMES.map((r) => keyRow(r, old, index)), side: NAMES.map((r) => keyRow(r, old, now)) },
    shiftKinds: shiftKinds(now.floors[0]!, now.shifts),
    floors: measureFloors(now.floors[0]!, now.shifts),
    slice: sliceRows(),
  };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(record, null, 1)}\n`);
  rmSync(temp, { recursive: true, force: true });
}
