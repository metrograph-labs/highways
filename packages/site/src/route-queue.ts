// The queue of the demo between the page and its worker. The worker routes one request at a time.
// A slider asks for a route at each move, so the queue drops the routes that nobody waits for, and it stops a slow old route.
import type { RouteReply, RouteRequest } from "./protocol.ts";

/** The part of a worker that the queue uses. */
export interface QueueWorker {
  postMessage(request: RouteRequest): void;
  terminate(): void;
}

/** The parts that the queue gets from the page, so a test can give its own. */
export interface QueueParts {
  /** This function starts a worker. The worker gives each reply to `reply`, and a fault of its own to `fail`. */
  readonly start: (reply: (r: RouteReply) => void, fail: (error: string) => void) => QueueWorker;
  /** This function starts a timer, and it gives the function that stops the timer. */
  readonly after?: (ms: number, act: () => void) => () => void;
}

/** The time that an old route gets to end, in milliseconds. A new worker needs time to start, so a fast route is not worth a stop. */
export const OLD_ROUTE_MS = 400;

/** The number of replies that the queue keeps. A slider makes many of them, and each one holds its routes. */
export const KEPT_REPLIES = 80;

/** The error of a route that the queue dropped, because a newer request took its place. */
export const DROPPED = "A newer request took the place of this route.";

interface Job {
  readonly key: string;
  readonly request: RouteRequest;
  readonly urgent: boolean;
  readonly promise: Promise<RouteReply>;
  readonly resolve: (r: RouteReply) => void;
}

const timer = (ms: number, act: () => void): (() => void) => {
  const id = setTimeout(act, ms);
  return () => clearTimeout(id);
};

/** The queue: a request of the visitor goes before the requests that fill the cache. */
export class RouteQueue {
  readonly #parts: QueueParts;
  /** The replies and the open requests by key, the oldest use first. */
  readonly #kept = new Map<string, Promise<RouteReply>>();
  #waiting: Job[] = [];
  #running: Job | undefined;
  #worker: QueueWorker | undefined;
  #stopTimer: (() => void) | undefined;
  /** The old route that the timer is for. */
  #timed: Job | undefined;
  #next = 1;

  constructor(parts: QueueParts) {
    this.#parts = parts;
  }

  /** This method gives the reply of a request. The same key gives the same reply. An urgent request goes before each request that is not urgent. */
  ask(key: string, request: Omit<RouteRequest, "id">, urgent: boolean): Promise<RouteReply> {
    const kept = this.#kept.get(key);
    if (kept) {
      this.#kept.delete(key);
      this.#kept.set(key, kept);
      const i = urgent ? this.#waiting.findIndex((j) => j.key === key && !j.urgent) : -1;
      if (i >= 0) this.#place({ ...this.#waiting.splice(i, 1)[0]!, urgent: true });
      return kept;
    }
    let resolve!: (r: RouteReply) => void;
    const promise = new Promise<RouteReply>((r) => (resolve = r));
    const job: Job = { key, request: { ...request, id: this.#next++ }, urgent, promise, resolve };
    this.#place(job);
    this.#kept.set(key, promise);
    this.#pump();
    return promise;
  }

  /**
   * This method tells the queue the keys that the page waits for. Each other urgent request that did not start gets the reply `DROPPED`.
   * An old route that runs gets `OLD_ROUTE_MS` to end. Then the queue stops its worker and starts the next request.
   */
  want(keys: readonly string[]): void {
    const wanted = new Set(keys);
    const old = this.#waiting.filter((j) => j.urgent && !wanted.has(j.key));
    this.#waiting = this.#waiting.filter((j) => !old.includes(j));
    for (const job of old) this.#drop(job);
    const running = this.#running;
    const isOld = running !== undefined && !wanted.has(running.key);
    // The time of an old route counts from the first request that left it, so a long drag of a slider does not start the time again.
    if (isOld && this.#timed === running) return;
    this.#stopTimer?.();
    this.#stopTimer = undefined;
    this.#timed = isOld ? running : undefined;
    if (!isOld) return;
    this.#stopTimer = (this.#parts.after ?? timer)(OLD_ROUTE_MS, () => {
      // A route that no request waits behind can run to its end.
      this.#timed = undefined;
      if (this.#running !== running || !this.#waiting.some((j) => j.urgent)) return;
      this.#worker?.terminate();
      this.#worker = undefined;
      this.#running = undefined;
      this.#drop(running);
      this.#pump();
    });
  }

  /** This method puts an urgent job after the other urgent jobs, and each other job at the end. */
  #place(job: Job): void {
    const i = job.urgent ? this.#waiting.findIndex((j) => !j.urgent) : -1;
    if (i >= 0) this.#waiting.splice(i, 0, job);
    else this.#waiting.push(job);
  }

  #drop(job: Job): void {
    this.#kept.delete(job.key);
    job.resolve({ id: job.request.id, ok: false, error: DROPPED });
  }

  #end(worker: QueueWorker | undefined, reply: RouteReply): void {
    const job = this.#running;
    if (worker !== this.#worker || job?.request.id !== reply.id) return;
    this.#running = undefined;
    job.resolve(reply);
    // The queue forgets the oldest replies. An open request stays, because the page waits for it.
    const open = new Set(this.#waiting.map((j) => j.key));
    for (const key of [...this.#kept.keys()]) if (this.#kept.size > KEPT_REPLIES && !open.has(key)) this.#kept.delete(key);
    this.#pump();
  }

  #pump(): void {
    if (this.#running) return;
    const job = this.#waiting.shift();
    if (!job) return;
    this.#running = job;
    if (!this.#worker) {
      const worker: QueueWorker = this.#parts.start(
        (reply) => this.#end(worker, reply),
        (error) => {
          // A worker with a fault of its own gives no reply. The next request gets a new worker.
          if (worker !== this.#worker || !this.#running) return;
          const id = this.#running.request.id;
          this.#kept.delete(this.#running.key);
          worker.terminate();
          this.#worker = undefined;
          this.#end(undefined, { id, ok: false, error });
        },
      );
      this.#worker = worker;
    }
    this.#worker.postMessage(job.request);
  }
}
