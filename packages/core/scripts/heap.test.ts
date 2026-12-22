import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUDGETS_SCHEMA, capOf, judgeHeap, limitsOf, parseHeapRows, ROW_LINE, STEP_MB, withRuns, type HeapBudgets, type HeapRead } from "./heap-rows.ts";

const reads = (...pairs: readonly (readonly [number, number])[]): HeapRead[] => pairs.map(([rssMb, allocMb]) => ({ rssMb, allocMb }));
const saved = JSON.parse(readFileSync(new URL("./data/heap/budgets.json", import.meta.url), "utf8")) as HeapBudgets;

describe("the limits of the heap gate", () => {
  it("are the worst run plus the spread, with no margin factor", () => {
    const l = limitsOf(reads([400, 1000], [430, 1100], [420, 1050]));
    expect(l).toMatchObject({ rssMb: 460, allocMb: 1200, runs: 3 });
  });

  it("are one step above the worst run when the spread is smaller than a step", () => {
    expect(limitsOf(reads([200, 1000], [201, 1001]))).toMatchObject({ rssMb: 201 + STEP_MB, allocMb: Math.ceil(1001 * 1.05) });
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
    expect(judgeHeap(runs, { rssMb: l.rssMb!, allocMb: l.allocMb }, "").outcome).toBe("pass");
    expect(judgeHeap(runs, { rssMb: l.rssMb! + 1, allocMb: 1000 }, "")).toMatchObject({ outcome: "beyond", why: expect.stringContaining("peak RSS") as string });
    expect(judgeHeap(runs, { rssMb: 200, allocMb: l.allocMb + 1 }, "")).toMatchObject({ outcome: "beyond", why: expect.stringContaining("allocation count") as string });
  });

  it("fails on the count alone where the peak has no limit", () => {
    const wide = reads([200, 1000], [300, 1000]);
    expect(judgeHeap(wide, { rssMb: 5000, allocMb: 1000 }, "").outcome).toBe("pass");
    expect(judgeHeap(wide, { rssMb: 200, allocMb: 1100 }, "").outcome).toBe("beyond");
  });

  it("is a no read for a router with no run, and for a process with no row", () => {
    expect(judgeHeap(null, runs[0], "").outcome).toBe("no read");
    expect(judgeHeap([], runs[0], "").outcome).toBe("no read");
    expect(judgeHeap(runs, undefined, "stopped (134)")).toMatchObject({ outcome: "no read", why: "stopped (134)" });
  });

  it("says that a limit can go down after a gain of more than one step", () => {
    expect(judgeHeap(runs, { rssMb: 200, allocMb: 940 }, "").lower).toBe(true);
    expect(judgeHeap(runs, { rssMb: 200, allocMb: 960 }, "").lower).toBe(false);
  });
});

describe("the budget file", () => {
  it("has one read of each run for each router", () => {
    expect(saved.schema).toBe(BUDGETS_SCHEMA);
    for (const [name, own] of Object.entries(saved.routers)) expect(own?.length ?? 0, name).toBe(saved.runs.length);
    expect(new Set(saved.runs.map((r) => r.run)).size).toBe(saved.runs.length);
  });

  it("takes the rows of an artifact and of a log", () => {
    const row = { router: "a", rssMb: 10, allocMb: 20, env: { cpu: "x" } };
    const log = `2026-12-22T10:00:00Z ${ROW_LINE}${JSON.stringify(row)}\n2026-12-22T10:00:00Z heap: a: pass.\n`;
    expect(parseHeapRows(log)).toEqual([row]);
    expect(parseHeapRows(`${JSON.stringify(row)}\n`)).toEqual([row]);
    const base: HeapBudgets = { schema: BUDGETS_SCHEMA, runs: [], capRatio: 1.5, capFloorMb: 1, measureCapMb: 99, routers: { a: null } };
    const one = withRuns(base, [{ run: "1", commit: "c", rows: parseHeapRows(log) }], false);
    expect(one).toMatchObject({ runs: [{ run: "1", commit: "c", cpu: "x" }], routers: { a: [{ rssMb: 10, allocMb: 20 }] } });
    expect(capOf(base, null)).toBe(99);
    expect(capOf(one, one.routers["a"]!)).toBe(15);
    expect(() => withRuns(one, [{ run: "1", commit: "c", rows: [row] }], false)).toThrow("one time");
    expect(withRuns(one, [{ run: "1", commit: "c", rows: [row] }], true).routers["a"]).toHaveLength(1);
    expect(() => withRuns(one, [{ run: "2", commit: "c", rows: [] }], false)).toThrow("no row for a");
  });
});
