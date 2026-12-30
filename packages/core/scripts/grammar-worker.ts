// The worker thread of `grammar-screen.ts`. It screens one point after the other with `screen`, and sends the records of each input as soon as it has them.
// It writes the start and the end of each point to a progress file. The thread that started it stops it when a point passes its time limit (`grammar-limit.ts`).
import { parentPort, workerData } from "node:worker_threads";
import { caseProgress } from "@mark1russell7/rigor-bench/supervise";
import { screen, screenInputs, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { routeConfig } from "../src/route-space.ts";
import type { Strategy } from "../src/strategies/model.ts";
import type { LayoutRecord } from "../src/bench/screen/forms.ts";
import type { PointTask, WorkerReply } from "./grammar-limit.ts";
import type { GrammarPoint } from "./grammar-points-rows.ts";

/** The data of a worker: the id of the screen set, the points of the shard, the tasks that are left and the progress file. */
export interface GrammarWorkerData {
  readonly grammarSet: string;
  readonly points: readonly GrammarPoint[];
  readonly tasks: readonly PointTask[];
  readonly progressFile: string;
}

/** This function gives a router strategy for a point of the grammar. Its name is the id of the point, and it routes with `routeConfig`. */
export function pointStrategy(point: GrammarPoint): Strategy<"router", object> {
  return { step: "router", name: point.id, describe: `The point ${point.index} of the grammar.`, defaults: {}, run: (graph) => routeConfig(graph, point.config) };
}

const data = workerData as Partial<GrammarWorkerData> | null;
if (parentPort !== null && data?.grammarSet !== undefined) {
  const { grammarSet, points: own, tasks, progressFile } = data as GrammarWorkerData;
  const port = parentPort;
  const send = (reply: WorkerReply<LayoutRecord>): void => port.postMessage(reply);
  const set = SCREEN_SETS[grammarSet]!;
  const inputs = screenInputs(set);
  const points = new Map(own.map((p) => [p.id, p]));
  const progress = caseProgress(progressFile);
  for (const { id, inputs: ids } of tasks) {
    progress.start(id);
    const from = performance.now();
    const strategy = pointStrategy(points.get(id)!);
    // An input and the variants of it run in one screen, because the stability compares them.
    const groups = Map.groupBy(inputs.filter((i) => ids.includes(i.id)), (i) => i.base ?? i.id);
    for (const some of groups.values()) send({ id, records: screen("router", [strategy], { set, baseline: false, inputs: some }).records });
    send({ id, seconds: (performance.now() - from) / 1000 });
    progress.end(id);
  }
}
