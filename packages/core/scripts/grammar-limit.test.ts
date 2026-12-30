import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { describe, expect, it, onTestFinished } from "vitest";
import { screen, screenInputs, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { routeDrawSpace } from "../src/route-space.ts";
import { joinShards, type ShardRecord } from "./grammar-join.ts";
import { screenPoints, type PointResult, type PointTask } from "./grammar-limit.ts";
import { pointsFile } from "./grammar-points-rows.ts";
import type { GrammarCost } from "./grammar-screen.ts";
import { pointStrategy } from "./grammar-worker.ts";

// A worker that sends one record for each input. The point `endless` never ends its second input, as a router with too many steps. The point `bad` gives an error.
const SOURCE = `
  import { parentPort, workerData } from "node:worker_threads";
  const { caseProgress } = await import(workerData.supervise);
  const progress = caseProgress(workerData.progressFile);
  for (const { id, inputs } of workerData.tasks) {
    progress.start(id);
    if (id === "bad") throw new Error("a bad point");
    inputs.forEach((input, i) => {
      if (id === "endless" && i === 1) for (;;) {}
      parentPort.postMessage({ id, records: [{ id, input }] });
    });
    parentPort.postMessage({ id, seconds: 0.5 });
    progress.end(id);
  }
`;
interface Row {
  readonly id: string;
  readonly input: string;
}
/** This function screens points with the worker above. It gives the results and the count of the workers. */
const run = async (ids: readonly string[], limitS: number) => {
  const dir = mkdtempSync(join(tmpdir(), "grammar-limit-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const progressFile = join(dir, "progress.jsonl");
  const results: PointResult<Row>[] = [];
  let workers = 0;
  const start = (tasks: readonly PointTask[]): Worker => {
    workers++;
    return new Worker(new URL(`data:text/javascript,${encodeURIComponent(SOURCE)}`), { workerData: { tasks, progressFile, supervise: import.meta.resolve("@mark1russell7/rigor-bench/supervise") } });
  };
  const end = screenPoints<Row>(ids.map((id) => ({ id, inputs: ["a", "b", "c"] })), { start, progressFile, limitS, done: (r) => results.push(r), inputOf: (r) => r.input, pollMs: 50 });
  return { end: await end.then(() => "end", (error: Error) => error.message), results, workers };
};

describe("the time limit of a point", () => {
  it("stops a point that never ends, keeps its finished inputs, and screens the next point", async () => {
    const { end, results, workers } = await run(["first", "endless", "last"], 2);
    expect(end).toBe("end");
    expect(results.map((r) => [r.task.id, r.records.map((x) => x.input), r.stopped])).toEqual([
      ["first", ["a", "b", "c"], []],
      ["endless", ["a"], ["b", "c"]],
      ["last", ["a", "b", "c"], []],
    ]);
    expect(results.map((r) => r.seconds)).toEqual([0.5, 2, 0.5]);
    expect(workers).toBe(2);
  }, 30_000);

  it("uses one worker for points that end, and gives the error of a worker that fails", async () => {
    expect(await run(["a", "b", "c"], 60)).toMatchObject({ end: "end", workers: 1 });
    const bad = await run(["first", "bad", "last"], 60);
    expect(bad.end).toBe("a bad point");
    expect(bad.results.map((r) => r.task.id)).toEqual(["first"]);
    expect((await run(["a"], 0)).end).toContain("not more than 0");
  }, 30_000);
});

describe("the script of a shard", () => {
  const file = pointsFile(routeDrawSpace, { n: 3, seed: 1, shards: 1 });
  const start = (...more: readonly string[]) => {
    const dir = mkdtempSync(join(tmpdir(), "grammar-limit-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, "points.json"), JSON.stringify(file));
    const script = fileURLToPath(new URL("grammar-screen.ts", import.meta.url));
    const ran = spawnSync(process.execPath, [script, "--points", join(dir, "points.json"), "--families", "tiny-uniform", "--out", dir, ...more], { encoding: "utf8" });
    expect(ran.status, ran.stderr).toBe(0);
    const cost = JSON.parse(readFileSync(join(dir, "shard-0.json"), "utf8")) as GrammarCost;
    const records = readFileSync(join(dir, "shard-0.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line) as ShardRecord);
    return { ran, cost, records, joined: joinShards(file, new Map([[0, { cost, records }]])) };
  };

  it("gives the routes and the measures of a direct screen, and the cost of each point", () => {
    const { ran, cost, records, joined } = start();
    const set = SCREEN_SETS["screen-v1"]!;
    const direct = screen("router", file.points.map(pointStrategy), { set, baseline: false, inputs: screenInputs(set).filter((i) => i.family === "tiny-uniform") }).records;
    // The worker screens one point at a time, and no measure of a record can depend on the other points of the call.
    const measures = (rows: readonly Pick<ShardRecord, "strategy" | "input" | "measures">[]) => new Map(rows.map((r) => [`${r.strategy} ${r.input}`, JSON.parse(JSON.stringify(r.measures ?? {})) as unknown]));
    expect(measures(records)).toEqual(measures(direct));
    for (const p of joined.points) expect(p.outputs).toEqual(Object.fromEntries(direct.filter((r) => r.strategy === p.id && r.outputHash !== undefined).map((r) => [r.input, r.outputHash])));
    expect(Object.keys(cost.costs!)).toEqual(file.points.map((p) => p.id));
    expect(joined).toMatchObject({ stopped: 0, missing: [], records: 9 });
    expect(joined.points.every((p) => p.seconds! > 0)).toBe(true);
    expect(ran.stdout).toContain("The limit of 180 s stopped 0 points.");
  }, 60_000);
});
