import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, onTestFinished } from "vitest";
import { routeDrawSpace } from "../src/route-space.ts";
import { distinctness } from "@mark1russell7/strategy-space";
import { SCREEN_SETS, screenInputs } from "../src/bench/screen/index.ts";
import { costTable, GRAMMAR_SCREEN_SCHEMA, GRAMMAR_STAGE, joinShards, missingLine, missingShards, shardRecords, type ShardRecord } from "./grammar-join.ts";
import { landGrammarScreen } from "./grammar-land.ts";
import { POINT_LIMIT_S } from "./grammar-limit.ts";
import { partsForBudget, pointCosts, type GrammarTimes } from "./grammar-plan-rows.ts";
import { pointsFile, readShard, shardOf, splitOf, withParts } from "./grammar-points-rows.ts";
import { GRAMMAR_COST_SCHEMA, type GrammarCost } from "./grammar-screen.ts";
import { GRAMMAR_TIMES_PATH } from "./grammar-times.ts";
import { pointStrategy } from "./grammar-worker.ts";

const file = pointsFile(routeDrawSpace, { n: 4, seed: 1, shards: 2 });
const INPUTS = ["in/a", "in/b", "in/c"];
const cost = (shard: number, points: number, seconds: number, inputs = INPUTS.length): GrammarCost => ({
  schema: GRAMMAR_COST_SCHEMA,
  set: "made-up",
  shard,
  points,
  inputs,
  records: points * inputs,
  skipped: 0,
  seconds,
  cpu: `cpu-${shard}`,
  node: "v26",
});
// The record of a point on an input: the crossings are the position of the input, so the median over 3 inputs is 1.
const record = (id: string, input: string, i: number): ShardRecord => ({ strategy: id, input, measures: { "route.crossings": i, "route.bends": 2, "route.ink": 10 * i }, hard: { overlap: i === 2 ? 1 : 0 }, ms: 5, outputHash: `${id}-${input}` });
const shard = (k: number, seconds: number) => {
  const own = shardOf(file.points, k, file.shards);
  return { cost: cost(k, own.length, seconds), records: own.flatMap((p) => INPUTS.map((input, i) => record(p.id, input, i))) };
};

