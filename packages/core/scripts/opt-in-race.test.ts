import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "../src/strategies/opt-in.ts";
import { NEXT_OPT_IN, optInRace } from "./opt-in-race.ts";

const names = (list: readonly { readonly name: string }[]): string[] => list.map((s) => s.name);

describe("the opt-in race of the benchmark", () => {
  it("has each opt-in router and each next router for the word `all`, which the nightly run gives", () => {
    expect(names(optInRace(["all"]))).toEqual([...names(OPT_IN_STRATEGIES), "angle-cross", "rip-up"]);
    expect(readFileSync(new URL("../../../.github/workflows/bench.yml", import.meta.url), "utf8")).toContain("--opt-in all --routers opt-in --pair shared");
  });

  it("has only routers with no place on the opt-in list as the next routers", () => {
    const unscreened = names(UNSCREENED_STRATEGIES.filter((s) => s.step === "router"));
    expect(NEXT_OPT_IN.filter((name) => !unscreened.includes(name))).toEqual([]);
    expect(names(OPT_IN_STRATEGIES).filter((name) => NEXT_OPT_IN.includes(name))).toEqual([]);
  });

  it("takes one router by its name, one time, and refuses an unknown name", () => {
    expect(names(optInRace(["best-response", "seams", "seams"]))).toEqual(["best-response", "seams"]);
    expect(optInRace([])).toEqual([]);
    expect(() => optInRace(["no-such-router"])).toThrow('There is no opt-in router "no-such-router"');
  });
});
