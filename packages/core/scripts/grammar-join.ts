// The join of the grammar screen (D23 step 4): the files of each shard of `grammar-screen.ts` become one record of the cost and of each point.
// Start it from `packages/core`: `node scripts/grammar-join.ts --points <file> --in <dir> --out <file>`.
// A job can end with no files or with a part of its points. The join then writes the record of the other points, and the field `missing` names each point with no result.
// It shows the missing points as a warning of the check and in the step summary. The landing refuses such a record (FAIL-CLOSED).
// The join refuses a finished shard with a lost record, and a shard with more points than its part.
// A point that its time limit stopped is a result: the join counts it and shows it.
// A point that the plan cuts by input has its records in more than one shard, so the join examines the records of a point over all shards.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gateLine, writeGateLine, type GateLine } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { distinctCount, distinctness, type OutputHashes } from "@mark1russell7/strategy-space";
import { routeDrawSpace } from "../src/route-space.ts";
import type { GrammarCost } from "./grammar-screen.ts";
import { readShard, type GrammarPointsFile } from "./grammar-points-rows.ts";
import { spaceDigest } from "./space-size-rows.ts";

/** The form of the joined record. */
export const GRAMMAR_SCREEN_SCHEMA = "grammar-screen/1";

/** The stage of each point of the grammar. */
export const GRAMMAR_STAGE = "router";

/** The measures of each point in the joined record, by their names in a record. */
export const GRAMMAR_MEASURES: readonly string[] = ["route.crossings", "route.bends", "route.ink"];

/** The part of a record of the form `layout-record/1` that the join reads. */
export interface ShardRecord {
  readonly strategy: string;
  readonly input: string;
  readonly measures?: Readonly<Record<string, number | null>>;
  readonly hard?: Readonly<Record<string, number>>;
  readonly ms?: number;
  readonly outputHash?: string;
  readonly skipped?: string;
  /** The reason why the input has no routes, when the time limit stopped its point. */
  readonly stopped?: string;
}

/** One point of the joined record. Its fields `id`, `stage` and `outputs` have the form `OutputHashes` of the gate `distinctness` of `strategy-space`. */
export interface JoinedPoint extends OutputHashes {
  readonly index: number;
  /** The time of the point over its inputs, with the measures of its routes, in seconds. A shard from before the time limit of a point does not give it. */
  readonly seconds?: number;
  /** The count of the inputs that the point skipped. */
  readonly skipped: number;
  /** The count of the inputs with no routes, because the time limit stopped the point. A finished point has 0. */
  readonly stopped: number;
  /** The sum of the breaks of the hard rules over the inputs. */
  readonly hard: number;
  /** The median of each measure of `GRAMMAR_MEASURES` over the inputs, and the median time `ms`. A measure with no value is absent. */
  readonly medians: Readonly<Record<string, number>>;
}

/** The joined record. */
export interface GrammarScreen {
  readonly schema: string;
  readonly space: string;
  readonly digest: string;
  readonly set: string;
  readonly n: number;
  readonly shards: number;
  readonly inputs: number;
  readonly records: number;
  /** The sum of the times of the shards, in seconds. */
  readonly seconds: number;
  /** The time of the slowest shard, in seconds. */
  readonly longest: number;
  /** `seconds` divided by the count of the points with a result. */
  readonly secondsPerPoint: number;
  readonly cpus: readonly string[];
  /** The count of the points with an output of their own. Points with the same output on each input count one time, and a point that skipped an input does not count. */
  readonly distinct: number;
  /** The count of the points that the time limit stopped. */
  readonly stopped: number;
  /** The points with no result, by the shard that did not give it. A whole screen has an empty list. */
  readonly missing: readonly MissingShard[];
  /** The points with a result. */
  readonly points: readonly JoinedPoint[];
}

/** One shard that did not give the result of each of its points: its number and the indexes of those points. A point that the plan cuts by input counts in each of its shards. */
export interface MissingShard {
  readonly shard: number;
  readonly points: readonly number[];
}

/** The files of one shard. */
export interface ShardFiles {
  readonly cost: GrammarCost;
  readonly records: readonly ShardRecord[];
}

/**
 * This function gives each shard of the file with a point that has no result, in the order of the numbers.
 * Each point of a shard with no files is missing. A shard that ended early has a cost of fewer points than its part, and the points with no cost are missing.
 *
 * @throws Error when a shard has the cost of more points than its part, or when it finished and a point has no record or no time.
 */
