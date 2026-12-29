import { listOptions, listStrategies, STEPS, strategyKey, type AnyStrategy, type Registry, type Step } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";
import { demoPickers } from "./demo-data.ts";
import { formatSettings, parseSettings } from "./demo-link.ts";
import { controlOptions, textOptions } from "./options.ts";
import { registrySource, sourceOf } from "./page-registry.ts";

/** This function loads the module that the build gives to the pages. */
async function load(registry: Registry): Promise<Registry> {
  const url = `data:text/javascript,${encodeURIComponent(registrySource(registry))}`;
  return ((await import(/* @vite-ignore */ url)) as { COMPARE_STRATEGIES: Registry }).COMPARE_STRATEGIES;
}

const listed = (registry: Registry, step: Step): readonly AnyStrategy[] => listStrategies(registry, step) as readonly AnyStrategy[];

/** Each fact of a strategy that a page shows or reads. */
const facts = (s: AnyStrategy) => ({
  name: s.name,
  step: s.step,
  describe: s.describe,
  maxNodes: s.maxNodes,
  curveRules: s.curveRules,
  options: listOptions(s).map((o) => [o.key, o.declaration, typeof o.value]),
  controls: controlOptions(s),
  texts: textOptions(s),
  rules: STEPS.map((step) => strategyKey(s as Parameters<typeof strategyKey>[0], step)),
});

const page = await load(COMPARE_STRATEGIES);

describe("the registry of the pages", () => {
  it.each(STEPS)("has each fact of each strategy of the step %s", (step) => {
    expect(listed(page, step).map(facts)).toEqual(listed(COMPARE_STRATEGIES, step).map(facts));
  });

  it("gives the same lists, the same first settings and the same link as the registry with the code", () => {
    expect(demoPickers(page)).toEqual(demoPickers(COMPARE_STRATEGIES));
    expect(parseSettings("", page)).toEqual(parseSettings("", COMPARE_STRATEGIES));
    const link = "#curve=spline&router.shared.discount=0.9&curve.spline.tension=0.5";
    expect(parseSettings(link, page)).toEqual(parseSettings(link, COMPARE_STRATEGIES));
    expect(formatSettings(parseSettings(link, page), page)).toBe(link);
  });

  it("has no code of a strategy, and a run of one tells the reason", () => {
    const [first] = listed(page, "router");
    expect(() => first!.run(undefined as never, undefined as never)).toThrow(`no code of the strategy ${first!.name}`);
    expect(registrySource(COMPARE_STRATEGIES).length).toBeLessThan(300_000);
  });
});

describe("the source of a value", () => {
  it("keeps the values that JSON does not have", () => {
    const value = { a: undefined, b: Infinity, c: -0, d: [Number.NaN, null, "</script>\u2028"], "e-f": true };
    expect(new Function(`return ${sourceOf(value)}`)()).toEqual(value);
  });

  it("writes a function as `rule`, and only the step and the name of a strategy", () => {
    const [router] = listed(COMPARE_STRATEGIES, "router");
    expect(sourceOf({ f: () => 1, s: router })).toBe(`{"f":rule,"s":{"step":"router","name":"${router!.name}"}}`);
  });
});