describe("the join of the grammar screen", () => {
  it("joins each shard in the order of the points, with the cost and the medians", () => {
    const joined = joinShards(file, new Map([[0, shard(0, 10)], [1, shard(1, 30)]]));
    expect(joined.schema).toBe(GRAMMAR_SCREEN_SCHEMA);
    expect(joined.points.map((p) => p.index)).toEqual([0, 1, 2, 3]);
    expect(joined).toMatchObject({ n: 4, shards: 2, inputs: 3, records: 12, seconds: 40, longest: 30, secondsPerPoint: 10, cpus: ["cpu-0", "cpu-1"] });
    const [first] = joined.points;
    expect(first).toMatchObject({ skipped: 0, hard: 1, medians: { "route.crossings": 1, "route.bends": 2, "route.ink": 10, ms: 5 } });
    expect(Object.keys(first!.outputs)).toEqual(INPUTS);
  });

  it("refuses a shard with more points than its part, a finished shard with a lost record, and a screen with no shard", () => {
    const short = shard(1, 1);
    expect(() => joinShards(file, new Map([[0, shard(0, 1)], [1, { ...short, cost: { ...short.cost, points: 3 } }]]))).toThrow(/screened 3 points/);
    expect(() => joinShards(file, new Map([[0, shard(0, 1)], [1, { ...short, records: short.records.slice(3) }]]))).toThrow("The shard 1 finished, and it has no records or no time of the point 1.");
    expect(() => joinShards(file, new Map([[0, shard(0, 1)], [1, { ...short, cost: { ...short.cost, costs: {} } }]]))).toThrow("The shard 1 finished, and it has no records or no time of the point 1.");
    expect(() => joinShards(file, new Map())).toThrow("No shard");
    expect(() => joinShards(file, new Map([[0, shard(0, 1)], [1, { ...short, records: short.records.slice(1) }]]))).toThrow(/2 records/);
  });

  it("joins the finished points of a shard that ended inside a line, and counts the cut point as missing", () => {
    const { cost: c, records } = shard(1, 20);
    const [first, second] = [records[0]!.strategy, records[3]!.strategy];
    // The job ended while it wrote the last record of the second point, so the point has two full records and no cost.
    const text = records.map((r) => `${JSON.stringify(r)}\n`).join("");
    const read = shardRecords(text.slice(0, -20));
    expect(read).toEqual(records.slice(0, -1));
    expect(shardRecords(text)).toEqual(records);
    expect(read.filter((r) => r.strategy === second)).toHaveLength(2);
    const joined = joinShards(file, new Map([[0, shard(0, 10)], [1, { cost: { ...c, points: 1, records: 3, costs: { [first]: 12 } }, records: read }]]));
    expect(joined.missing).toEqual([{ shard: 1, points: [3] }]);
    expect(joined.points.map((p) => p.index)).toEqual([0, 1, 2]);
  });

  it("joins the other points when a shard has no files or ended early, and names each point with no result", () => {
    const none = joinShards(file, new Map([[0, shard(0, 10)]]));
    expect(none).toMatchObject({ n: 4, records: 6, secondsPerPoint: 5, missing: [{ shard: 1, points: [1, 3] }] });
    expect(none.points.map((p) => p.index)).toEqual([0, 2]);
    const { cost: c, records } = shard(1, 20);
    const early = joinShards(file, new Map([[0, shard(0, 10)], [1, { cost: { ...c, points: 1, records: 3 }, records: records.slice(0, 3) }]]));
    expect(early.missing).toEqual([{ shard: 1, points: [3] }]);
    expect(early.points.map((p) => p.index)).toEqual([0, 1, 2]);
    expect(() => landGrammarScreen(early, "1")).toThrow("shard 1 (1 point): 3");
  });

  it("counts a point that the time limit stopped, with its cost and the medians of its finished inputs", () => {
    const { cost: c, records } = shard(0, 200);
    const id = records[0]!.strategy;
    const some = records.map((r) => (r.strategy === id && r.input !== "in/a" ? { strategy: id, input: r.input, stopped: "The limit stopped the point." } : r));
    const joined = joinShards(file, new Map([[0, { cost: { ...c, costs: { [id]: 180.04, [records[3]!.strategy]: 4 } }, records: some }], [1, shard(1, 1)]]));
    expect(joined).toMatchObject({ n: 4, records: 12, stopped: 1, missing: [] });
    expect(joined.points[0]).toMatchObject({ index: 0, seconds: 180.04, stopped: 2, skipped: 0, hard: 0, medians: { "route.crossings": 0 } });
    expect(Object.keys(joined.points[0]!.outputs)).toEqual(["in/a"]);
    expect(joined.points[1]).not.toHaveProperty("seconds");
    const table = costTable(file, joined, 2).split("\n");
    expect(table).toHaveLength(4);
    expect(table[2]).toMatch(/^\| 0 \| .* \| 180\.04 \| stopped with 2 of 3 inputs left \|$/);
    expect(table[3]).toMatch(/^\| 2 \| .* \| 4 \| finished \|$/);
    expect(landGrammarScreen(joined, "1")).toMatchObject({ stopped: 1, points: [{ stopped: 2 }, { stopped: 0 }, {}, {}] });
  });

  it("joins the records of a point that the plan cuts by input over two shards", () => {
    const [cut, ...rest] = file.points;
    const planned = withParts(file, [
      { seconds: 1, points: rest.map((p) => p.index), split: [{ point: 0, inputs: ["in/b"] }] },
      { seconds: 1, points: [], split: [{ point: 0, inputs: ["in/a", "in/c"] }] },
    ]);
    const some = (inputs: readonly string[]) => INPUTS.flatMap((input, i) => (inputs.includes(input) ? [record(cut!.id, input, i)] : []));
    const whole = rest.flatMap((p) => INPUTS.map((input, i) => record(p.id, input, i)));
    const first = { cost: { ...cost(0, 4, 5), records: 10 }, records: [...whole, ...some(["in/b"])] };
    const second = { cost: { ...cost(1, 1, 5), records: 2 }, records: some(["in/a", "in/c"]) };
    const joined = joinShards(planned, new Map([[0, first], [1, second]]));
    expect(joined.records).toBe(12);
    expect(joined.points[0]).toMatchObject({ index: 0, hard: 1, medians: { "route.crossings": 1 } });
    expect(() => joinShards(planned, new Map([[0, first], [1, { ...second, records: some(["in/a", "in/b"]) }]]))).toThrow("two records of one input");
  });

  it("counts a skipped input, and leaves it out of the medians and the outputs", () => {
    const s0 = shard(0, 1);
    const records = s0.records.map((r, i) => (i === 0 ? { strategy: r.strategy, input: r.input, skipped: "too large" } : r));
    const joined = joinShards(file, new Map([[0, { ...s0, records }], [1, shard(1, 1)]]));
    const p = joined.points.find((x) => x.id === records[0]!.strategy)!;
    expect(p.skipped).toBe(1);
    expect(Object.keys(p.outputs)).toEqual(["in/b", "in/c"]);
    expect(p.medians["route.crossings"]).toBe(1.5);
  });

  it("counts points with the same output one time", () => {
    const s0 = shard(0, 1);
    expect(joinShards(file, new Map([[0, s0], [1, shard(1, 1)]])).distinct).toBe(4);
    const [a, b] = [...new Set(s0.records.map((x) => x.strategy))];
    const copied = s0.records.map((x) => (x.strategy === b ? { ...x, outputHash: `${a}-${x.input}` } : x));
    expect(joinShards(file, new Map([[0, { ...s0, records: copied }], [1, shard(1, 1)]])).distinct).toBe(3);
    const skipped = s0.records.map((x, i) => (i === 0 ? { strategy: x.strategy, input: x.input, skipped: "too large" } : x));
    expect(joinShards(file, new Map([[0, { ...s0, records: skipped }], [1, shard(1, 1)]])).distinct).toBe(3);
  });

  it("gives each point a router strategy with the id of the point as its name", () => {
    const [point] = file.points;
    const s = pointStrategy(point!);
    expect(s).toMatchObject({ step: "router", name: point!.id, defaults: {} });
  });

  it("gives points that the gate distinctness of strategy-space reads", () => {
    const joined = joinShards(file, new Map([[0, shard(0, 1)], [1, shard(1, 1)]]));
    const [operator, ...variants] = joined.points;
    const rows = distinctness([operator!], [...variants, { ...operator!, id: "copy" }], { inputs: INPUTS });
    expect(joined.points.every((p) => p.stage === GRAMMAR_STAGE)).toBe(true);
    expect(rows.find((r) => r.id === "copy")).toMatchObject({ verdict: "same", sameAs: [operator!.id] });
    expect(rows.filter((r) => r.id !== "copy").every((r) => r.verdict === "distinct")).toBe(true);
  });
});

