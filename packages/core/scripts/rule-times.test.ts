import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { strategyIdeas } from "./strategy-ideas.ts";
import { OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "../src/strategies/opt-in.ts";
import type { AnyStrategy } from "../src/strategies/model.ts";
import { loadIdeas } from "./ideas.ts";
import { boardTimes, claimRow, RULE_CLAIMS, ruleTimes, sharedRows, timeTables, withRuns, type RuleTimes, type TimeRun } from "./rule-times-rows.ts";
import * as untimed from "./screens/rule-untimed.ts";

const DIR = new URL("data/rule-times/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("record.json", DIR), "utf8")) as RuleTimes;
const runs = readdirSync(DIR)
  .filter((f) => f.endsWith(".json.gz"))
  .map((f) => JSON.parse(gunzipSync(readFileSync(new URL(f, DIR))).toString("utf8")) as TimeRun);
const catalog = readFileSync(new URL("../../../docs/research/CATALOG.md", import.meta.url), "utf8");

/** This function gives a run in which each time of one arm is `factor` times as long. */
const scaled = (run: TimeRun, arm: string, factor: number): TimeRun => ({
  ...run,
  reports: run.reports.map((r) => ({ ...r, inputs: r.inputs.map((i) => ({ ...i, ms: { ...i.ms, [arm]: i.ms[arm]!.map((ms) => ms * factor) } })) })),
});

describe("the times of the rule solvers", () => {
  it("calculates the record again from the reports of the jobs, and the catalog has each row", () => {
    expect(runs.length).toBeGreaterThanOrEqual(2);
    expect(ruleTimes(runs)).toEqual(record);
    const { claims, shared } = timeTables(record);
    for (const { idea } of RULE_CLAIMS) for (const set of ["screen-v1", "screen-v2"]) expect(claims.some((row) => row.includes(idea) && row.includes(set)), `${idea} on ${set}`).toBe(true);
    for (const row of [...claims, ...shared]) expect(catalog).toContain(row);
  }, 30_000);

  it("has the median ratio of each claim in the note of its idea", () => {
    const notes = new Map(loadIdeas().map((i) => [i.id, (i["result"] as { readonly note?: string } | undefined)?.note ?? ""]));
    for (const c of record.claims) expect(notes.get(c.idea), `${c.idea} on ${c.set}`).toContain(c.ratio.toFixed(2));
  });

  it("changes the outcome when a router gets slower or faster, so the record is no constant", () => {
    const [v1] = runs.filter((r) => r.set === "screen-v1");
    const [moves, xpbd, energy] = RULE_CLAIMS;
    expect(claimRow(v1!, moves!).outcome).toBe("within");
    expect(claimRow(scaled(v1!, "rules-moves", 3), moves!).outcome).toBe("beyond");
    expect(claimRow(scaled(v1!, "xpbd", 0.3), xpbd!).outcome).toBe("within");
    expect(claimRow(scaled(v1!, "energy", 10), energy!).outcome).toBe("beyond");
  });

  it("refuses a run with fewer than 5 reports, a report of another mode, a report with no such arm and a board with no time of `shared`", () => {
    const run = runs[0]!;
    expect(() => claimRow({ ...run, reports: [] }, RULE_CLAIMS[0]!)).toThrow("has 0 paired time reports, and a run needs 5");
    expect(() => claimRow({ ...run, reports: run.reports.slice(1) }, RULE_CLAIMS[0]!)).toThrow("has 4 paired time reports");
    expect(() => claimRow({ ...run, reports: run.reports.map((r, i) => (i === 2 ? { ...r, mode: "process" as const } : r)) }, RULE_CLAIMS[0]!)).toThrow("not in mode fresh");
    expect(() => claimRow(run, { idea: "RULE-001", base: "rules-elastic", arm: "nothing", limit: 1 })).toThrow("no time of nothing");
    expect(() => sharedRows({ ...run, boards: [{ board: "b", ms: { energy: 1 } }] })).toThrow("The board b has no time of energy and of shared.");
    expect(() => sharedRows({ ...run, boards: [{ board: "a", ms: { shared: 1 } }, { board: "b", ms: { energy: 1, shared: 1 } }] })).toThrow("The board a has no time of energy and of shared.");
  });

  it("takes a run of other routers with no claim, and refuses a run with one arm of a claim", () => {
    const only = (names: readonly string[]): TimeRun => ({ ...runs[0]!, run: 1, set: "screen-v3", reports: runs[0]!.reports.map((r) => ({ ...r, arms: names })), boards: [{ board: "b", ms: { stress: 6, shared: 2 } }] });
    // One small run has no claim, so no interval is calculated and the test is quick.
    const other = ruleTimes([only(["shared", "stress"])]);
    expect(other.claims).toEqual([]);
    expect(other.shared).toEqual([{ set: "screen-v3", router: "stress", ratio: 3 }]);
    const first = { set: "screen-v1", router: "stress", ratio: 9 };
    expect(timeTables({ ...record, shared: [{ ...first, router: "energy" }, ...other.shared] }).shared).toEqual(["| `energy` | 9.00 | no read |", "| `stress` | no read | 3.00 |"]);
    // The runs are in the order of their numbers, so the table has the time of the last run of a set.
    expect(timeTables({ ...record, shared: [first, { ...first, ratio: 4 }] }).shared).toEqual(["| `stress` | 4.00 |"]);
    expect(() => ruleTimes([only(["shared", "xpbd"])])).toThrow("no time of rules-elastic");
    const partial = only(["shared", "stress"]);
    expect(() => ruleTimes([{ ...partial, reports: partial.reports.slice(2) }])).toThrow("The run 1 has 3 paired time reports, and a run needs 5.");
  });

  it("has one run of each number, and an added run replaces the kept one", () => {
    const again = { ...runs[0]!, commit: "new" };
    expect(withRuns(runs.slice(0, 2), [again]).map((r) => r.commit)).toEqual(["new", runs[1]!.commit]);
  });

  it("has each rule router with no time in the module of the next run, and the header names each row", () => {
    const rows = (Object.values(untimed) as AnyStrategy[]).map((s) => s.name);
    const ruleRouters = (list: readonly AnyStrategy[]): string[] => list.filter((s) => s.step === "router" && strategyIdeas([s]).some((i) => i.ideas.some((id) => id.startsWith("RULE-")))).map((s) => s.name);
    expect(ruleRouters(OPT_IN_STRATEGIES)).toContain("energy");
    const waiting = ruleRouters(UNSCREENED_STRATEGIES);
    expect(waiting.filter((name) => !rows.includes(name))).toEqual([]);
    const source = readFileSync(new URL("screens/rule-untimed.ts", import.meta.url), "utf8");
    expect(source.match(/as `module`, `([a-z,-]+)` as `strategy`/)![1]!.split(",").sort()).toEqual([...rows].sort());
    // With no base of the paired time, the run writes no report, and the script of the record refuses it.
    expect(source).toContain("`shared` as `paired`");
  });

  it("takes the median over the jobs for each router on each board", () => {
    const line = (ms: number) => [{ input: "b", strategy: "energy", ms }, { input: "b", strategy: "shared", ms: 1 }];
    expect(boardTimes([line(9), line(2), line(3)])).toEqual([{ board: "b", ms: { energy: 3, shared: 1 } }]);
    expect(boardTimes([[...line(9), { input: "b", strategy: "stress", ms: 0, skipped: "over 400 nodes" }]])).toEqual([{ board: "b", ms: { energy: 9, shared: 1 } }]);
  });
});
