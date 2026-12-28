// The grammar screen (D23 step 4): the screen of the step `router` on the points of one shard of a file of `grammar-points.ts`.
// Start it from `packages/core`: `node scripts/grammar-screen.ts --points <file> --shard <k> [--set screen-v1] [--families <a,b>] [--limit <n>] [--out <dir>]`.
// Each point routes with `routeConfig`, so the screen adds no algorithm. The screen runs no built-in router, because the named points of the grammar are the routers.
// The script writes `shard-<k>.jsonl`, one record of the form `layout-record/1` for each point and input, and `shard-<k>.json`, the cost of the shard.
// The workflow `Grammar screen` starts it in CI. Locally, start it only on one small family and a few points, for example `--families tiny-uniform --limit 4`.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { recordLines, screen, screenInputs, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { routeConfig, routeDrawSpace } from "../src/route-space.ts";
import type { Strategy } from "../src/strategies/model.ts";
import { readShard, splitOf, type GrammarPoint, type GrammarPointsFile } from "./grammar-points-rows.ts";

/** The form of the cost file of a shard. */
export const GRAMMAR_COST_SCHEMA = "grammar-cost/1";

/** The cost of one shard: the points, the inputs, the records and the time. */
export interface GrammarCost {
  readonly schema: string;
  readonly set: string;
  readonly shard: number;
  readonly points: number;
  readonly inputs: number;
  readonly records: number;
  readonly skipped: number;
  /** The time of the whole screen of the shard, in seconds. */
  readonly seconds: number;
  readonly cpu: string;
  readonly node: string;
}

/** This function gives a router strategy for a point of the grammar. Its name is the id of the point, and it routes with `routeConfig`. */
export function pointStrategy(point: GrammarPoint): Strategy<"router", object> {
  return { step: "router", name: point.id, describe: `The point ${point.index} of the grammar.`, defaults: {}, run: (graph) => routeConfig(graph, point.config) };
}

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (process.argv[1]?.endsWith("grammar-screen.ts")) {
  const pointsFile = opt("--points");
  if (pointsFile === undefined) throw new Error("Give the file of the points with --points.");
  const shard = Number(opt("--shard") ?? "0");
  const setId = opt("--set") ?? "screen-v1";
  const set = SCREEN_SETS[setId];
  if (!set) throw new Error(`There is no screen set "${setId}". The sets are ${Object.keys(SCREEN_SETS).join(", ")}.`);
  const families = opt("--families")?.split(",").filter((x) => x.length > 0);
  const limit = opt("--limit") === undefined ? undefined : Number(opt("--limit"));
  const out = opt("--out") ?? "out/grammar-screen";

  const file = JSON.parse(readFileSync(pointsFile, "utf8")) as GrammarPointsFile;
  const all = readShard(file, routeDrawSpace, shard);
  const split = splitOf(file, shard);
  const points = limit === undefined ? all : all.slice(0, limit);
  const start = performance.now();
  const inputs = screenInputs(set).filter((i) => !families?.length || families.includes(i.family));
  const log = (line: string): boolean => process.stderr.write(`${line}\n`);
  // The points on each input run in one screen. A point that the plan cuts by input runs alone, on its own inputs.
  const records = screen("router", points.filter((p) => !split.has(p.index)).map(pointStrategy), { set, baseline: false, inputs, log }).records.slice();
  for (const p of points) {
    const own = split.get(p.index);
    if (own === undefined) continue;
    const some = inputs.filter((i) => own.includes(i.id));
    if (some.length !== own.length && !families?.length) throw new Error(`The plan gives the point ${p.index} an input that is not in the set ${setId}.`);
    records.push(...screen("router", [pointStrategy(p)], { set, baseline: false, inputs: some, log }).records);
  }
  const seconds = (performance.now() - start) / 1000;

  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `shard-${shard}.jsonl`), recordLines(records));
  const cost: GrammarCost = {
    schema: GRAMMAR_COST_SCHEMA,
    set: setId,
    shard,
    points: points.length,
    inputs: inputs.length,
    records: records.length,
    skipped: records.filter((r) => r.skipped !== undefined).length,
    seconds: Math.round(seconds * 10) / 10,
    cpu: cpus()[0]?.model.trim() ?? "unknown",
    node: process.version,
  };
  writeFileSync(join(out, `shard-${shard}.json`), `${JSON.stringify(cost, null, 2)}\n`);
  console.log(`Shard ${shard}: ${cost.points} points on ${cost.inputs} inputs, ${cost.records} records in ${cost.seconds} s (${(seconds / Math.max(1, cost.points)).toFixed(2)} s for each point).`);
}