// The plan of a start of the workflow with its defaults: 1,000 points, the seed 1, the set `screen-v1` and a budget of 20 minutes for each shard.
describe("the join of the first grammar screen", () => {
  const times = JSON.parse(readFileSync(GRAMMAR_TIMES_PATH, "utf8")) as GrammarTimes;
  const drawn = pointsFile(routeDrawSpace, { n: 1000, seed: 1, shards: 1 });
  const planned = withParts(drawn, partsForBudget(pointCosts(drawn.points, times, POINT_LIMIT_S), times.inputs, 1200));
  const inputs = screenInputs(SCREEN_SETS["screen-v1"]!).map((i) => i.id);
  const part = (k: number) => {
    const split = splitOf(planned, k);
    const own = readShard(planned, routeDrawSpace, k);
    const records = own.flatMap((p) => (split.get(p.index) ?? inputs).map((input) => record(p.id, input, inputs.indexOf(input))));
    return { cost: { ...cost(k, own.length, planned.parts![k]!.seconds, inputs.length), set: "screen-v1", records: records.length }, records };
  };
  const all = new Map(Array.from({ length: planned.shards }, (_, k) => [k, part(k)] as const));

  it("joins 1,000 points with each record and the cost of each point, and the landing takes the screen", () => {
    expect(missingShards(planned, all)).toEqual([]);
    expect(missingLine(planned, [])).toBeUndefined();
    const joined = joinShards(planned, all);
    expect(joined).toMatchObject({ n: 1000, set: "screen-v1", shards: planned.shards, inputs: inputs.length, records: 1000 * inputs.length });
    expect(joined.secondsPerPoint).toBeCloseTo(planned.parts!.reduce((s, p) => s + p.seconds, 0) / 1000, 2);
    expect(joined.points.map((p) => p.index)).toEqual(drawn.points.map((p) => p.index));
    expect(joined.points.every((p) => p.medians["ms"] === 5)).toBe(true);
    expect(landGrammarScreen(joined, "1").points).toHaveLength(1000);
  });

  it("has the time of the whole plan in the roadmap", () => {
    const row = readFileSync(new URL("../../../docs/ROADMAP.md", import.meta.url), "utf8").split("\n").find((l) => l.startsWith("| D23-SCREEN1 |"));
    const seconds = planned.parts!.reduce((s, p) => s + p.seconds, 0);
    expect(row).toContain(`${planned.shards} shards`);
    expect(row).toContain(`The plan gives ${Math.round(seconds).toLocaleString("en-US")} s of jobs`);
  });

  it("names each missing shard with its points, and not only the first", () => {
    const some = new Map([...all].filter(([k]) => k !== 3 && k !== 8));
    const [three, eight] = [3, 8].map((k) => readShard(planned, routeDrawSpace, k).map((p) => p.index));
    expect(missingShards(planned, some)).toEqual([{ shard: 3, points: three }, { shard: 8, points: eight }]);
    const joined = joinShards(planned, some);
    expect(joined.points).toHaveLength(1000 - new Set([...three!, ...eight!]).size);
    expect(() => landGrammarScreen(joined, "1")).toThrow(`shard 8 (${eight!.length} points): ${eight!.join(", ")}`);
  });
});

