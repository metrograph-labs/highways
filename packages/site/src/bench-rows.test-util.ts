import type { PageBenchRow } from "./bench-rows.ts";

/** This function gives a row of `bench.json` that the pages can read, with the changes of a test. */
export function benchRow(changes: Readonly<Record<string, unknown>> = {}): PageBenchRow {
  const row: PageBenchRow = { router: "corners", fixture: "tiny", nodes: 6, edges: 7, ms: 1.5, violations: 0, quality: { ink: 900, crossings: 2, crossingsEstimated: false, bends: 1.5, detour: 1.1 }, paired: undefined };
  return { ...row, ...changes };
}
