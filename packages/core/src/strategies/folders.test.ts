import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { highwayRouters } from "../bench/compare.ts";
import { KEYED_STRATEGIES, keyOfStrategy, listStrategies, STEPS, STRATEGIES, type AnyStrategy, type Step } from "./index.ts";

const SRC = resolve(import.meta.dirname, "..");

/** The folder of the strategies of each step. */
const FOLDERS: Readonly<Record<Step, string>> = { group: "groups", plugs: "plugs", router: "routers", highway: "highways", levels: "levels", curve: "curves", room: "room", whole: "whole" };

/**
 * The strategies with another home: the source file and the test file. This list can only get shorter.
 * A new strategy gets its own folder, not an entry here.
 */
const HOMES: Readonly<Record<string, readonly [source: string, test: string]>> = {
  // The first routers are files. Two presets of one router share its file.
  "router/straight": ["routers/straight.ts", "routers/controls.test.ts"],
  "router/plugs": ["routers/plugs.ts", "routers/controls.test.ts"],
  "router/corners": ["routers/corners.ts", "routers/corners.test.ts"],
  "router/corners-smooth": ["routers/corners.ts", "routers/corners.test.ts"],
  "router/trunks": ["routers/trunks.ts", "routers/trunks.test.ts"],
  "router/shared": ["routers/shared.ts", "routers/shared.test.ts"],
  "router/shared-all": ["routers/shared.ts", "routers/shared.test.ts"],
  "router/sections": ["routers/sections.ts", "routers/sections.test.ts"],
  "router/sections-tree": ["routers/sections.ts", "routers/sections.test.ts"],
  // The portfolio and the lane order have a folder of their own next to the steps.
  "router/portfolio": ["portfolio/router.ts", "portfolio/router.test.ts"],
  "router/shared-stretch": ["lane-orders/stretch/router.ts", "lane-orders/stretch/index.test.ts"],
  // A gate after the plan of `corridors` is in the folder of the gate.
  "highway/corridors+breakeven": ["highways/gates/breakeven/index.ts", "highways/gates/breakeven/index.test.ts"],
  "highway/corridors+stretch": ["highways/gates/stretch/index.ts", "highways/gates/stretch/index.test.ts"],
  "highway/corridors+ambiguity": ["highways/gates/ambiguity/index.ts", "highways/gates/ambiguity/index.test.ts"],
  "highway/corridors+hysteresis": ["highways/gates/hysteresis/index.ts", "highways/gates/hysteresis/index.test.ts"],
  "highway/corridors+split-hysteresis": ["highways/gates/split-hysteresis/index.ts", "highways/gates/split-hysteresis/index.test.ts"],
  "highway/corridors+ids": ["highways/gates/ids/index.ts", "highways/gates/ids/index.test.ts"],
  // The two presets of the room of a gap share the file of the room.
  "room/routes": ["room/index.ts", "room/index.test.ts"],
  "room/lines": ["room/index.ts", "room/index.test.ts"],
  "whole/board-portfolio": ["whole/portfolio/index.ts", "whole/portfolio/index.test.ts"],
};

/** This function gives the folder of a strategy by the rule: the step, then the name. */
const folderOf = (step: Step, name: string) => [`${FOLDERS[step]}/${name}/index.ts`, `${FOLDERS[step]}/${name}/index.test.ts`] as const;

/** This function gives the source file and the test file of a strategy. */
const homeOf = (strategy: AnyStrategy) => HOMES[keyOfStrategy(strategy)] ?? folderOf(strategy.step, strategy.name);

const there = (file: string) => existsSync(resolve(SRC, file));
const every = STEPS.flatMap((step) => listStrategies(KEYED_STRATEGIES, step) as unknown as readonly AnyStrategy[]);

describe("the folder of each strategy", () => {
  it("gives each strategy a source file and a test of its own", () => {
    expect(every.length).toBeGreaterThan(Object.keys(HOMES).length);
    expect(every.flatMap((s) => homeOf(s).filter((f) => !there(f)).map((f) => `${keyOfStrategy(s)}: ${f}`))).toEqual([]);
  });

  it("has no entry of `HOMES` that a strategy does not need", () => {
    const keys = new Set(every.map(keyOfStrategy));
    const stale = Object.keys(HOMES).filter((key) => {
      const [step, name] = key.split("/") as [Step, string];
      return !keys.has(key) || folderOf(step, name).every(there);
    });
    expect(stale).toEqual([]);
  });

  it("keeps each strategy out of the benchmark, which reads the registry", () => {
    const files = readdirSync(join(SRC, "bench"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(0);
    expect(files.filter((f) => /^(export )?const \w+[^=\n]*= defineStrategy\(/m.test(readFileSync(join(SRC, "bench", f), "utf8")))).toEqual([]);
    // Each built-in highway strategy is a row of the benchmark, with no hand-written list.
    const rows = new Set(highwayRouters(STRATEGIES).map((r) => r.name));
    expect(listStrategies(STRATEGIES, "highway").map((s) => s.name).filter((name) => !rows.has(name))).toEqual([]);
  });
});
