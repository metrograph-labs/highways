import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareScores, gapPenalty, parseTune, percentOf, rankStep, restOf, scoreOf, settingsOf, TUNE_OBJECTIVES, tuneStep, tuneText, type SettingRuns, type SweepPoint, type TuneScore } from "./tune-rows.ts";
import { strategyOfKey } from "../src/strategies/opt-in.ts";
import { joinSweeps, TUNE_FILE } from "./tune.ts";

const [ink, crossings] = TUNE_OBJECTIVES as [(typeof TUNE_OBJECTIVES)[number], (typeof TUNE_OBJECTIVES)[number]];
const measures = (over: Record<string, number | null> = {}): Record<string, number | null> => ({ length: 100, crossings: 9, clearance: 0.1, bends: 2, gap: 8, through: 0, ...over });
const point = (strategy: string, setting: string, input: number, m: Record<string, number | null>): SweepPoint => ({ id: `${strategy}/${setting}/drawn/f/d${input}`, values: { step: "router", strategy }, measures: m, group: `drawn/f/d${input}` });
/** This function gives the points of one setting on 4 inputs. */
const four = (strategy: string, setting: string, of: (input: number) => Record<string, number | null>): SweepPoint[] => [0, 1, 2, 3].map((i) => point(strategy, setting, i, measures(of(i))));
const score = (ratios: Partial<TuneScore["ratios"]>, over: Partial<TuneScore> = {}): TuneScore => ({ ratios: { length: 0, crossings: 0, clearance: 0, bends: 0, ...ratios }, percents: { length: 0, crossings: 0, clearance: 0, bends: 0 }, gaps: [0, 0, 0], through: 0, ...over });

describe("the settings of a sweep record", () => {
  it("reads the options from the id of a point, with the defaults first", () => {
    const settings = settingsOf([...four("a", "gap=8", () => ({})), ...four("a", "defaults", () => ({}))]).get("a")!;
    expect(settings.map((s) => s.options)).toEqual([{}, { gap: 8 }]);
    expect(settings[0]!.runs.size).toBe(4);
  });

  it("refuses two records with one strategy of one step", () => {
    const text = JSON.stringify({ points: four("corners", "defaults", () => ({})) });
    expect(() => joinSweeps([text, text])).toThrow(/router\/corners/);
  });

  it("leaves out a control and a name with no strategy, and keeps a strategy with no screen", () => {
    const names = ["corners", "one-trunk", "no-such-router", "stress"];
    const text = JSON.stringify({ points: names.flatMap((n) => four(n, "defaults", () => ({}))) });
    expect([...joinSweeps([text]).get("router")!.keys()]).toEqual(["corners", "stress"]);
  });
});

describe("the score of a setting", () => {
  const runs = (points: readonly SweepPoint[]): SettingRuns["runs"] => settingsOf(points).values().next().value![0]!.runs;
  const base = runs(four("base", "defaults", () => ({})));

  it("is the mean logarithm of the ratio to the reference, and a count of 0 has a ratio", () => {
    const s = scoreOf(runs(four("a", "defaults", () => ({ length: 50, crossings: 0 }))), base, [...base.keys()])!;
    expect(s.ratios.length).toBeCloseTo(Math.log(0.5), 3);
    expect(s.ratios.crossings).toBeCloseTo(Math.log(1 / 10), 3);
    expect(s.ratios.bends).toBe(0);
    expect(s.percents).toEqual({ length: -50, crossings: -90, clearance: 0, bends: 0 });
  });

  it("gives each ratio as a change in whole percent, and the committed record has the same numbers", () => {
    expect([1.12, 0.5, 1, 0.999].map((r) => percentOf(Math.log(r)))).toEqual([12, -50, 0, 0]);
    const settings = parseTune(readFileSync(TUNE_FILE, "utf8")).steps.flatMap((step) => step.strategies.flatMap((x) => x.settings));
    expect(settings.length).toBeGreaterThan(0);
    for (const x of settings) expect(x.percents).toEqual(Object.fromEntries(Object.entries(x.ratios).map(([m, log]) => [m, percentOf(log)])));
  });

  it("has no value when one input has no value", () => {
    expect(scoreOf(runs(four("a", "defaults", (i) => (i === 2 ? { length: null } : {}))), base, [...base.keys()])).toBeUndefined();
  });

  it("gives the same penalty to half of the target gap and to two times the target gap, and none without parallel routes", () => {
    expect(gapPenalty(4, 8)).toBeCloseTo(gapPenalty(16, 8), 12);
    expect(gapPenalty(8, 8)).toBe(0);
    expect(gapPenalty(null, 8)).toBe(0);
    expect(gapPenalty(0, 8)).toBeCloseTo(Math.log(16), 12);
  });
});

