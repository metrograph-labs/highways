// The test that the sets and the fit of the portfolio router are current: the script `portfolio-sets.ts` makes the same files from the short table of the runs and the times.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formName, residualsOf } from "../../scripts/portfolio-api-report.ts";
import type { OracleRecord } from "../../scripts/oracle.ts";
import { BAND_BUDGET_MS, chooseSets, FIT_PATH, fitSource, fitTargets, modelMs, readOptima, readResiduals, readShortRuns, readTimes, SETS_PATH, setsSource, type FitCell, type FitResiduals } from "../../scripts/portfolio-sets.ts";
import { PORTFOLIO_BANDS, PORTFOLIO_CAPS, PORTFOLIO_RULES } from "./bands.ts";
import { PORTFOLIO_FIT } from "./fit.ts";
import { PORTFOLIO_SETS } from "./sets.ts";

describe("the sets of the portfolio router", () => {
  it("are the sets and the fit that the script chooses from the short table of the runs and the times", () => {
    const short = readShortRuns();
    const times = readTimes();
    const residuals = readResiduals();
    const targets = fitTargets(residuals);
    const choices = chooseSets(short, readOptima(), { times, targets });
    expect(readFileSync(SETS_PATH, "utf8").replace(/\r\n/g, "\n")).toBe(setsSource(choices, short.sources));
    expect(readFileSync(FIT_PATH, "utf8").replace(/\r\n/g, "\n")).toBe(fitSource(choices, times.source, targets, residuals.source));
  }, 60_000);

  // A band above 40 nodes can have an empty set: there, no member of the train seeds gives more B1 than the base under the guard.
  it("has a set for each rule, cap and band, with no base and no repeat, and a fit that is a prefix of the set", () => {
    for (const rule of PORTFOLIO_RULES)
      for (const cap of PORTFOLIO_CAPS)
        for (const band of PORTFOLIO_BANDS) {
          const set = PORTFOLIO_SETS[`${rule}|${cap}|${band.id}`];
          expect(set, `${rule} ${cap} ${band.id}`).toBeDefined();
          if (band.maxNodes <= 40) expect(set!.length).toBeGreaterThan(0);
          expect(set!.length).toBeLessThanOrEqual(8);
          expect(set).not.toContain("shared");
          expect(new Set(set).size).toBe(set!.length);
          // The node limits do not go up along the fit.
          const fit = PORTFOLIO_FIT[`${rule}|${cap}|${band.id}`];
          expect(fit, `${rule} ${cap} ${band.id}`).toBeDefined();
          expect(fit!.map(([s]) => s)).toEqual(set!.slice(0, fit!.length));
          for (let i = 1; i < fit!.length; i++) expect(fit![i]![1]).toBeLessThanOrEqual(fit![i - 1]![1]);
        }
  });
});

const cell = (nodes: number, members: number, ms: number, modelMs: number): FitCell => ({ rule: "all", cap: 1.5, nodes, members, ms, modelMs });
const check = (cells: readonly FitCell[]): FitResiduals => ({ schema: "portfolio-residuals/1", source: "check", times: "times", cells });

describe("the target of the fit of each band", () => {
  it("is the budget over the q90 of the measured time over the model time", () => {
    // 11 ratios from 1.0 to 1.2 in steps of 0.02: the q90 is 1.18.
    const cells = Array.from({ length: 11 }, (_, i) => cell(12, 1, 100 + 2 * i, 100));
    const target = fitTargets(check(cells))["n1-12"]!;
    expect(target).toEqual({ ms: 42.3, factor: 1.18, cells: 11, pooled: false });
  });

  it("does not count a cell where the base runs alone, and gives a band with no other cell the factor of all bands", () => {
    const targets = fitTargets(check([cell(12, 2, 44, 40), cell(12, 0, 99, 10), cell(64, 0, 99, 10)]));
    expect(targets["n1-12"]).toEqual({ ms: 45.4, factor: 1.1, cells: 1, pooled: false });
    expect(targets["n41-64"]).toEqual({ ...targets["n1-12"], pooled: true });
  });

  it("never goes above the budget, and refuses a check with no member", () => {
    expect(fitTargets(check([cell(12, 1, 30, 40)]))["n1-12"]!.ms).toBe(BAND_BUDGET_MS);
    expect(() => fitTargets(check([cell(12, 0, 5, 5)]))).toThrow(RangeError);
  });

  it("holds the predicted time of each fit in the budget, with the margin of its band", () => {
    const times = readTimes();
    const targets = fitTargets(readResiduals());
    for (const [key, fit] of Object.entries(PORTFOLIO_FIT)) {
      const band = PORTFOLIO_BANDS.find((b) => key.endsWith(`|${b.id}`))!;
      const { factor } = targets[band.id]!;
      for (const nodes of new Set(fit.map(([, limit]) => limit))) {
        const names = fit.filter(([, limit]) => limit >= nodes).map(([name]) => name);
        expect(modelMs(names, times, nodes) * factor, `${key} at ${nodes} nodes`).toBeLessThanOrEqual(BAND_BUDGET_MS);
      }
    }
  });

  it("comes from a router check: the median time of the form `fit` against the model of its members", () => {
    const times = readTimes();
    const record = (ms: number, seed: number): OracleRecord => ({ strategy: formName("collection", 1.5, "fit"), input: `exact-large/x/${seed}`, seed, nodes: 64, ms, measures: {} }) as unknown as OracleRecord;
    const residuals = residualsOf([record(40, 5), record(42, 6), record(90, 7)], times, "run");
    const members = PORTFOLIO_FIT["collection|1.5|n41-64"]!.map(([name]) => name);
    expect(residuals.cells).toEqual([{ rule: "collection", cap: 1.5, nodes: 64, members: members.length, ms: 42, modelMs: Math.round(100 * modelMs(members, times, 64)) / 100 }]);
  });
});
