import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { highwaysRegistry } from "../src/families/index.ts";
import { makeRoom } from "../src/room/index.ts";
import { drawInputs } from "./sweep-inputs.ts";
import { committedSweeps, landSweeps } from "./sweep-plan.ts";
import { drawnFaults, drawnName, drawnRow, missingDrawn, PLAN_DRAW, STEP_FAMILIES } from "./sweep-plan-rows.ts";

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
    expect(missingDrawn(records)).toEqual([{ record: "room-drawn.json", step: "room", strategies: "routes,lines", families: "tiny-uniform,hub-chain", draw: "10" }]);
    expect(missingDrawn(new Map([["group-screen-v1.json", record("group", ["cut"])]]))[0]!.families).toBe("tiny-uniform,small-clustered");
  });

  it("gives the room families whose drawn boards keep a small lattice after a room rule", () => {
    // The corner graph puts one free point in each square of 3 cells. A cell is the mean side of a box and 24.
    const points = (family: string): number => {
      const all = drawInputs(highwaysRegistry(), [family], PLAN_DRAW, 1).map((d) => {
        const items = d.input.boxes.map((box) => ({ id: box.id, box: { x: box.x!, y: box.y!, w: box.w, h: box.h } }));
        const end = (e: { readonly node: string } | string): string => (typeof e === "string" ? e : e.node);
        const links = d.input.edges.map((e) => ({ source: end(e.source), target: end(e.target) }));
        const cell = items.reduce((s, i) => s + (i.box.w + i.box.h) / 2, 0) / items.length + 24;
        const room = makeRoom(items, links, { method: "lines", spacing: 8 }).items.map((i) => i.box);
        const side = (at: "x" | "y", size: "w" | "h"): number => Math.max(...room.map((b) => b[at] + b[size])) - Math.min(...room.map((b) => b[at]));
        return (side("x", "w") / 3 / cell + 1) * (side("y", "h") / 3 / cell + 1);
      });
      return Math.max(...all);
    };
    for (const family of STEP_FAMILIES["room"]!) expect(points(family), family).toBeLessThan(50_000);
    expect(points("small-clustered")).toBeGreaterThan(1_000_000);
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
