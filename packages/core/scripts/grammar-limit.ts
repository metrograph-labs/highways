// The time limit of each point of a grammar screen (D23 step 4). A few points cost most of the time, and the cost of a point is not known before its run.
// A router is synchronous code, so no timer of its own thread can stop it. Each point thus runs in a worker thread, and the limit ends the worker.
// The next point gets a new worker. The records of the finished inputs of a stopped point stay.
import type { Worker } from "node:worker_threads";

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
  /** The time of the point in its worker, with the measures of its routes. */
  readonly seconds: number;
  /** The inputs with no record, because the limit stopped the point. The list is empty for a finished point. */
  readonly stopped: readonly string[];
}

/** The messages of a worker. It sends `ready` one time, and then the records of each input of its point. */
export type WorkerReply<R> = "ready" | readonly R[];

/** This function gives the first value that `start` sends to its callback. An error or an early end of the worker rejects it. */
function reply<T>(worker: Worker, start: (done: (value: T) => void) => { readonly message: (value: unknown) => void; readonly stop?: () => void }): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const end = (): void => {
      worker.off("message", own.message).off("error", failed).off("exit", left);
      own.stop?.();
    };
    const failed = (error: unknown): void => {
      end();
      reject(error instanceof Error ? error : new Error(String(error)));
    };
    const left = (code: number): void => failed(new Error(`The worker of the grammar screen ended with the code ${code} before its point.`));
    const own = start((value) => {
      end();
      resolve(value);
    });
    worker.on("message", own.message).on("error", failed).on("exit", left);
  });
}

/**
 * This function screens each task in a worker, one after the other, and gives each result to `done`.
 * The time of a task starts when its worker is ready, so the start of a worker does not count.
 *
 * @param start - This function starts a worker. The worker sends `ready`, gets one task at a time, and sends the records of each input.
 * @param limitS - The time limit of each task, in seconds.
 * @param inputOf - This function gives the input of a record.
 * @throws Error when a worker fails. The results before the failure are with `done`.
 */
export async function screenPoints<R>(tasks: readonly PointTask[], start: () => Worker, limitS: number, done: (result: PointResult<R>) => void, inputOf: (record: R) => string): Promise<void> {
  if (!(limitS > 0)) throw new Error(`The time limit of ${limitS} seconds is not more than 0.`);
  let worker: Worker | undefined;
  try {
    for (const task of tasks) {
      if (task.inputs.length === 0) {
        done({ task, records: [], seconds: 0, stopped: [] });
        continue;
      }
      if (worker === undefined) {
        const next = start();
        worker = next;
        await reply<void>(next, (ready) => ({ message: () => ready() }));
      }
      const records: R[] = [];
      const own = worker;
      const from = performance.now();
      const finished = await reply<boolean>(own, (end) => {
        const timer = setTimeout(() => end(false), limitS * 1000);
        own.postMessage(task);
        return {
          message: (value) => {
            records.push(...(value as readonly R[]));
            if (records.length >= task.inputs.length) end(true);
          },
          stop: () => clearTimeout(timer),
        };
      });
      const seconds = (performance.now() - from) / 1000;
      if (!finished) {
        worker = undefined;
        // An error of a worker that ends is not an error of the screen.
        own.on("error", () => {});
        await own.terminate();
      }
      const has = new Set(records.map(inputOf));
      done({ task, records, seconds, stopped: task.inputs.filter((i) => !has.has(i)) });
    }
  } finally {
    await worker?.terminate();
  }
}
