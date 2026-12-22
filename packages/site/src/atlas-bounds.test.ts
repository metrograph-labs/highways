import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { screen, screenInputs, SCREEN_SETS } from "@mark1russell7/highways";
import { boundOf, parseBounds, type AtlasBounds, type BoundRow } from "./atlas-bounds.ts";
import { atlasData, weekFromFiles, type AtlasWeek, type WeekRegion } from "./atlas-data.ts";
import { atlasBounds, verdictFiles } from "./atlas-files.ts";

/** This function makes a made-up region of the set `toy`. */
const region = (extra: Partial<WeekRegion> = {}): WeekRegion => ({
  set: "toy",
  step: "router",
  base: "alpha",
  guard: "R1",
  measure: "route.crossings",
  family: "f",
  leader: { strategy: "beta", mean: 3, n: 4 },
  runnerUp: null,
  run: 7,
  core: "0.1.0",
  ...extra,
});

/** This function makes a made-up record with one row. */
const record = (extra: Partial<BoundRow> = {}): AtlasBounds => ({
  format: "atlas-bounds/1",
  why: { "route.crossings": "A count is 0 or more." },
  rows: [{ set: "toy", step: "router", base: "alpha", guard: "R1", measure: "route.crossings", family: "f", n: 4, mean: 5, bound: 0, ...extra }],
});

const week = (date: string, r: WeekRegion): AtlasWeek => ({ format: "atlas-week/1", date, regions: [r] });

describe("boundOf", () => {
  it("takes the difference of the leader from the mean of the base when lower is better", () => {
    expect(boundOf(record())(region())).toEqual({ value: 2, bound: 0, gap: 2, at: false, why: "A count is 0 or more." });
    expect(boundOf(record({ mean: 3 }))(region())).toMatchObject({ value: 0, gap: 0, at: true });
  });

  it("adds the difference of the leader to the mean of the base when higher is better", () => {
    const measure = "route.plug-spacing.min";
    const r = region({ guard: "R11 min", measure, leader: { strategy: "beta", mean: 0.25, n: 4 } });
    expect(boundOf(record({ guard: "R11 min", measure, mean: 0.5, bound: 1 }))(r)).toMatchObject({ value: 0.75, bound: 1, gap: 0.25, at: false });
    expect(boundOf(record({ guard: "R11 min", measure, mean: 0.75, bound: 1 }))(r)).toMatchObject({ gap: 0, at: true });
  });

  it("calls a gap at the grain of a record a tie, and a larger gap not", () => {
    const measure = "route.detour.q95";
    const at = (mean: number): boolean | undefined => boundOf(record({ measure, mean, bound: 1 }))(region({ measure, leader: { strategy: "alpha", mean: 0, n: 4 } }))?.at;
    expect(at(1.0005)).toBe(true);
    expect(at(1.01)).toBe(false);
  });

  it("gives no bound for a region with no row, with another base, or with another count of boards", () => {
    expect(boundOf(record())(region({ family: "g" }))).toBeUndefined();
    expect(boundOf(record({ base: "gamma" }))(region())).toBeUndefined();
    expect(boundOf(record({ n: 3 }))(region())).toBeUndefined();
  });
});

describe("parseBounds", () => {
  it("reads a record, and refuses another format or a bound that is not a number", () => {
    expect(parseBounds(JSON.stringify(record()))).toEqual(record());
    expect(() => parseBounds(JSON.stringify({ ...record(), format: "atlas-week/1" }))).toThrow(/no format/);
    expect(() => parseBounds(JSON.stringify({ format: "atlas-bounds/1" }))).toThrow(/no rows/);
    expect(() => parseBounds(JSON.stringify(record({ bound: Number.NaN })))).toThrow(/is not a number/);
  });
});

describe("the bound rule of the atlas", () => {
  it("solves a region at its bound on the first day, and names the rule", () => {
    const view = atlasData([week("2026-11-07", region())], "2026-11-07", boundOf(record({ mean: 3 })));
    expect(view.regions[0]).toMatchObject({ days: 0, state: "solved", solvedBy: ["bound"] });
    expect(view.summary).toMatchObject({ solved: 1, atBound: 1, earliest: "" });
  });

  it("holds a region with a gap until 4 weeks, and then names the rule of the days only", () => {
    const rule = boundOf(record());
    expect(atlasData([week("2026-11-07", region())], "2026-11-07", rule).regions[0]).toMatchObject({ state: "held", solvedBy: [] });
    expect(atlasData([week("2026-11-07", region()), week("2026-12-05", region())], "2026-12-05", rule).regions[0]).toMatchObject({ state: "solved", solvedBy: ["time"] });
    expect(atlasData([week("2026-11-07", region()), week("2026-12-05", region())], "2026-12-05", boundOf(record({ mean: 3 }))).regions[0]?.solvedBy).toEqual(["time", "bound"]);
  });
});

describe("the committed record of the bounds", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const view = atlasData([weekFromFiles(verdictFiles(root), "2026-12-19")], "2026-12-19", boundOf(atlasBounds(root)));

  it("gives a bound to each region of the committed snapshots, and no leader passes its bound", () => {
    expect(view.regions.filter((r) => r.bound === null).map((r) => `${r.set} ${r.step} ${r.guard} ${r.family}`)).toEqual([]);
    for (const r of view.regions) expect(r.bound!.gap, `${r.set} ${r.step} ${r.guard} ${r.family}`).toBeGreaterThanOrEqual(-1e-6);
  });

  it("solves some regions by the bound, and not each region", () => {
    expect(view.summary.atBound).toBeGreaterThan(0);
    expect(view.summary.atBound).toBeLessThan(view.summary.regions);
  });

  // The page does not route. So this check routes one leader, and compares its mean with the value that the rule derives.
  it("derives the mean that the leader has when it routes the same boards", () => {
    const r = view.regions.find((x) => x.set === "screen-v1" && x.step === "router" && x.guard === "R1" && x.family === "tiny-uniform")!;
    const set = SCREEN_SETS["screen-v1"]!;
    const inputs = screenInputs(set).filter((i) => i.family === "tiny-uniform");
    const values = screen("router", [r.leader.strategy], { set, inputs, baseline: false }).records.filter((x) => x.strategy === r.leader.strategy).map((x) => x.measures[r.measure]!);
    expect(values).toHaveLength(r.leader.n);
    expect(values.reduce((s, v) => s + v, 0) / values.length).toBeCloseTo(r.bound!.value, 6);
  });
});
