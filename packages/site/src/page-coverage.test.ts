import * as core from "@mark1russell7/highways";
import { BASELINE_STRATEGIES, keyOfStrategy, OPT_IN_STRATEGIES, register, STRATEGIES, UNSCREENED_STRATEGIES, listStrategies, KEYED_STRATEGIES, type AnyStrategy, type Registry } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { demoComplete, demoPickers, pageCoverage } from "./demo-data.ts";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";

describe("the strategies and options that the pages show", () => {
  const coverage = pageCoverage();

  it("leaves out of the demo only the baselines and the strategies with no screen", () => {
    expect([...coverage.leftByDemo].sort()).toEqual([...BASELINE_STRATEGIES, ...UNSCREENED_STRATEGIES].map(keyOfStrategy).sort());
  });

  it("keeps each built-in strategy first, so the picks and the first drawing of the demo stay the same", () => {
    for (const picker of demoPickers()) {
      const builtIn = listStrategies(STRATEGIES, picker.step).map((s) => s.name);
      expect(picker.names.slice(0, builtIn.length), picker.step).toEqual(builtIn);
    }
    const added = demoPickers().flatMap((p) => p.names.filter((name) => !listStrategies(STRATEGIES, p.step).some((s) => s.name === name)));
    expect(added.sort()).toEqual(OPT_IN_STRATEGIES.map((s) => s.name).sort());
  });

  it("marks the demo complete, and a new strategy that no page lists takes that away", () => {
    expect(demoComplete(coverage)).toBe(true);
    const made = { ...listStrategies(STRATEGIES, "curve")[0]!, name: "made-up" };
    expect(demoComplete(pageCoverage(register(KEYED_STRATEGIES, made)))).toBe(false);
  });

  it("leaves out of both pages only the baselines and the strategies with no screen", () => {
    expect([...coverage.leftByPages].sort()).toEqual([...BASELINE_STRATEGIES, ...UNSCREENED_STRATEGIES].map(keyOfStrategy).sort());
  });

  it("states the counts", () => {
    expect({ strategies: coverage.strategies, leftByDemo: coverage.leftByDemo.length, leftByPages: coverage.leftByPages.length, controls: coverage.controls, fixed: coverage.fixed }).toEqual({
      strategies: 199,
      leftByDemo: 59,
      leftByPages: 59,
      controls: 901,
      fixed: 43,
    });
  });

  it("shows a new built-in strategy in the demo with no edit of the page", () => {
    const made = { ...listStrategies(STRATEGIES, "curve")[0]!, name: "made-up" };
    const more = pageCoverage(register(KEYED_STRATEGIES, made), register(COMPARE_STRATEGIES, made));
    expect(more.strategies).toBe(coverage.strategies + 1);
    expect(more.leftByDemo).toEqual(coverage.leftByDemo);
  });

  it("shows each router that the package exports, and names a router that is in the code and not on the compare page", () => {
    const isRouter = (x: unknown): x is AnyStrategy => typeof x === "object" && x !== null && (x as AnyStrategy).step === "router" && typeof (x as AnyStrategy).run === "function";
    const exported = Object.values(core).flatMap((x) => (Array.isArray(x) ? (x as unknown[]) : [x])).filter(isRouter);
    // The baselines and the routers with no screen have no note yet, so the page does not show them. The lists of the core name them.
    const waits = new Set([...BASELINE_STRATEGIES, ...UNSCREENED_STRATEGIES].map(keyOfStrategy));
    const missing = (page: Registry): string[] => {
      const shown = new Set(listStrategies(page, "router").map((s) => s.name));
      return [...new Set(exported.map((s) => s.name))].filter((name) => !shown.has(name) && !waits.has(`router/${name}`)).sort();
    };
    expect(exported.map((s) => s.name)).toContain("seams");
    expect(missing(COMPARE_STRATEGIES)).toEqual([]);
    expect(missing(STRATEGIES)).toEqual(OPT_IN_STRATEGIES.map((s) => s.name).sort());
  });

  it("names a keyed strategy that no page reads", () => {
    const made = { ...listStrategies(STRATEGIES, "curve")[0]!, name: "made-up" };
    expect(pageCoverage(register(KEYED_STRATEGIES, made)).leftByPages).toContain("curve/made-up");
  });
});
