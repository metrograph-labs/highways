// The grammar screen (D23 step 4): the screen of the step `router` on the points of one shard of a file of `grammar-points.ts`.
// Start it from `packages/core`: `node scripts/grammar-screen.ts --points <file> --shard <k> [--set screen-v1] [--families <a,b>] [--limit <n>] [--point-seconds <s>] [--out <dir>]`.
// Each point routes with `routeConfig`, so the screen adds no algorithm. The screen runs no built-in router, because the named points of the grammar are the routers.
// The script writes `shard-<k>.jsonl`, one record of the form `layout-record/1` for each point and input, and `shard-<k>.json`, the cost of the shard.
// Each point has a time limit (`grammar-limit.ts`). An input that the limit stopped has a record with `stopped`, and the next point starts.
// The script writes the two files again after each point, so a job that ends early keeps the points that it finished.
// The workflow `Grammar screen` starts it in CI. Locally, start it only on one small family and a few points, for example `--families tiny-uniform --limit 4`.
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import type { LayoutRecord } from "../src/bench/screen/forms.ts";
import { recordLines, screenInputs, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { routeDrawSpace } from "../src/route-space.ts";
import { POINT_LIMIT_S, screenPoints } from "./grammar-limit.ts";
import { readShard, splitOf, type GrammarPointsFile } from "./grammar-points-rows.ts";
import type { GrammarWorkerData } from "./grammar-worker.ts";

/** The form of the cost file of a shard. */
export const GRAMMAR_COST_SCHEMA = "grammar-cost/1";

/** The cost of one shard: its finished points, the inputs, the records and the time. */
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
  /** The records with `stopped`. A file from before the time limit of a point has no such field, and the next two fields are also absent. */
  readonly stopped?: number;
  /** The time limit of each point, in seconds. */
  readonly pointSeconds?: number;
  /** The time of each finished or stopped point, in seconds, by the id of the point. */
  readonly costs?: Readonly<Record<string, number>>;
  readonly cpu: string;
  readonly node: string;
}

/** The record of an input with no routes, because the time limit stopped its point. It is not a skipped input: the router had no reason to refuse it. */
export interface StoppedRecord {
  readonly strategy: string;
  readonly input: string;
  readonly stopped: string;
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
  const pointSeconds = Number(opt("--point-seconds") ?? POINT_LIMIT_S);
  const out = opt("--out") ?? "out/grammar-screen";

  const file = JSON.parse(readFileSync(pointsFile, "utf8")) as GrammarPointsFile;
  const all = readShard(file, routeDrawSpace, shard);
  const split = splitOf(file, shard);
  const points = limit === undefined ? all : all.slice(0, limit);
  const start = performance.now();
  const inputs = screenInputs(set).filter((i) => !families?.length || families.includes(i.family));
  const known = new Set(inputs.map((i) => i.id));
  const tasks = points.map((p) => {
    // A point that the plan cuts by input runs on its own inputs only.
    const own = split.get(p.index);
    const lost = families?.length ? undefined : own?.find((id) => !known.has(id));
    if (lost !== undefined) throw new Error(`The plan gives the point ${p.index} the input ${lost}, and the set ${setId} does not have it.`);
    return { id: p.id, inputs: inputs.map((i) => i.id).filter((id) => own?.includes(id) ?? true) };
  });

  mkdirSync(out, { recursive: true });
  const [recordsPath, costPath] = [join(out, `shard-${shard}.jsonl`), join(out, `shard-${shard}.json`)];
  writeFileSync(recordsPath, "");
  const costs: Record<string, number> = {};
  const count = { records: 0, skipped: 0, stopped: 0, stoppedPoints: 0 };
  /** This function gives the cost of the points that ended, and writes it. */
  const writeCost = (): GrammarCost => {
    const cost: GrammarCost = {
      schema: GRAMMAR_COST_SCHEMA,
      set: setId,
      shard,
      points: Object.keys(costs).length,
      inputs: inputs.length,
      records: count.records,
      skipped: count.skipped,
      seconds: Math.round((performance.now() - start) / 100) / 10,
      stopped: count.stopped,
      pointSeconds,
      costs,
      cpu: cpus()[0]?.model.trim() ?? "unknown",
      node: process.version,
    };
    // The new name comes last, so a job that ends here leaves the whole file of the point before.
    writeFileSync(`${costPath}.new`, `${JSON.stringify(cost, null, 2)}\n`);
    renameSync(`${costPath}.new`, costPath);
    return cost;
  };
  const progressFile = join(out, `progress-${shard}.jsonl`);
  await screenPoints<LayoutRecord>(tasks, {
    start: (left) => new Worker(new URL("grammar-worker.ts", import.meta.url), { workerData: { grammarSet: setId, points, tasks: left, progressFile } satisfies GrammarWorkerData }),
    progressFile,
    limitS: pointSeconds,
    done: ({ task, records, seconds, stopped }) => {
      const ended = stopped.map((input): StoppedRecord => ({ strategy: task.id, input, stopped: `The time limit of ${pointSeconds} s for each point stopped the point.` }));
      appendFileSync(recordsPath, recordLines(records) + ended.map((r) => `${JSON.stringify(r)}\n`).join(""));
      costs[task.id] = Math.round(seconds * 1000) / 1000;
      count.records += records.length + ended.length;
      count.skipped += records.filter((r) => r.skipped !== undefined).length;
      count.stopped += ended.length;
      if (ended.length > 0) count.stoppedPoints++;
      writeCost();
      process.stderr.write(`${task.id}: ${records.length} of ${task.inputs.length} inputs in ${seconds.toFixed(1)} s${stopped.length > 0 ? ", stopped at the limit" : ""}\n`);
    },
    inputOf: (r) => r.input,
  });
  const cost = writeCost();
  console.log(`Shard ${shard}: ${cost.points} points on ${cost.inputs} inputs, ${cost.records} records in ${cost.seconds} s (${(cost.seconds / Math.max(1, cost.points)).toFixed(2)} s for each point). The limit of ${pointSeconds} s stopped ${count.stoppedPoints} points.`);
}
