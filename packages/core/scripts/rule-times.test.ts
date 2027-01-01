import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { strategyIdeas } from "./strategy-ideas.ts";
import { UNSCREENED_STRATEGIES } from "../src/strategies/opt-in.ts";
import type { AnyStrategy } from "../src/strategies/model.ts";
import { loadIdeas } from "./ideas.ts";
import { boardTimes, claimRow, RULE_CLAIMS, ruleTimes, sharedRows, timeTables, type RuleTimes, type TimeRun } from "./rule-times-rows.ts";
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
    expect(runs.map((r) => r.reports.length)).toEqual([5, 5]);
    expect(ruleTimes(runs)).toEqual(record);
    const { claims, shared } = timeTables(record);
    expect(claims).toHaveLength(RULE_CLAIMS.length * 2);
    for (const row of [...claims, ...shared]) expect(catalog).toContain(row);
  });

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

  it("refuses a run with no report, a report with no such arm and a board with no time of `shared`", () => {
    const run = runs[0]!;
    expect(() => claimRow({ ...run, reports: [] }, RULE_CLAIMS[0]!)).toThrow("has no paired time report");
    expect(() => claimRow(run, { idea: "RULE-001", base: "rules-elastic", arm: "nothing", limit: 1 })).toThrow("no time of nothing");
    expect(() => sharedRows({ ...run, boards: [{ board: "b", ms: { energy: 1 } }] })).toThrow("The board b has no time of energy and of shared.");
  });

  it("has each rule router with no time in the module of the next run, and the header names each row", () => {
    const rows = (Object.values(untimed) as AnyStrategy[]).map((s) => s.name);
    const waiting = UNSCREENED_STRATEGIES.filter((s) => s.step === "router" && strategyIdeas([s]).some((i) => i.ideas.some((id) => id.startsWith("RULE-")))).map((s) => s.name);
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.filter((name) => !rows.includes(name))).toEqual([]);
    const header = readFileSync(new URL("screens/rule-untimed.ts", import.meta.url), "utf8").match(/as `module`, `([a-z,-]+)` as `strategy`/)![1]!;
    expect(header.split(",").sort()).toEqual([...rows].sort());
  });

  it("takes the median over the jobs for each router on each board", () => {
    const line = (ms: number) => [{ input: "b", strategy: "energy", ms }, { input: "b", strategy: "shared", ms: 1 }];
    expect(boardTimes([line(9), line(2), line(3)])).toEqual([{ board: "b", ms: { energy: 3, shared: 1 } }]);
  });
});