export function missingShards(file: GrammarPointsFile, shards: ReadonlyMap<number, ShardFiles>): MissingShard[] {
  return Array.from({ length: file.shards }, (_, k): MissingShard => {
    const own = readShard(file, routeDrawSpace, k);
    const files = shards.get(k);
    if (files === undefined) return { shard: k, points: own.map((p) => p.index) };
    if (files.cost.points > own.length) throw new Error(`The shard ${k} screened ${files.cost.points} points, and the file gives it ${own.length}.`);
    const has = new Set(files.records.map((r) => r.strategy));
    const { costs } = files.cost;
    const lost = own.filter((p) => !has.has(p.id) || (costs !== undefined && costs[p.id] === undefined)).map((p) => p.index);
    if (files.cost.points === own.length && lost.length > 0) throw new Error(`The shard ${k} finished, and it has no records or no time of the point ${lost[0]}.`);
    return { shard: k, points: lost };
  }).filter((m) => m.points.length > 0);
}

/**
 * This function reads the records of a shard. The script writes the records of a point before its cost.
 * A job that ends between the two, or inside a line, leaves the records of a point with no cost. The join counts that point as missing.
 * Each full line has an end mark, so a last line with no end mark is a cut line and gives no record.
 */
export function shardRecords(text: string): ShardRecord[] {
  return text
    .split("\n")
    .slice(0, -1)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as ShardRecord);
}

const missingName = ({ shard, points }: MissingShard): string => `shard ${shard} (${points.length} ${points.length === 1 ? "point" : "points"})`;

/** This function names each missing shard with the count and the indexes of its points. */
export function missingText(missing: readonly MissingShard[]): string {
  const total = new Set(missing.flatMap((m) => m.points)).size;
  return `${total} ${total === 1 ? "point" : "points"}: ${missing.map((m) => `${missingName(m)}: ${m.points.join(", ")}`).join("; ")}`;
}

/** This function gives the check line of the missing points. Each shard with one is a no-read. The line is a warning, because the join writes the other points. With no missing point, there is no line. */
export function missingLine(file: GrammarPointsFile, missing: readonly MissingShard[]): GateLine | undefined {
  const gone = new Map(missing.map((m) => [m.shard, m]));
  const reads = Array.from({ length: file.shards }, (_, k) => {
    const m = gone.get(k);
    return m === undefined ? { case: `shard ${k}`, outcome: "pass" } : { case: missingName(m), outcome: "no read" };
  });
  return gateLine(reads, { title: "Grammar screen", reason: "The record names the points with no result, and the landing refuses it" });
}

/**
 * This function joins the shards of a grammar screen into one record, in the order of the points.
 * A point with no result in one of its shards is not in `points`. The field `missing` names it.
 *
 * @param file - The file of the points that each shard read.
 * @param shards - The cost and the records of each shard, by the number of the shard.
 * @throws Error when no shard has files, when a finished shard lost a record, or when a point has two records of one input.
 */
