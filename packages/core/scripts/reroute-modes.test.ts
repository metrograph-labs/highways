import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { formatModes, MODE_CHANGES, MODE_ROUTERS, modeProblems, type ModeRow, modeRows, type ModeValues, TIME_LIMIT } from "./reroute-modes.ts";

describe("the two modes of reroute in the benchmark", () => {
  let rows: ModeRow[] = [];
  beforeAll(() => {
    rows = modeRows();
  }, 60_000);
  /** This function changes the values of the mode `incremental` of each row. */
  const withIncremental = (change: (row: ModeRow) => Partial<ModeValues>): ModeRow[] => rows.map((row) => ({ ...row, modes: { ...row.modes, incremental: { ...row.modes.incremental, ...change(row) } } }));
  const withTimes = (incremental: number, full: number): ModeRow[] => rows.map((row) => ({ ...row, modes: { incremental: { ...row.modes.incremental, ms: incremental }, full: { ...row.modes.full, ms: full } } }));

  it("has one row for each router and change, and the gate passes: less work than full, and no more moved routes", () => {
    expect(rows.map((row) => `${row.router} ${row.change}`)).toEqual(MODE_ROUTERS.flatMap(({ router }) => MODE_CHANGES.map((change) => `${router.name} ${change}`)));
    expect(modeProblems(rows)).toEqual([]);
  });

  it("fails when incremental routes each edge again, for each router", () => {
    const problems = modeProblems(withIncremental((row) => row.modes.full));
    for (const { router } of MODE_ROUTERS) expect(problems.some((line) => line.startsWith(`${router.name}: incremental does 1.000`)), router.name).toBe(true);
  });

  it("fails when incremental moves more than full, when it is slower, and when a router has no row", () => {
    expect(modeProblems(withIncremental((row) => ({ moved: row.modes.full.moved + 0.01 })))).toHaveLength(rows.length);
    expect(modeProblems(withIncremental((row) => ({ mean: row.modes.full.mean + 0.01 })))).toHaveLength(rows.length);
    expect(modeProblems(withTimes(2, 2 * TIME_LIMIT))).toEqual([]);
    expect(modeProblems(withTimes(2.1, 2 * TIME_LIMIT))).toHaveLength(MODE_ROUTERS.length);
    expect(modeProblems([])).toEqual(MODE_ROUTERS.map(({ router }) => `${router.name} has no row.`));
  });

  it("reads the time of the two modes with repeat, and the table has each row", () => {
    const [timed] = modeRows({ routers: MODE_ROUTERS.slice(0, 1), nodes: 30, seeds: 1, repeat: 1 });
    expect(timed!.modes.incremental.ms).toBeGreaterThan(0);
    expect(timed!.modes.full.ms).toBeGreaterThan(0);
    expect(formatModes(rows).split("\n")).toHaveLength(rows.length + 2);
    expect(formatModes([timed!])).toMatch(/\| corners \| resize \| [\d.]+% \| [\d.]+ \/ [\d.]+ \|/);
  });

  it("is in the side tables of the benchmark, and a break fails the script", () => {
    const script = readFileSync(new URL("./bench.ts", import.meta.url), "utf8");
    const side = script.slice(script.indexOf("function sideTables()"));
    expect(side).toContain("show(formatModes(modes));");
    expect(side).toMatch(/for \(const problem of modeProblems\(modes\)\) \{\s+console\.error\(problem\);\s+process\.exitCode = 1;/);
  });
});
