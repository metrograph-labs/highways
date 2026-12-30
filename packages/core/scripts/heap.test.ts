import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BUDGETS_SCHEMA, capOf, countFlags, judgeHeap, limitsOf, LIVE_STEP_MB, liveFlags, parseHeapRows, peakLive, ROW_LINE, STEP_MB, withRuns, youngHalfOf, type Collection, type HeapBudgets, type HeapRead } from "./heap-rows.ts";

const reads = (...pairs: readonly (readonly [number, number])[]): HeapRead[] => pairs.map(([rssMb, allocMb]) => ({ liveMb: 20, rssMb, allocMb }));
const saved = JSON.parse(readFileSync(new URL("./data/heap/budgets.json", import.meta.url), "utf8")) as HeapBudgets;

describe("the limits of the heap gate", () => {
  it("are the worst run plus the spread, with no margin factor", () => {
    const l = limitsOf(reads([400, 1000], [430, 1100], [420, 1050]));
    expect(l).toMatchObject({ rssMb: 460, allocMb: 1200, runs: 3 });
  });

  it("are one step above the worst run when the spread is smaller than a step", () => {
    expect(limitsOf(reads([200, 1000], [201, 1001]))).toMatchObject({ rssMb: 201 + STEP_MB, allocMb: Math.ceil(1001 * 1.05) });
  });

  it("take the live data with its own step, because its reads repeat to 1 MB", () => {
    const live = (...values: readonly number[]): number => limitsOf(values.map((liveMb) => ({ liveMb, rssMb: 200, allocMb: 1000 }))).liveMb;
    expect(live(12, 12.5)).toBe(Math.ceil(12.5 + LIVE_STEP_MB));
    expect(live(126, 126.3)).toBe(Math.ceil(126.3 * 1.05));
    expect(live(100, 110)).toBe(120);
  });

  // The commit of these three reads of `interchanges` is one commit. Only the moment of its collections differs.
  it("take the young space as the step of a router with a larger one", () => {
    const runs = [{ liveMb: 291.1, rssMb: 855, allocMb: 1000 }];
    const half = youngHalfOf("interchanges");
    for (const liveMb of [291.1, 396.8, 294.5]) expect(judgeHeap(runs, { liveMb, rssMb: 855, allocMb: 1000 }, "", half).outcome).toBe("pass");
    expect(judgeHeap(runs, { liveMb: 291.1 + half + 1, rssMb: 855, allocMb: 1000 }, "", half).outcome).toBe("beyond");
    expect(judgeHeap(runs, { liveMb: 396.8, rssMb: 855, allocMb: 1000 }, "", youngHalfOf("plugs")).outcome).toBe("beyond");
  });

  // These are the peaks of `gaps` in three CI runs of one source, before the gate fixed the order of the collections.
  it("have no peak for a router whose peak varies by more than 10%", () => {
    expect(limitsOf(reads([279, 1000], [274, 1000], [377, 1000])).rssMb).toBeNull();
    expect(limitsOf(reads([352, 1000], [355, 1000], [373, 1000])).rssMb).toBe(394);
  });

  it("refuse a router with no read", () => {
    expect(() => limitsOf([])).toThrow("one read or more");
  });
});

describe("the verdict of the heap gate", () => {
  const runs = reads([200, 1000], [204, 1002]);
  it("passes a read at the limit and fails a read above it", () => {
    const l = limitsOf(runs);
    expect(judgeHeap(runs, { liveMb: 20, rssMb: l.rssMb!, allocMb: l.allocMb }, "").outcome).toBe("pass");
    expect(judgeHeap(runs, { liveMb: 20, rssMb: l.rssMb! + 1, allocMb: 1000 }, "")).toMatchObject({ outcome: "beyond", why: expect.stringContaining("peak RSS") as string });
    expect(judgeHeap(runs, { liveMb: 20, rssMb: 200, allocMb: l.allocMb + 1 }, "")).toMatchObject({ outcome: "beyond", why: expect.stringContaining("allocation count") as string });
  });

  it("fails on the live data alone", () => {
    const l = limitsOf(runs);
    expect(judgeHeap(runs, { liveMb: l.liveMb, rssMb: 200, allocMb: 1000 }, "").outcome).toBe("pass");
    expect(judgeHeap(runs, { liveMb: l.liveMb + 0.1, rssMb: 200, allocMb: 1000 }, "")).toMatchObject({ outcome: "beyond", why: expect.stringContaining("peak live data") as string });
  });

  it("fails on the count alone where the peak has no limit", () => {
    const wide = reads([200, 1000], [300, 1000]);
    expect(judgeHeap(wide, { liveMb: 20, rssMb: 5000, allocMb: 1000 }, "").outcome).toBe("pass");
    expect(judgeHeap(wide, { liveMb: 20, rssMb: 200, allocMb: 1100 }, "").outcome).toBe("beyond");
  });

  it("is a no read for a router with no run, and for a process with no row", () => {
    expect(judgeHeap(null, runs[0], "").outcome).toBe("no read");
    expect(judgeHeap([], runs[0], "").outcome).toBe("no read");
    expect(judgeHeap(runs, undefined, "stopped (134)")).toMatchObject({ outcome: "no read", why: "stopped (134)" });
  });

  it("says that a limit can go down after a gain of more than one step", () => {
    expect(judgeHeap(runs, { liveMb: 20, rssMb: 200, allocMb: 940 }, "").lower).toBe(true);
    expect(judgeHeap(runs, { liveMb: 20, rssMb: 200, allocMb: 960 }, "").lower).toBe(false);
  });
});

