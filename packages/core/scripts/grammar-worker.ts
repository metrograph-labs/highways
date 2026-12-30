// The worker thread of `grammar-screen.ts`. It screens one point at a time with `screen`, and sends the records of each input as soon as it has them.
// The thread that started it stops it when a point passes its time limit (`grammar-limit.ts`).
import { parentPort, workerData } from "node:worker_threads";
import { screen, screenInputs, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { routeConfig } from "../src/route-space.ts";
import type { Strategy } from "../src/strategies/model.ts";
import type { PointTask } from "./grammar-limit.ts";
import type { GrammarPoint } from "./grammar-points-rows.ts";

/** The data of a worker: the id of the screen set and the points of the shard. */
export interface GrammarWorkerData {
  readonly grammarSet: string;
  readonly points: readonly GrammarPoint[];
}

/** This function gives a router strategy for a point of the grammar. Its name is the id of the point, and it routes with `routeConfig`. */
export function pointStrategy(point: GrammarPoint): Strategy<"router", object> {
  return { step: "router", name: point.id, describe: `The point ${point.index} of the grammar.`, defaults: {}, run: (graph) => routeConfig(graph, point.config) };
}

const data = workerData as Partial<GrammarWorkerData> | null;
if (parentPort !== null && data?.grammarSet !== undefined && data.points !== undefined) {
  const port = parentPort;
  const set = SCREEN_SETS[data.grammarSet]!;
  const inputs = screenInputs(set);
  const points = new Map(data.points.map((p) => [p.id, p]));
  port.on("message", ({ id, inputs: own }: PointTask) => {
    const strategy = pointStrategy(points.get(id)!);
    // An input and the variants of it run in one screen, because the stability compares them.
    const groups = Map.groupBy(inputs.filter((i) => own.includes(i.id)), (i) => i.base ?? i.id);
    for (const some of groups.values()) port.postMessage(screen("router", [strategy], { set, baseline: false, inputs: some }).records);
  });
  port.postMessage("ready");
}
