import { describe, expect, it } from "vitest";
import { measureRows, shortMeasures, type Measured } from "./demo-measures.ts";

const made = (ink: number, crossings: number, violations = 0, ms = 5, crossingsEstimated = false): Measured =>
  ({ quality: { ink, crossings, crossingsEstimated, bends: 2, detour: 1.25 }, violations, ms }) as unknown as Measured;
const row = (rows: ReturnType<typeof measureRows>, label: string) => rows.find((r) => r.label === label)!;

describe("the measures of the demo", () => {
  it("shows each measure, and no note without a base", () => {
    const rows = measureRows(made(1234.4, 1500, 2, 12.4));
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ["Time", "12 ms on this device"],
      ["Ink", "1,234"],
      ["Crossings", "1,500"],
      ["Bends", "2.0 for each route"],
      ["Detour", "1.25 times the line between the plugs"],
      ["Broken rules", "2"],
    ]);
    expect(rows.flatMap((r) => r.notes)).toEqual([]);
    expect(row(rows, "Broken rules").fault).toBe(true);
    expect(row(measureRows(made(1, 1)), "Broken rules").fault).toBe(false);
  });

  it("compares with straight lines", () => {
    const rows = measureRows(made(50, 30, 0, 5, true), { straight: made(100, 20) });
    expect(row(rows, "Ink").notes).toEqual([{ trend: "good", text: "50% less ink than straight lines" }]);
    expect(row(rows, "Crossings").notes).toEqual([{ trend: "bad", text: "near 50% more crossings than straight lines" }]);
    expect(row(measureRows(made(100, 0), { straight: made(100, 0) }), "Ink").notes).toEqual([{ trend: "same", text: "the same as straight lines" }]);
    expect(row(measureRows(made(100, 4), { straight: made(100, 0) }), "Crossings").notes).toEqual([]);
  });

  it("compares with the default options, and gives the time no trend", () => {
    const rows = measureRows(made(110, 3, 1, 9), { defaults: made(100, 4, 0, 5) });
    expect(row(rows, "Ink").notes).toEqual([{ trend: "bad", text: "defaults: 100, +10.0%" }]);
    expect(row(rows, "Crossings").notes).toEqual([{ trend: "good", text: "defaults: 4, −25.0%" }]);
    expect(row(rows, "Detour").notes).toEqual([{ trend: "same", text: "the same as the defaults" }]);
    // A base of 0 has no percent.
    expect(row(rows, "Broken rules").notes).toEqual([{ trend: "bad", text: "defaults: 0" }]);
    expect(row(rows, "Time").notes).toEqual([{ trend: "same", text: "defaults: 5.0 ms" }]);
  });

  it("gives the short line above the sliders", () => {
    expect(shortMeasures(made(110, 3, 1), made(100, 3, 0))).toEqual([
      { label: "Ink", value: "110", change: "+10.0%", trend: "bad" },
      { label: "Crossings", value: "3", trend: "same" },
      { label: "Detour", value: "1.25", trend: "same" },
      { label: "Broken rules", value: "1", change: "from 0", trend: "bad" },
    ]);
    expect(shortMeasures(made(110, 3)).every((s) => s.trend === "same" && s.change === undefined)).toBe(true);
  });
});