export function joinShards(file: GrammarPointsFile, shards: ReadonlyMap<number, ShardFiles>): GrammarScreen {
  const missing = missingShards(file, shards);
  const gone = new Set(missing.flatMap((m) => m.points));
  const points: JoinedPoint[] = [];
  const costs: GrammarCost[] = [];
  let inputs: number | undefined;
  const byPoint = new Map<string, ShardRecord[]>();
  for (const [k, shard] of [...shards].sort(([a], [b]) => a - b)) {
    if (inputs !== undefined && shard.cost.inputs !== inputs) throw new Error(`The shard ${k} has ${shard.cost.inputs} inputs, and another shard has ${inputs}.`);
    inputs = shard.cost.inputs;
    costs.push(shard.cost);
    const ids = new Set(readShard(file, routeDrawSpace, k).map((p) => p.id));
    for (const r of shard.records) if (ids.has(r.strategy)) byPoint.set(r.strategy, [...(byPoint.get(r.strategy) ?? []), r]);
  }
  if (inputs === undefined && file.n > 0) throw new Error("No shard of the screen has files, so there is no record.");
  for (const p of file.points) {
    if (gone.has(p.index)) continue;
    const rows = byPoint.get(p.id) ?? [];
    if (rows.length !== inputs) throw new Error(`The point ${p.index} has ${rows.length} records, and the screen has ${inputs} inputs.`);
    if (new Set(rows.map((r) => r.input)).size !== rows.length) throw new Error(`The point ${p.index} has two records of one input.`);
    const ran = rows.filter((r) => r.skipped === undefined && r.stopped === undefined);
    const stopped = rows.filter((r) => r.stopped !== undefined).length;
    const taken = costs.map((c) => c.costs?.[p.id]).filter((s) => s !== undefined);
    const seconds = taken.length === 0 ? {} : { seconds: Math.round(taken.reduce((a, b) => a + b, 0) * 1000) / 1000 };
    const medians: Record<string, number> = {};
    // A measure with no finite value on any input has no median, so it stays out of the record.
    for (const name of GRAMMAR_MEASURES) {
      const values = ran.map((r) => r.measures?.[name]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      if (values.length > 0) medians[name] = median(values);
    }
    const times = ran.map((r) => r.ms).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (times.length > 0) medians["ms"] = median(times);
    const outputs = Object.fromEntries(ran.filter((r) => r.outputHash !== undefined).map((r) => [r.input, r.outputHash!]).sort(([a], [b]) => (a! < b! ? -1 : 1)));
    const hard = ran.reduce((sum, r) => sum + Object.values(r.hard ?? {}).reduce((s, x) => s + x, 0), 0);
    points.push({ index: p.index, id: p.id, stage: GRAMMAR_STAGE, outputs, ...seconds, skipped: rows.length - ran.length - stopped, stopped, hard, medians });
  }
  points.sort((a, b) => a.index - b.index);
  // The inputs that some point ran. A point with a skipped input has no output there, so the gate gives it no verdict.
  const ids = [...new Set(points.flatMap((p) => Object.keys(p.outputs)))].sort();
  const seconds = costs.reduce((sum, c) => sum + c.seconds, 0);
  return {
    schema: GRAMMAR_SCREEN_SCHEMA,
    space: file.space,
    digest: spaceDigest(routeDrawSpace),
    set: costs[0]?.set ?? "",
    n: file.n,
    shards: file.shards,
    inputs: inputs ?? 0,
    records: costs.reduce((sum, c) => sum + c.records, 0),
    seconds: Math.round(seconds * 10) / 10,
    longest: Math.max(0, ...costs.map((c) => c.seconds)),
    secondsPerPoint: points.length === 0 ? 0 : Math.round((seconds / points.length) * 1000) / 1000,
    cpus: [...new Set(costs.map((c) => c.cpu))].sort(),
    distinct: ids.length === 0 ? 0 : distinctCount(distinctness([], points, { inputs: ids })),
    stopped: points.filter((p) => p.stopped > 0).length,
    missing,
    points,
  };
}

/**
 * This function gives the table of the points that cost the most, for the step summary.
 * It has each stopped point, and then the most expensive finished points, up to `rows` rows.
 */
export function costTable(file: GrammarPointsFile, screen: GrammarScreen, rows = 20): string {
  const routing = new Map(file.points.map((p) => [p.index, p.config.stages["routing"]?.option ?? "none"]));
  const byCost = screen.points.toSorted((a, b) => (b.seconds ?? 0) - (a.seconds ?? 0) || a.index - b.index);
  const stopped = byCost.filter((p) => p.stopped > 0);
  const shown = [...stopped, ...byCost.filter((p) => p.stopped === 0 && p.seconds !== undefined).slice(0, Math.max(0, rows - stopped.length))];
  const line = (p: JoinedPoint): string => `| ${p.index} | ${routing.get(p.index)} | ${p.seconds ?? "no read"} | ${p.stopped === 0 ? "finished" : `stopped with ${p.stopped} of ${screen.inputs} inputs left`} |`;
  return ["| Point | Router | Seconds | Result |", "| ---: | --- | ---: | --- |", ...shown.map(line)].join("\n");
}

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (process.argv[1]?.endsWith("grammar-join.ts")) {
  const pointsPath = opt("--points");
  const dir = opt("--in");
  if (pointsPath === undefined || dir === undefined) throw new Error("Give the file of the points with --points and the folder of the shards with --in.");
  const file = JSON.parse(readFileSync(pointsPath, "utf8")) as GrammarPointsFile;
  const shards = new Map<number, ShardFiles>();
  for (let k = 0; k < file.shards; k++) {
    try {
      const cost = JSON.parse(readFileSync(join(dir, `shard-${k}.json`), "utf8")) as GrammarCost;
      shards.set(k, { cost, records: shardRecords(readFileSync(join(dir, `shard-${k}.jsonl`), "utf8")) });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const joined = joinShards(file, shards);
  writeGateLine(missingLine(file, joined.missing), { log: (l) => console.error(l) });
  writeFileSync(opt("--out") ?? "grammar-screen.json", `${JSON.stringify(joined)}\n`);
  console.log(
    `${joined.points.length} of ${joined.n} points on ${joined.inputs} inputs of ${joined.set}: ${joined.records} records, ${joined.seconds} s in ${joined.shards} shards (the longest ${joined.longest} s), ${joined.secondsPerPoint} s for each point. ${joined.distinct} points have an output of their own. The time limit stopped ${joined.stopped}.`,
  );
  if (joined.missing.length > 0) console.log(`\nThere is no result of ${missingText(joined.missing)}.`);
  console.log(`\n${costTable(file, joined)}`);
}
