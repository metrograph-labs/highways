import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkRegistry } from "@mark1russell7/layout-contract";
import { afterAll, describe, expect, it } from "vitest";
import { MEASURES } from "../src/bench/screen/measures.ts";
import { parseObjective, TUNE_REGISTRY } from "./objective-file.ts";
import { GAP_MEASURE, gapSpec, SPEC_MEASURES, THROUGH_MEASURE, TUNE_SPECS } from "./objective-spec.ts";
import { TUNE_TARGETS } from "./tune-rows.ts";

const ink = TUNE_SPECS[0]!;
const text = (change: object): string => JSON.stringify({ ...ink, ...change });
const folder = mkdtempSync(join(tmpdir(), "objective-file-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("an objective from a file", () => {
  it("has a registry with each measure of a spec, and the registry passes the check of the contract", () => {
    expect(TUNE_REGISTRY.map((e) => e.id).sort()).toEqual([...Object.keys(SPEC_MEASURES), THROUGH_MEASURE, GAP_MEASURE].sort());
    expect(checkRegistry(TUNE_REGISTRY)).toEqual([]);
    for (const e of TUNE_REGISTRY) expect(e.direction, e.id).toBe(Object.values(MEASURES).find((m) => m.name === e.id)!.better);
  });

  it("reads each objective of the site, with each target gap", () => {
    for (const spec of TUNE_SPECS.flatMap((s) => [s, ...TUNE_TARGETS.map((t) => gapSpec(s, t))])) expect(parseObjective(JSON.stringify(spec))).toEqual(spec);
  });

  it.each([
    ["another schema", text({ schema: "layout-objective/2" })],
    ["no id", text({ id: "" })],
    ["no tiers", text({ tiers: [] })],
    ["a weight below 0", text({ tiers: [ink.tiers[0], ink.tiers[1], { terms: [{ measure: "route.bends", weight: -1 }] }] })],
    ["an unknown measure", text({ tiers: [{ terms: [{ measure: "route.beauty" }] }] })],
    ["a tolerance of 0", text({ tiers: [ink.tiers[0], { ...ink.tiers[1], tolerance: 0 }, ink.tiers[2]] })],
    ["null", "null"],
    ["a number", "7"],
  ])("refuses %s, and names the fault", (_, bad) => {
    expect(() => parseObjective(bad)).toThrow(RangeError);
    expect(() => parseObjective(bad)).toThrow(/^The objective is not good: ./);
  });

  it("goes through `tune.ts --spec`: a good file ranks a step, and a bad file stops the script", () => {
    const run = (name: string, body: string): string[] => {
      const file = join(folder, name);
      writeFileSync(file, body);
      return ["scripts/tune.ts", "--spec", file, "--step", "levels"];
    };
    const cwd = new URL("..", import.meta.url);
    expect(execFileSync(process.execPath, run("good.json", text({ id: "mine" })), { cwd, encoding: "utf8" })).toMatch(/^1\. \S+/m);
    const bad = spawnSync(process.execPath, run("bad.json", text({ schema: "layout-objective/2" })), { cwd, encoding: "utf8" });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("The objective is not good");
  });
});
