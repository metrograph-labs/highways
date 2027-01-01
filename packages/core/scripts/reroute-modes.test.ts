import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { WORK } from "../src/work.ts";
import { formatModes, formatModeTimes, MODE_CHANGES, MODE_ROUTERS, modeProblems, type ModeRow, modeRows, modeTimes, type ModeValues, readmeRows } from "./reroute-modes.ts";

describe("the two modes of reroute in the benchmark", () => {
  let rows: ModeRow[] = [];
  beforeAll(() => {
    rows = modeRows();
  }, 60_000);
  /** This function changes the values of the mode `incremental` of each row. */
  const withIncremental = (change: (row: ModeRow) => Partial<ModeValues>): ModeRow[] => rows.map((row) => ({ ...row, modes: { ...row.modes, incremental: { ...row.modes.incremental, ...change(row) } } }));

  it("has one row for each router and change, and the gate passes: less work than full, and no more moved routes", () => {
    expect(rows.map((row) => `${row.router} ${row.change}`)).toEqual(MODE_ROUTERS.flatMap(({ router }) => MODE_CHANGES.map((change) => `${router.name} ${change}`)));
    expect(modeProblems(rows)).toEqual([]);
  });

  it("fails when incremental routes each edge again, for each router", () => {
    const problems = modeProblems(withIncremental((row) => row.modes.full));
    for (const { router } of MODE_ROUTERS) expect(problems.some((line) => line.startsWith(`${router.name}: incremental does 1.000`)), router.name).toBe(true);
  });

  it("fails when incremental moves more than full, and when a router has no row", () => {
    expect(modeProblems(withIncremental((row) => ({ moved: row.modes.full.moved + 0.01 })))).toHaveLength(rows.length);
    expect(modeProblems(withIncremental((row) => ({ mean: row.modes.full.mean + 0.01 })))).toHaveLength(rows.length);
    expect(modeProblems([])).toEqual(MODE_ROUTERS.map(({ router }) => `${router.name} has no row.`));
  });

  it("reads the time with the paired arms: a time within the limit passes, and a time beyond the limit fails", () => {
    // The clock of this test counts the work, so each run gives the same times.
    const read = (limit: number) => modeTimes({ nodes: 60, seeds: 1, rounds: 6, limit, clock: () => WORK.corner + WORK.sight });
    const good = read(1);
    expect(good.map(({ router, verdict }) => [router, verdict.outcome])).toEqual(MODE_ROUTERS.map(({ router }) => [router.name, "within"]));
    expect(modeProblems(rows, good)).toEqual([]);
    const slow = read(0.1);
    expect(modeProblems(rows, slow)).toHaveLength(MODE_ROUTERS.length);
    expect(formatModeTimes(slow).split("\n").slice(2).every((line) => line.endsWith("| beyond |"))).toBe(true);
    // A noisy run is no break, and the table shows the word.
    const noisy = good.map((time) => ({ ...time, verdict: { ...time.verdict, outcome: "cannot decide" as const } }));
    expect(modeProblems(rows, noisy)).toEqual([]);
    expect(formatModeTimes(noisy)).toContain("| cannot decide |");
  });

  it("gives the numbers of the table in the README of the package", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    for (const row of readmeRows(rows)) expect(readme).toContain(row);
    expect(formatModes(rows).split("\n")).toHaveLength(rows.length + 2);
  });

  it("is in the side tables of the benchmark, and a break fails the script", () => {
    const script = readFileSync(new URL("./bench.ts", import.meta.url), "utf8");
    const side = script.slice(script.indexOf("function sideTables()"));
    expect(side).toContain("show(formatModes(modes));");
    expect(side).toContain("show(formatModeTimes(times));");
    expect(side).toMatch(/for \(const problem of modeProblems\(modes, times\)\) \{\s+console\.error\(problem\);\s+process\.exitCode = 1;/);
  });
});
