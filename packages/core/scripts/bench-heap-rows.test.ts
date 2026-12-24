import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { listStrategies } from "../src/strategies/model.ts";
import { cellCap, cellFlags, cellName, judgeCell, leastCap, type HeapCell } from "./bench-heap-rows.ts";

const { cells } = JSON.parse(readFileSync(new URL("./data/bench-heap/cells.json", import.meta.url), "utf8")) as { cells: HeapCell[] };

describe("the heap gate of the bench", () => {
  it("holds each router of the nightly parts of 100 000 nodes, one time for each part of a cell", () => {
    const names = cells.map(cellName);
    expect(new Set(names).size).toBe(names.length);
    const nightly = listStrategies(STRATEGIES, "router")
      .filter((s) => (s.maxNodes ?? Infinity) >= 100_000)
      .map((s) => s.name);
    expect(new Set(cells.map((c) => c.router))).toEqual(new Set(nightly));
  });

  it("puts the cap between the least heap and two times the least heap", () => {
    for (const cell of cells) {
      expect(cellCap(cell)).toBeGreaterThan(1.3 * cell.leastMb);
      expect(cellCap(cell)).toBeLessThan(1.5 * cell.leastMb);
      expect(cellFlags(cellCap(cell))).toContain(`--max-old-space-size=${cellCap(cell)}`);
    }
  });

  it("gives a memory verdict only for the stop of V8 at its heap limit", () => {
    const end = { status: null, signal: "SIGABRT", stderr: "" };
    expect(judgeCell({ status: 0, signal: null, stderr: "" }, 100)).toEqual({ outcome: "pass" });
    for (const text of ["Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory", "Reached heap limit Allocation failed - JavaScript heap out of memory"])
      expect(judgeCell({ ...end, stderr: `x\nFATAL ERROR: ${text}\n` }, 100)).toEqual({ outcome: "beyond", why: "it needs more heap than its cap of 100 MB" });
    expect(judgeCell({ ...end, stderr: "Error: there is no heap limit" }, 100).outcome).toBe("no read");
    expect(judgeCell({ status: 1, signal: null, stderr: "TypeError" }, 100).outcome).toBe("no read");
  });

  it("finds the least cap to 5%", () => {
    for (const least of [17, 88, 239, 2000]) {
      const got = leastCap((cap) => cap >= least, 16, 4096);
      expect(got).toBeGreaterThanOrEqual(least);
      expect(got).toBeLessThanOrEqual(Math.max(least + 1, least * 1.05));
    }
  });
});
