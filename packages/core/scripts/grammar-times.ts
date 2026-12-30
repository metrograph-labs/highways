// The times of the points of a grammar screen, for the plan of the next screen (D23-PARTS).
// Start it from `packages/core`: `node scripts/grammar-times.ts --in <dir> --run <id> [--out <file>]`.
// The folder holds the files `shard-<k>.json` and `shard-<k>.jsonl` of the finished shards of a run. A missing shard is not an error. Its points get an estimate.
// It writes `scripts/data/grammar-screen/times.json`. `grammar-points.ts` reads the file.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leastSquares } from "@mark1russell7/rigor-statistics";
import { grammarPoints } from "./grammar-points-rows.ts";
import { routeDrawSpace } from "../src/route-space.ts";
import type { ShardRecord } from "./grammar-join.ts";
import type { GrammarCost } from "./grammar-screen.ts";
import { GRAMMAR_TIMES_SCHEMA, pointKind, type GrammarTimes, type PointTime } from "./grammar-plan-rows.ts";

/** The path of the committed times. */
export const GRAMMAR_TIMES_PATH = fileURLToPath(new URL("data/grammar-screen/times.json", import.meta.url));

/**
 * The time of one million units of work of `search` on each processor of the runners, in milliseconds, from the runs of the gate `Search work`.
 * The ratio of two of them moves a time from one processor to the other.
 */
export const CPU_MS: Readonly<Record<string, number>> = {
  "AMD EPYC 7763 64-Core Processor": 3.21,
  "AMD EPYC 9V74 80-Core Processor": 2.44,
  "AMD EPYC 9V45 96-Core Processor": 2.29,
  "INTEL(R) XEON(R) PLATINUM 8573C": 2.5,
  "Intel(R) Xeon(R) 6975P-C": 1.96,
};

/** This function gives the factor that moves a time of a processor to the slowest processor of the table. */
export function toSlowest(cpu: string): number {
  const ms = CPU_MS[cpu];
  if (ms === undefined) throw new Error(`The processor "${cpu}" has no speed in CPU_MS. Read its slope from a run of the gate Search work.`);
  return Math.max(...Object.values(CPU_MS)) / ms;
}

/** One finished shard: its cost and its records. */
export interface FinishedShard {
  readonly cost: GrammarCost;
  readonly records: readonly ShardRecord[];
}

/**
 * This function gives the times of the points of the finished shards, on the slowest processor.
 *
 * The law comes from least squares over the shards: the seconds of a shard against its count of records and the sum of its routes.
 * A point that the time limit stopped has no whole time, so the law leaves out its time and its records. Its row keeps the time of the stop.
 *
 * @throws Error when fewer than 3 shards finished, or when a processor has no speed in `CPU_MS`.
 */
export function grammarTimes(shards: readonly FinishedShard[], configs: ReadonlyMap<string, Parameters<typeof pointKind>[0]>, run: string): GrammarTimes {
  // Two values need three shards: with two, the fit has no residual.
  if (shards.length < 3) throw new Error(`The law of the time needs 3 finished shards or more, and the run has ${shards.length}.`);
  const inputs = [...new Set(shards.flatMap((s) => s.records.map((r) => r.input)))].sort();
  const points: PointTime[] = [];
  const x: number[][] = [];
  const y: number[] = [];
  for (const { cost, records } of shards) {
    const factor = toSlowest(cost.cpu);
    const stopped = new Set(records.filter((r) => r.stopped !== undefined).map((r) => r.strategy));
    const byPoint = new Map<string, Map<string, number>>();
    for (const r of records) {
      const own = byPoint.get(r.strategy) ?? new Map<string, number>();
      byPoint.set(r.strategy, own.set(r.input, (r.ms ?? 0) * factor));
    }
    let routes = 0;
    for (const [id, own] of byPoint) {
      const config = configs.get(id);
      // A point that the shard holds on some inputs only has no whole time. Its next time is an estimate.
      if (config === undefined || own.size !== inputs.length) continue;
      const stop = stopped.has(id) ? { stopped: Math.round((cost.costs?.[id] ?? cost.pointSeconds ?? 0) * factor) } : {};
      points.push({ id, ...pointKind(config), ms: inputs.map((i) => Math.round(own.get(i)!)), ...stop });
    }
    for (const [id, own] of byPoint) if (!stopped.has(id)) for (const ms of own.values()) routes += ms / 1000;
    const lost = [...stopped].reduce((sum, id) => sum + (cost.costs?.[id] ?? 0), 0);
    x.push([records.filter((r) => !stopped.has(r.strategy)).length, routes]);
    y.push((cost.seconds - lost) * factor);
  }
  const [perRecord, perRouteSecond] = leastSquares(x, y, { intercept: false }).coefficients as [number, number];
  const round = (v: number): number => Math.round(Math.max(0, v) * 1000) / 1000;
  return { schema: GRAMMAR_TIMES_SCHEMA, run, set: shards[0]!.cost.set, inputs, law: { perRecord: round(perRecord), perRouteSecond: round(perRouteSecond) }, points: points.sort((a, b) => (a.id < b.id ? -1 : 1)) };
}

/** This function gives the text of the file, with one line for each point. */
export function timesText({ points, ...head }: GrammarTimes): string {
  return `${JSON.stringify(head).slice(0, -1)},\n"points":[\n${points.map((p) => JSON.stringify(p)).join(",\n")}\n]}\n`;
}

if (process.argv[1]?.endsWith("grammar-times.ts")) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const [dir, run] = [opt("--in"), opt("--run")];
  if (dir === undefined || run === undefined) throw new Error("Give the folder of the shards with --in and the id of the run with --run.");
  const shards = readdirSync(dir)
    .filter((name) => /^shard-\d+\.json$/.test(name))
    .sort()
    .map((name): FinishedShard => ({
      cost: JSON.parse(readFileSync(join(dir, name), "utf8")) as GrammarCost,
      records: readFileSync(join(dir, `${name}l`), "utf8").split("\n").filter((l) => l.trim().length > 0).map((l) => JSON.parse(l) as ShardRecord),
    }));
  const configs = new Map(grammarPoints(routeDrawSpace, Number(opt("--n") ?? "1000"), Number(opt("--seed") ?? "1")).map((p) => [p.id, p.config]));
  const times = grammarTimes(shards, configs, run);
  const out = opt("--out") ?? GRAMMAR_TIMES_PATH;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, timesText(times));
  console.log(`${out}: ${times.points.length} points on ${times.inputs.length} inputs, ${times.law.perRecord} s for each record and ${times.law.perRouteSecond} s for each second of a route.`);
}