describe("the budget file", () => {
  it("has one read of each run for each router", () => {
    expect(saved.schema).toBe(BUDGETS_SCHEMA);
    for (const [name, own] of Object.entries(saved.routers)) expect(own?.length ?? 0, name).toBe(saved.runs.length);
    expect(new Set(saved.runs.map((r) => r.run)).size).toBe(saved.runs.length);
  });

  it("takes the rows of an artifact and of a log", () => {
    const row = { router: "a", liveMb: 5, rssMb: 10, allocMb: 20, env: { cpu: "x" } };
    const log = `2026-12-22T10:00:00Z ${ROW_LINE}${JSON.stringify(row)}\n2026-12-22T10:00:00Z heap: a: pass.\n`;
    expect(parseHeapRows(log)).toEqual([row]);
    expect(parseHeapRows(`${JSON.stringify(row)}\n`)).toEqual([row]);
    const base: HeapBudgets = { schema: BUDGETS_SCHEMA, runs: [], capRatio: 1.5, capFloorMb: 1, measureCapMb: 99, routers: { a: null } };
    const one = withRuns(base, [{ run: "1", commit: "c", rows: parseHeapRows(log) }], false);
    expect(one).toMatchObject({ runs: [{ run: "1", commit: "c", cpu: "x" }], routers: { a: [{ liveMb: 5, rssMb: 10, allocMb: 20 }] } });
    expect(capOf(base, null)).toBe(99);
    expect(capOf(one, one.routers["a"]!)).toBe(15);
    expect(() => withRuns(one, [{ run: "1", commit: "c", rows: [row] }], false)).toThrow("one time");
    expect(withRuns(one, [{ run: "1", commit: "c", rows: [row] }], true).routers["a"]).toHaveLength(1);
    expect(() => withRuns(one, [{ run: "2", commit: "c", rows: [] }], false)).toThrow("no row for a");
    const { liveMb: _live, ...old } = row;
    expect(() => withRuns(base, [{ run: "3", commit: "c", rows: parseHeapRows(JSON.stringify(old)) }], false)).toThrow("no live data for a");
  });
});

describe("the peak live data", () => {
  const after = (gcType: string, usedHeapSize: number, externalMemory = 0): Collection => ({ gcType, afterGC: { heapStatistics: { usedHeapSize, externalMemory } } });
  it("is the largest heap after a full collection, with its external memory", () => {
    expect(peakLive([after("MarkSweepCompact", 50), after("MarkSweepCompact", 30, 40), after("MarkSweepCompact", 60)])).toBe(70);
    // A scavenge leaves the garbage of the old space, so its heap is not live data.
    expect(peakLive([after("Scavenge", 900), after("MarkSweepCompact", 50)])).toBe(50);
    expect(() => peakLive([after("Scavenge", 900)])).toThrow("no full collection");
  });

  it("comes from a process with full collections and a young space of a fixed size", () => {
    const half = (router: string): string[] => liveFlags(router, 1024).filter((f) => f.includes("semi-space"));
    expect(liveFlags("plugs", 1024)).toEqual(expect.arrayContaining([...countFlags(1024), "--gc-global", "--expose-gc"]));
    expect(half("plugs")).toEqual(["--min-semi-space-size=16", "--max-semi-space-size=16"]);
    expect(half("search")).toEqual(["--min-semi-space-size=128", "--max-semi-space-size=128"]);
    // The count keeps the usual collections, because full ones add to it.
    expect(countFlags(1024)).not.toContain("--gc-global");
  });

  // Code from the compile cache adds to the live data of a process, so these processes have no cache, as in the job of the gate.
  // Each process routes the dense board one time with `plugs`, which is the router with the largest move of its peak RSS.
  it("does not move with the data before the route, and moves with the data that the route holds", { timeout: 120_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), "heap-live-"));
    const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
    const read = (id: string, options: readonly string[], env: Record<string, string> = {}): HeapRead => {
      const out = join(dir, `${id}.jsonl`);
      execFileSync(process.execPath, [...liveFlags("plugs", 1024), ...options, here("./heap.ts"), "--router", "plugs", "--read", "live", "--fixture", here("./data/scale/route-scale-fixture.json.gz"), "--out", out], { env: { ...process.env, NODE_DISABLE_COMPILE_CACHE: "1", ...env } });
      return { allocMb: 100, ...(JSON.parse(readFileSync(out, "utf8")) as Pick<HeapRead, "liveMb" | "rssMb">) };
    };
    const kept = (kb: number): string => `--import=data:text/javascript,globalThis.kept=Array.from({length:${kb}},()=>new Array(126).fill(1))`;
    const held = (mb: number): HeapRead => read(`held-${mb}`, [`--import=${new URL("./gates/flip-memory.ts", import.meta.url).href}`], { FLIP_ALLOCATE_MB: String(mb) });
    try {
      const clean = [read("clean", []), read("kept-300", [kept(300)]), read("kept-2000", [kept(2000)])];
      const values = clean.map((r) => r.liveMb);
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(LIVE_STEP_MB / 2);
      const fault = held(5);
      expect(fault.liveMb - Math.max(...values)).toBeGreaterThan(4);
      expect(judgeHeap(clean, fault, "")).toMatchObject({ outcome: "beyond", why: expect.stringContaining("peak live data") as string });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
