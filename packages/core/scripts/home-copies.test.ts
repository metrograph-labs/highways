import { readFileSync } from "node:fs";
import * as contract from "@mark1russell7/layout-contract";
import * as generators from "@mark1russell7/rigor-generators";
import * as statistics from "@mark1russell7/rigor-statistics";
import * as space from "@mark1russell7/strategy-space";
import { describe, expect, it } from "vitest";
import { countOverlaps } from "../src/bench/links.ts";
import { kendallTau, quantile, summarize } from "../src/bench/measures/stats.ts";
import { regionBounds } from "../src/bench/screen/forms.ts";
import { bootstrapMedian } from "../src/bench/screen/gap.ts";
import { signTestPower } from "../src/bench/screen/set.ts";
import { crossingPoint, inflate, polylineLength } from "../src/geom.ts";
import { sweepValues } from "../src/strategies/options.ts";
import { spreadOf } from "./case-order-verdict.ts";
import { quantileOf } from "./gates/paired.ts";
import { HOME_COPIES } from "./home-copies.ts";
import { bootstrap, type BacktestPair } from "./queue.ts";

/** The home packages that highways installs, with their exports. */
const HOMES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "@mark1russell7/layout-contract": contract,
  "@mark1russell7/rigor-generators": generators,
  "@mark1russell7/rigor-statistics": statistics,
  "@mark1russell7/strategy-space": space,
};
const sourceOfFile = (file: string): string => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");

/** This function gives the result of a call, or the text `throws`. */
const resultOf = (call: () => unknown): unknown => {
  try {
    return call();
  } catch {
    return "throws";
  }
};
const LIST = [3, 1, 4, 1, 5, 9, 2, 6];
const PAIRS: readonly BacktestPair[] = LIST.map((n, i) => ({ id: `i${i}`, strategy: `s${i}`, predicted: n, measured: (i * 5) % 7 }));
const rho = (xs: readonly BacktestPair[]): number => statistics.spearman(xs.map((p) => p.predicted), xs.map((p) => p.measured));
const [A, B, C, D] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1e-10, y: -1 }, { x: 1e-10, y: 1 }];
const LINE = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37) / 11, y: ((i * i) % 23) / 7 }));
const NEAR = [{ id: "a", x: 0, y: 0, w: 10, h: 10 }, { id: "b", x: 9.6, y: 0, w: 10, h: 10 }];

/** One input for each function that stays, with the result of the copy and the result of the home. */
const DIFFER: Readonly<Record<string, () => readonly [own: unknown, home: unknown]>> = {
  quantileOf: () => [quantileOf([], 0.5), resultOf(() => statistics.quantile([], 0.5))],
  quantile: () => [quantile([], 0.5), resultOf(() => statistics.quantile([], 0.5))],
  bootstrap: () => {
    const own = bootstrap(PAIRS, 30, 1);
    const home = statistics.bootstrap(PAIRS, rho, { runs: 30, level: 0.95, seed: 1 });
    expect(own.rho).toBeCloseTo(home.estimate, 2);
    // Both ends differ by more than the rounding of the queue.
    return [Math.abs(own.low - home.low) < 1e-3 && Math.abs(own.high - home.high) < 1e-3, true];
  },
  summarize: () => [summarize([1, Number.NaN, 3]).median, resultOf(() => statistics.summarize([1, Number.NaN, 3]))],
  countOverlaps: () => [countOverlaps(NEAR), contract.countOverlaps(NEAR)],
  inflate: () => [inflate({ x: 0, y: 0, w: 4, h: 4 }, -3), contract.grow({ x: 0, y: 0, w: 4, h: 4 }, -3)],
  crossingPoint: () => [crossingPoint(A, B, C, D), contract.crossingPoint(A, B, C, D)],
  polylineLength: () => [polylineLength(LINE), contract.polylineLength(LINE.map((p) => [p.x, p.y] as const))],
};

/** For each function that uses its home, one input with the result of the function and the result of the home. The function `spearman` is not exported, so it has no input here. */
const SAME: Readonly<Record<string, () => readonly [own: unknown, home: unknown]>> = {
  bootstrapMedian: () => {
    const { estimate, low, high } = statistics.bootstrapMedian(LIST, { runs: 50, level: 0.9, seed: 3 });
    return [bootstrapMedian(LIST, { runs: 50, level: 0.9, seed: 3 }), { median: estimate, lo: low, hi: high }];
  },
  signTestPower: () => [signTestPower, statistics.signTestPower],
  kendallTau: () => [kendallTau(LIST, PAIRS.map((p) => p.measured)), statistics.kendallTau(LIST, PAIRS.map((p) => p.measured), 1)],
  spreadOf: () => [spreadOf(LIST), statistics.sd(LIST) / statistics.median(LIST)],
  regionBounds: () => [regionBounds({ kind: "circle", cx: 5, cy: 6, r: 2 }), contract.boundsOf({ kind: "circle", cx: 5, cy: 6, r: 2 })],
  sweepValues: () => [sweepValues, contract.sweepValues],
};

describe("the functions that the atlas labels as copies of a home (HOME-COPIES-2)", () => {
  const withState = (state: string) => HOME_COPIES.filter((c) => c.state === state);

  it("has 24 labels, each one with its function in the file that the row names", () => {
    expect(HOME_COPIES).toHaveLength(24);
    expect(new Set(HOME_COPIES.map((c) => c.name)).size).toBe(24);
    const missing = HOME_COPIES.filter((c) => !new RegExp(`(function|const) ${c.name}\\b|export \\{[^}]*\\b${c.name}\\b[^}]*\\}`).test(sourceOfFile(c.file)));
    expect(missing.map((c) => c.name)).toEqual([]);
  });

  it("names only functions that the home exports", () => {
    const wrong = HOME_COPIES.flatMap((c) => c.uses.filter((name) => typeof HOMES[c.home]?.[name] !== "function").map((name) => `${c.home} ${name}`));
    expect(wrong).toEqual([]);
  });

  it("imports the home in each file with the state home", () => {
    for (const c of withState("home")) {
      const imports = sourceOfFile(c.file).match(/^(import|export) [^;]*from "@mark1russell7\/[^"]+";/gm) ?? [];
      for (const name of c.uses) expect([c.name, name, imports.some((line) => new RegExp(`\\b${name}\\b`).test(line))]).toEqual([c.name, name, true]);
    }
    expect(withState("home").map((c) => c.name).filter((name) => name !== "spearman").sort()).toEqual(Object.keys(SAME).sort());
  });

  it.each(Object.keys(SAME))("gives the result of the home for %s", (name) => {
    const [own, home] = SAME[name]!();
    expect(own).toEqual(home);
  });

  it.each(withState("differs").map((c) => c.name))("has an input for which %s and its home give two results", (name) => {
    const [own, home] = DIFFER[name]!();
    expect(own).not.toEqual(home);
  });

  it("has no home function for a row with the state none, so a new home function shows here", () => {
    const found = withState("none").filter((c) => Object.values(HOMES).some((home) => c.name in home));
    expect(found.map((c) => c.name)).toEqual([]);
  });

  it("has no second copy of the two functions that moved with this table", () => {
    expect(sourceOfFile("packages/site/src/outlines.ts")).not.toMatch(/function inflate\b/);
    expect(sourceOfFile("packages/core/src/highways/areas/index.ts")).not.toMatch(/function quantileOf\b/);
  });
});