describe("the order under an objective", () => {
  it("puts a clear gain of the first measure before each gain of the others", () => {
    const lessInk = score({ length: Math.log(0.9) });
    const fewCrossings = score({ crossings: Math.log(0.01) });
    expect(compareScores(lessInk, fewCrossings, ink, 0)).toBeLessThan(0);
    expect(compareScores(lessInk, fewCrossings, crossings, 0)).toBeGreaterThan(0);
  });

  it("lets the other measures decide inside one band of 5%", () => {
    expect(compareScores(score({ length: Math.log(0.99) }), score({ crossings: Math.log(0.5) }), ink, 0)).toBeGreaterThan(0);
  });

  it("puts a setting with more routes through a box last", () => {
    expect(compareScores(score({ length: -2 }, { through: 1 }), score({}), ink, 0)).toBeGreaterThan(0);
  });

  it("reads the gap only with a target", () => {
    const wide = score({}, { gaps: [1, 0, 1] });
    expect(restOf(wide, ink)).toBe(0);
    expect(restOf(wide, ink, 4)).toBeGreaterThan(0);
    expect(restOf(wide, ink, 8)).toBe(0);
    expect(() => restOf(wide, ink, 5)).toThrow(/no target gap 5/);
  });

  it("is a total order: a sort gives the same result for each start order", () => {
    const list = [0.8, 0.99, 1.02, 1.3].flatMap((l) => [0.5, 1, 2].map((c) => score({ length: Math.log(l), crossings: Math.log(c) })));
    const sorted = [...list].sort((a, b) => compareScores(a, b, ink, 0));
    expect([...list].reverse().sort((a, b) => compareScores(a, b, ink, 0))).toEqual(sorted);
  });
});

describe("the tuning of a step", () => {
  const step = (points: readonly SweepPoint[]) => tuneStep("router", settingsOf(points), "base");
  const base = four("base", "defaults", () => ({}));

  it("gives the best setting for each objective", () => {
    const t = step([...base, ...four("a", "defaults", () => ({})), ...four("a", "x=1", () => ({ length: 80 })), ...four("a", "x=2", () => ({ crossings: 2 }))]);
    const a = t.strategies.find((s) => s.name === "a")!;
    expect(a.settings[a.best["ink"]!]!.options).toEqual({ x: 1 });
    expect(a.settings[a.best["crossings"]!]!.options).toEqual({ x: 2 });
    expect(rankStep(t, ink).map((r) => [r.place, r.name])).toEqual([[1, "a"], [2, "base"]]);
  });

  it("keeps the defaults when the gain is only on the inputs that chose the setting", () => {
    // The inputs 0 and 2 choose. The setting is worse on the inputs 1 and 3.
    const t = step([...base, ...four("a", "defaults", () => ({})), ...four("a", "x=1", (i) => ({ length: i % 2 === 0 ? 50 : 120 }))]);
    expect(t.strategies.find((s) => s.name === "a")!.best["ink"]).toBe(0);
  });

  it("keeps the best setting of one option when a setting of two options does not stay", () => {
    // The pair is the best setting on the inputs 0 and 2, and it is worse than the defaults on the inputs 1 and 3.
    const one = [...base, ...four("a", "defaults", () => ({})), ...four("a", "x=1", () => ({ length: 80 }))];
    const pair = four("a", "x=1,y=2", (i) => ({ length: i % 2 === 0 ? 50 : 120 }));
    const best = (points: readonly SweepPoint[]): unknown => {
      const a = step(points).strategies.find((s) => s.name === "a")!;
      return a.settings[a.best["ink"]!]!.options;
    };
    expect(best(one)).toEqual({ x: 1 });
    expect(best([...one, ...pair])).toEqual({ x: 1 });
    expect(best([...one, ...four("a", "x=1,y=2", () => ({ length: 50 }))])).toEqual({ x: 1, y: 2 });
  });

  it("gives the front of the settings: a dominated setting is not on it", () => {
    const t = step([...base, ...four("base", "x=1", () => ({ length: 120 })), ...four("base", "x=2", () => ({ length: 90, bends: 3 }))]);
    expect(t.strategies[0]!.front).toEqual([0, 2]);
  });

  it("names a strategy with no read, and needs the reference", () => {
    expect(step([...base, ...four("a", "defaults", (i) => (i === 0 ? { crossings: null } : {}))]).noRead).toEqual(["a"]);
    expect(() => tuneStep("router", settingsOf(four("a", "defaults", () => ({}))), "base")).toThrow(/no run of the reference base/);
  });

  it("gives a text that reads back to the same record", () => {
    const record = { schema: "tune-record/1", core: "0.0.0", steps: [step(base)] } as const;
    expect(parseTune(tuneText(record))).toEqual(record);
    expect(() => parseTune("{}")).toThrow(/tune-record\/1/);
  });
});

describe("the committed settings (TUNE)", () => {
  const { steps } = parseTune(readFileSync(TUNE_FILE, "utf8"));
  const all = steps.flatMap(({ step, strategies }) => strategies.map((s) => ({ key: `${step}/${s.name}`, ...s })));

  it("gives each strategy its front and its best setting under each of the three objectives", () => {
    expect(TUNE_OBJECTIVES).toHaveLength(3);
    for (const s of all) {
      expect(s.front.length, s.key).toBeGreaterThan(0);
      for (const { id } of TUNE_OBJECTIVES) expect(s.settings[s.best[id]!], `${s.key} under ${id}`).toBeDefined();
    }
  });

  it("has more than the defaults of each strategy with a number option, or the README gives the reason", () => {
    const readme = readFileSync(new URL("README.md", TUNE_FILE), "utf8");
    const swept = (key: string): boolean => {
      const s = strategyOfKey(key);
      return s.ok && Object.values(s.strategy.schema ?? {}).some((o) => (o as { readonly type: string }).type === "number" || (o as { readonly type: string }).type === "integer");
    };
    const only = all.filter((s) => s.settings.length === 1 && swept(s.key)).map((s) => s.name);
    expect(only).toEqual(["image", "repel", "rip-up"]);
    const reason = readme.split("\n").find((l) => l.includes("because their sweeps passed the limit")) ?? "";
    expect(only.filter((name) => !reason.includes(`\`${name}\``))).toEqual([]);
  });
});
