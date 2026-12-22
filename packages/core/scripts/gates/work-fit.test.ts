import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WORK_WEIGHTS } from "../../src/work.ts";
import { FIT_FAULT, FIT_FILE, slowWindow } from "./flip.ts";
import { FIT_R2, fitPasses, fitReads, fitReason, WINDOW_LIMIT, WINDOW_NOTE, workFit, type FitPoint } from "./work-fit.ts";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");
const parse = (text: string): FitPoint[] => text.split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as FitPoint);
const TEXT = read(`../${FIT_FILE}`);
const noise = JSON.parse(read("../data/gate-noise/work-fit-2026-12-22.json")) as { counts: { runs: number; note: number; fail: number }; largest: number; lowestR2: number; rows: { run: string; r2: number; off: number[] }[] };

describe("gate (a) of Search work", () => {
  it("gives slope 1 and no distance to points on the line", () => {
    const point = (nodes: number, lane: number): FitPoint => ({ nodes, edges: nodes, counts: { lane, corner: 0, sight: 0, score: 0, route: 0 }, extra: lane });
    const fit = workFit([point(1, 10), point(1, 20), point(2, 100)], WORK_WEIGHTS);
    expect(fit.slope).toBeCloseTo(1, 12);
    expect(fit.r2).toBeCloseTo(1, 12);
    expect(fit.windows.map((w) => w.nodes)).toEqual([1, 2]);
    for (const w of fit.windows) expect(w.off).toBeCloseTo(0, 12);
    expect(fitPasses(fit)).toBe(true);
    expect(fitReason(fit, WINDOW_NOTE)).toBeUndefined();
  });

  it("does not pass with no point (FAIL-CLOSED)", () => {
    const fit = workFit([], WORK_WEIGHTS);
    expect(fitReads(fit, WINDOW_LIMIT)).toEqual([]);
    expect(fitPasses(fit)).toBe(false);
    expect(fitReason(fit, WINDOW_LIMIT)).toBe("The fit has no point");
  });

  it("notes the hardest clean run of CI and does not fail it", () => {
    const fit = workFit(parse(TEXT), WORK_WEIGHTS);
    expect(fitPasses(fit)).toBe(true);
    expect(fitPasses(fit, WINDOW_NOTE)).toBe(false);
    expect(Math.max(...fit.windows.map((w) => Math.abs(w.off)))).toBeCloseTo(noise.largest, 3);
  });

  it("fails each window when its time is 2.5 times the time of its units, or less than half", () => {
    for (const nodes of [60, 125, 250, 500, 1000]) {
      expect(fitPasses(workFit(parse(slowWindow(TEXT, nodes, 2.5)), WORK_WEIGHTS)), `${nodes} boxes, slower`).toBe(false);
      expect(fitPasses(workFit(parse(slowWindow(TEXT, nodes, 0.4)), WORK_WEIGHTS)), `${nodes} boxes, faster`).toBe(false);
    }
    expect(fitPasses(workFit(parse(slowWindow(TEXT, FIT_FAULT.nodes, FIT_FAULT.factor)), WORK_WEIGHTS))).toBe(false);
  });

  it("keeps the limits off the 38 clean runs of CI", () => {
    const over = (limit: number): number => noise.rows.filter((r) => r.r2 < FIT_R2 || r.off.some((o) => Math.abs(o) > limit)).length;
    expect(noise.rows.length).toBe(noise.counts.runs);
    expect(over(WINDOW_LIMIT)).toBe(noise.counts.fail);
    expect(noise.counts.fail).toBe(0);
    expect(over(WINDOW_NOTE)).toBe(noise.counts.note);
    expect(Math.max(...noise.rows.flatMap((r) => r.off.map(Math.abs)))).toBe(noise.largest);
    expect(Math.min(...noise.rows.map((r) => r.r2))).toBe(noise.lowestR2);
  });
});
