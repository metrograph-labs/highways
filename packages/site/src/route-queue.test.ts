import { describe, expect, it } from "vitest";
import type { RouteReply, RouteRequest } from "./protocol.ts";
import { DROPPED, KEPT_REPLIES, OLD_ROUTE_MS, RouteQueue } from "./route-queue.ts";

/** This function gives a queue with a false worker and a false timer. The test ends each route by hand. */
function setup() {
  const sent: string[] = [];
  const workers: { stopped: boolean; end: () => void; fail: () => void }[] = [];
  const timers: { ms: number; act: () => void; on: boolean }[] = [];
  const queue = new RouteQueue({
    start: (reply, fail) => {
      let last: RouteRequest | undefined;
      const worker = {
        stopped: false,
        end: () => reply({ id: last!.id, ok: true, ms: 1 } as unknown as RouteReply),
        fail: () => fail("the worker broke"),
      };
      workers.push(worker);
      return {
        postMessage: (r) => {
          last = r;
          sent.push(r.fixture);
        },
        terminate: () => (worker.stopped = true),
      };
    },
    after: (ms, act) => {
      const t = { ms, act, on: true };
      timers.push(t);
      return () => (t.on = false);
    },
  });
  const ask = (key: string, urgent = true) => queue.ask(key, { fixture: key, pick: { router: "shared" } }, urgent);
  return { queue, ask, sent, workers, timers, end: () => workers.at(-1)!.end() };
}

describe("the queue of the routes", () => {
  it("routes one request at a time, the urgent ones first and in their order", () => {
    const { ask, sent, end } = setup();
    void ask("fill-1", false);
    void ask("fill-2", false);
    void ask("a");
    void ask("b");
    expect(sent).toEqual(["fill-1"]);
    end();
    end();
    end();
    expect(sent).toEqual(["fill-1", "a", "b", "fill-2"]);
  });

  it("gives the same reply for the same key, and moves a wanted route forward", async () => {
    const { ask, sent, end } = setup();
    void ask("a");
    void ask("fill-1", false);
    const later = ask("fill-2", false);
    expect(ask("fill-2")).toBe(later);
    end();
    expect(sent).toEqual(["a", "fill-2"]);
    end();
    expect((await later).ok).toBe(true);
    void ask("fill-2");
    end();
    expect(sent).toEqual(["a", "fill-2", "fill-1"]);
  });

  it("drops the moves of a slider that no longer count", async () => {
    const { queue, ask, sent, end } = setup();
    void ask("move-0");
    const replies = [1, 2, 3].map((i) => {
      queue.want([`move-${i}`]);
      return ask(`move-${i}`);
    });
    expect(await replies[0]).toMatchObject({ ok: false, error: DROPPED });
    expect(await replies[1]).toMatchObject({ ok: false, error: DROPPED });
    end();
    expect(sent).toEqual(["move-0", "move-3"]);
    end();
    expect((await replies[2])!.ok).toBe(true);
    // A dropped route is not in the store, so a later request routes it.
    void ask("move-1");
    expect(sent.at(-1)).toBe("move-1");
  });

  it("stops a slow old route after its time, and one long drag has one timer", async () => {
    const { queue, ask, sent, workers, timers } = setup();
    const slow = ask("slow");
    queue.want(["b"]);
    void ask("b");
    queue.want(["c"]);
    const c = ask("c");
    expect(timers.map((t) => [t.ms, t.on])).toEqual([[OLD_ROUTE_MS, true]]);
    timers[0]!.act();
    expect(workers[0]!.stopped).toBe(true);
    expect(await slow).toMatchObject({ ok: false, error: DROPPED });
    expect(sent).toEqual(["slow", "c"]);
    workers[1]!.end();
    expect((await c).ok).toBe(true);
  });

  it("keeps a route that the page wants again, and a route with nothing behind it", () => {
    const { queue, ask, workers, timers } = setup();
    void ask("a");
    queue.want(["b"]);
    queue.want(["a"]);
    expect(timers[0]!.on).toBe(false);
    queue.want(["b"]);
    timers[1]!.act();
    expect(workers[0]!.stopped).toBe(false);
  });

  it("ignores the reply of a stopped worker", async () => {
    const { queue, ask, workers, timers, sent } = setup();
    void ask("slow");
    queue.want(["b"]);
    const b = ask("b");
    timers[0]!.act();
    workers[0]!.end();
    void ask("c");
    expect(sent).toEqual(["slow", "b"]);
    workers[1]!.end();
    expect((await b).ok).toBe(true);
  });

  it("gives the error of a broken worker, and starts a new one", async () => {
    const { ask, workers, sent } = setup();
    const a = ask("a");
    void ask("b");
    workers[0]!.fail();
    expect(await a).toMatchObject({ ok: false, error: "the worker broke" });
    expect(sent).toEqual(["a", "b"]);
    expect(workers).toHaveLength(2);
  });

  it("forgets the oldest replies", () => {
    const { ask, sent, end } = setup();
    for (let i = 0; i <= KEPT_REPLIES; i++) {
      void ask(`r${i}`);
      end();
    }
    const n = sent.length;
    void ask(`r${KEPT_REPLIES}`);
    expect(sent).toHaveLength(n);
    void ask("r0");
    expect(sent).toHaveLength(n + 1);
  });
});
