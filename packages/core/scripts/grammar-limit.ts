// The time limit of each point of a grammar screen (D23 step 4). A few points cost most of the time, and the cost of a point is not known before its run.
// A router is synchronous code, so no timer of its own thread can stop it. The points thus run in a worker thread, and `superviseCases` ends a worker that passes the limit.
// The next point gets a new worker. The records of the finished inputs of a stopped point stay.
import type { Worker } from "node:worker_threads";
import { superviseCases, type SupervisedChild } from "@mark1russell7/rigor-bench/supervise";

/**
 * The time limit of one point on all its inputs, in seconds of the runner.
 * In the first screen, 1 of the 569 measured points took longer than 180 s on the slowest processor. The median is 4 s.
 */
export const POINT_LIMIT_S = 180;

/** One point to screen: its id and the ids of its inputs. */
export interface PointTask {
  readonly id: string;
  readonly inputs: readonly string[];
}

/** The result of one point. */
export interface PointResult<R> {
  readonly task: PointTask;
  /** One record for each finished input. */
  readonly records: readonly R[];
  /** The time of the point in its worker, with the measures of its routes. A stopped point has the time limit. */
  readonly seconds: number;
  /** The inputs with no record, because the limit stopped the point. The list is empty for a finished point. */
  readonly stopped: readonly string[];
}

/**
 * A message of a worker. The worker sends the records of each input as soon as it has them, and then the time of the point in seconds.
 * It writes the end of the point with `caseProgress` after that message, so no ended point is without its time.
 */
export type WorkerReply<R> = { readonly id: string; readonly records: readonly R[] } | { readonly id: string; readonly seconds: number };

/** The options of `screenPoints`. */
export interface ScreenPointsOptions<R> {
  /** This function starts a worker on the points that are left. The worker writes the start and the end of each point to the progress file. */
  readonly start: (left: readonly PointTask[]) => Worker;
  /** The file that the worker writes with `caseProgress`. */
  readonly progressFile: string;
  /** The time limit of each point, in seconds. */
  readonly limitS: number;
  /** This function is the callback for the result of each point, in the order of the points. */
  readonly done: (result: PointResult<R>) => void;
  /** This function gives the input of a record. */
  readonly inputOf: (record: R) => string;
  /** The time between two looks at the progress file, in milliseconds. The default is the one of `superviseCases`. */
  readonly pollMs?: number;
}

/**
 * This function screens each task in a worker, one after the other.
 * The time of a point starts when the worker starts the point, so the start of a worker does not count.
 *
 * @throws Error when a worker fails. The results before the failure are with `done`.
 */
export async function screenPoints<R>(tasks: readonly PointTask[], { start, progressFile, limitS, done, inputOf, pollMs }: ScreenPointsOptions<R>): Promise<void> {
  if (!(limitS > 0)) throw new Error(`The time limit of ${limitS} seconds is not more than 0.`);
  const open = new Map(tasks.map((task) => [task.id, { task, records: [] as R[] }]));
  let fault: unknown;
  const end = (id: string, seconds: number): void => {
    const point = open.get(id);
    // A point can send its time just before the supervisor stops its worker. It has a result then.
    if (point === undefined) return;
    open.delete(id);
    const has = new Set(point.records.map(inputOf));
    done({ ...point, seconds, stopped: point.task.inputs.filter((i) => !has.has(i)) });
  };
  const child = (left: readonly string[]): SupervisedChild => {
    const worker = start(tasks.filter((t) => left.includes(t.id)));
    worker.on("message", (reply: WorkerReply<R>) => {
      if ("seconds" in reply) end(reply.id, reply.seconds);
      else open.get(reply.id)?.records.push(...reply.records);
    });
    worker.on("error", (error) => (fault = error));
    return { stop: () => void worker.terminate(), exited: new Promise((resolve) => worker.on("exit", resolve)) };
  };
  const cases = tasks.map((t) => ({ id: t.id, budgetMs: limitS * 1000 }));
  const { code, left } = await superviseCases({ cases, progressFile, start: child, onEnd: ({ id }) => end(id, limitS), ...(pollMs === undefined ? {} : { pollMs }) });
  if (left.length > 0) throw fault instanceof Error ? fault : new Error(`The worker of the grammar screen ended with the code ${code} before the point ${left[0]}.`);
}
