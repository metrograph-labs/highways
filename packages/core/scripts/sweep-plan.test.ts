import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { committedSweeps, landSweeps } from "./sweep-plan.ts";
import { drawnFaults, drawnName, drawnRow, missingDrawn } from "./sweep-plan-rows.ts";

const record = (step: string, strategies: readonly string[]): unknown => ({ dimensions: [{ id: "step", levels: [step] }, { id: "strategy", levels: strategies }] });

describe("the plan of the drawn sweeps (SPACE-INPUTS)", () => {
  it("gives a drawn twin to each screen record, and none to a sample or a drawn record", () => {
    expect(drawnName("room-screen-v1.json")).toBe("room-drawn.json");
    expect(drawnName("highway-screen-v1-part-3.json")).toBe("highway-drawn-part-3.json");
    expect(drawnName("router-screen-v1-sample.json")).toBeUndefined();
    expect(drawnName("room-drawn.json")).toBeUndefined();
  });

  it("gives one job for each twin that does not exist, with the strategies of the screen record", () => {
    const records = new Map([
      ["room-screen-v1.json", record("room", ["routes", "lines"])],
      ["curve-screen-v1.json", record("curve", ["arc"])],
      ["curve-drawn.json", record("curve", ["arc"])],
    ]);
    expect(missingDrawn(records)).toEqual([{ record: "room-drawn.json", step: "room", strategies: "routes,lines", families: "tiny-uniform,small-clustered", draw: "10" }]);
  });

  it("refuses a screen record that does not name its step", () => {
    expect(() => missingDrawn(new Map([["room-screen-v1.json", {}]]))).toThrow("does not name one step");
  });
});

describe("the landing of a drawn record (SPACE-INPUTS)", () => {
  const all = committedSweeps();
  const drawn = all.get("group-drawn.json") as { dimensions: { id: string; levels?: string[] }[]; models: unknown[]; folds: unknown[]; points: { group?: string }[] };
  const without = new Map(all);
  without.delete("group-drawn.json");
  const cell = missingDrawn(without).find((c) => c.record === "group-drawn.json")!;
  let from = "";
  let to = "";
  beforeEach(() => {
    from = mkdtempSync(join(tmpdir(), "sweep-from-"));
    to = mkdtempSync(join(tmpdir(), "sweep-to-"));
    writeFileSync(join(to, "group-screen-v1.json"), JSON.stringify(all.get("group-screen-v1.json")));
  });
  afterEach(() => {
    rmSync(from, { recursive: true });
    rmSync(to, { recursive: true });
  });

  it("accepts the committed drawn record", () => {
    expect(drawnFaults(cell, drawn)).toEqual([]);
    expect(drawnRow(cell, drawn, "7")).toBe("| `group-drawn.json` | 43 | 860 | 8 | [7](https://github.com/metrograph-labs/highways/actions/runs/7) |");
  });

  it("names another count of inputs, a lost model and another strategy", () => {
    expect(drawnFaults({ ...cell, draw: "11" }, drawn).join(" ")).toContain("20 inputs, and the plan has 22");
    expect(drawnFaults(cell, { ...drawn, models: [], folds: [] }).join(" ")).toContain("no model has the measure");
    expect(drawnFaults({ ...cell, strategies: "kd" }, drawn).join(" ")).toContain('the plan has "kd"');
    expect(drawnFaults(cell, {}).join(" ")).toContain("is not a record of the form");
  });

  it("copies a good record, and writes nothing for a bad one", () => {
    writeFileSync(join(from, "group-drawn.json"), JSON.stringify({ ...drawn, models: [], folds: [] }));
    expect(() => landSweeps(from, to)).toThrow("no model has the measure");
    expect(readdirSync(to)).toEqual(["group-screen-v1.json"]);
    writeFileSync(join(from, "group-drawn.json"), JSON.stringify(drawn));
    expect(landSweeps(from, to)).toEqual(["| `group-drawn.json` | 43 | 860 | 8 | local |"]);
    expect(readdirSync(to).sort()).toEqual(["group-drawn.json", "group-screen-v1.json"]);
    expect(() => landSweeps(from, to)).toThrow("has no record of the plan");
  });
});