describe("the script of the join", () => {
  const start = (present: readonly number[]) => {
    const dir = mkdtempSync(join(tmpdir(), "grammar-join-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, "points.json"), JSON.stringify(file));
    for (const k of present) {
      const { cost: c, records } = shard(k, 10);
      writeFileSync(join(dir, `shard-${k}.json`), JSON.stringify(c));
      writeFileSync(join(dir, `shard-${k}.jsonl`), records.map((r) => `${JSON.stringify(r)}\n`).join(""));
    }
    const [out, summary] = [join(dir, "grammar-screen.json"), join(dir, "summary.md")];
    writeFileSync(summary, "");
    const script = fileURLToPath(new URL("grammar-join.ts", import.meta.url));
    const run = spawnSync(process.execPath, [script, "--points", join(dir, "points.json"), "--in", dir, "--out", out], { encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summary } });
    return { run, summary: readFileSync(summary, "utf8"), out: existsSync(out) };
  };

  it("shows a missing shard as a warning line and in the step summary, names its points, and writes the record of the others", () => {
    const { run, summary, out } = start([0]);
    expect(run.status).toBe(0);
    expect(run.stderr).toMatch(/^::warning title=Grammar screen.*shard 1 \(2 points\)/m);
    expect(run.stdout).toContain("There is no result of 2 points: shard 1 (2 points): 1, 3.");
    expect(summary).toContain("shard 1 (2 points)");
    expect(out).toBe(true);
  });

  it("writes the record with the cost of each point when each shard has its files", () => {
    const { run, summary, out } = start([0, 1]);
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("4 of 4 points on 3 inputs of made-up: 12 records, 20 s in 2 shards (the longest 10 s), 5 s for each point.");
    expect(summary).toBe("");
    expect(out).toBe(true);
  });
});
