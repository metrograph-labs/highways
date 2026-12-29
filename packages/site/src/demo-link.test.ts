import { createRegistry, getStrategy, HIGHWAYS_FAMILIES, listStrategies, STEPS, type Step, type Strategy } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { demoPickers, demoRoute } from "./demo-data.ts";
import { cleanDemoOptions, DEMO_FIXTURES, formatSettings, GENERATED, hasSettings, parseSettings, pickOfSettings, startSettings, type DemoSettings } from "./demo-link.ts";
import { START_GEN } from "./generated.ts";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";
import { sliderPlace, sliderRange } from "./option-control.ts";
import { controlOptions, type ControlOption } from "./options.ts";
import { makeFixture } from "@mark1russell7/highways";

const start = startSettings();
const back = (s: DemoSettings): DemoSettings => parseSettings(formatSettings(s));

/** This function gives a value of a control that is not its default. */
function other(d: ControlOption, value: unknown): number | boolean | string {
  if (d.type === "boolean") return value !== true;
  if (d.type === "enum") return d.values.find((v) => v !== value)!;
  if (d.values) return d.values.find((v) => v !== value)!;
  return value === d.min ? d.max : d.min;
}

describe("the link of the demo", () => {
  it("is empty for the first drawing, and reads the name of a section as no setting", () => {
    expect(formatSettings(start)).toBe("");
    expect(parseSettings("")).toEqual(start);
    expect(hasSettings("#bench")).toBe(false);
    expect(parseSettings("#bench")).toEqual(start);
  });

  it("keeps the board, each strategy of each step, and each option of it", () => {
    let options = 0;
    for (const { step, names } of demoPickers())
      for (const name of names) {
        const strategy = getStrategy(COMPARE_STRATEGIES, step, name) as Strategy<Step, object>;
        const values = Object.fromEntries(controlOptions(strategy).map((o) => [o.key, other(o.declaration, o.value)]));
        const s: DemoSettings = {
          ...start,
          fixture: DEMO_FIXTURES[0]!.name,
          ...(step === "router" ? { router: name } : { picks: { ...start.picks, [step]: name } }),
          options: cleanDemoOptions({ [step]: { [name]: values } }),
        };
        expect(back(s), `${step}/${name}`).toEqual(s);
        options += Object.keys(s.options[step]?.[name] ?? {}).length;
      }
    // The test reads the options, and not only the names.
    expect(options).toBeGreaterThan(700);
  });

  it("keeps a generated board, and an old link with only its family", () => {
    const gen = { ...START_GEN, seed: 7 };
    expect(back({ ...start, fixture: GENERATED, gen })).toEqual({ ...start, fixture: GENERATED, gen });
    expect(parseSettings(`#family=${START_GEN.family}&seed=7`)).toEqual({ ...start, fixture: GENERATED, gen });
  });

  it("has no key with two meanings: a dimension of a board is not a step", () => {
    const dimensions = new Set(HIGHWAYS_FAMILIES.flatMap((f) => f.dimensions.map((d) => d.name)));
    expect([...STEPS, "board"].filter((k) => dimensions.has(k))).toEqual([]);
  });

  it("gives the default for a name or a value that the page does not have", () => {
    expect(parseSettings("#board=made-up&router=made-up&room=made-up&router.shared.made=1&router.shared.discount=abc")).toEqual(start);
    // A number out of its range moves into the range.
    const max = controlOptions(getStrategy(COMPARE_STRATEGIES, "router", "shared") as never).find((o) => o.key === "discount")!.declaration as { max: number };
    expect(parseSettings("#router.shared.discount=99").options).toEqual({ router: { shared: { discount: max.max } } });
  });

  it("leaves out the options of a strategy that does not act", () => {
    const options = { router: { shared: { discount: 0.9 }, corners: { margin: 9 } } };
    expect(formatSettings({ ...start, options })).toBe("#router.shared.discount=0.9");
    expect(pickOfSettings({ ...start, options }).options).toEqual({ router: { shared: { discount: 0.9 } } });
  });

  it("leaves the curve out of the request, because the curve changes only the drawing", () => {
    const s: DemoSettings = { ...start, picks: { ...start.picks, curve: "arc" }, options: { curve: { arc: { radius: 20 } } } };
    expect(formatSettings(s)).toBe("#curve=arc&curve.arc.radius=20");
    expect(pickOfSettings(s)).toEqual(pickOfSettings(start));
  });

  it("reads another registry, so a new strategy needs no edit", () => {
    const made = createRegistry([...STEPS.flatMap((step) => listStrategies(COMPARE_STRATEGIES, step)), { ...getStrategy(COMPARE_STRATEGIES, "router", "corners"), name: "made-up" }] as never);
    expect(parseSettings("#router=made-up", made).router).toBe("made-up");
  });

  it("gives other routes for another value of a slider", () => {
    const graph = makeFixture(DEMO_FIXTURES.find((f) => f.name === start.fixture)!);
    const ink = (hash: string): string => JSON.stringify(demoRoute(graph, pickOfSettings(parseSettings(hash))).result.routes);
    expect(ink("#router.shared.discount=1")).not.toBe(ink(""));
  });
});

describe("the sliders of the options", () => {
  const numbers = STEPS.flatMap((step) => (listStrategies(COMPARE_STRATEGIES, step) as readonly Strategy<Step, object>[]).flatMap((s) => controlOptions(s).map((o) => ({ id: `${step}/${s.name}.${o.key}`, ...o })))).filter(
    (o) => (o.declaration.type === "number" || o.declaration.type === "integer") && o.declaration.values === undefined,
  );

  it("gives a slider to each number option with a range, other than the options with too many steps", () => {
    const without = numbers.filter((o) => sliderRange(o.declaration) === undefined);
    expect([...new Set(without.map((o) => o.key))].sort()).toEqual(["seed"]);
  });

  it("puts each default in the range of its slider", () => {
    for (const o of numbers) {
      const range = sliderRange(o.declaration);
      if (!range) continue;
      const place = sliderPlace(range, o.value);
      expect(place >= range.min && place <= range.max, o.id).toBe(true);
      if (typeof o.value === "number" && Number.isFinite(o.value)) expect(place, o.id).toBe(o.value);
    }
  });

  it("gives no slider to a check box or a list", () => {
    expect(sliderRange({ type: "boolean", default: true, describe: "" } as ControlOption)).toBeUndefined();
    expect(sliderRange({ type: "number", min: 0, max: 1, values: [0, 1], default: 0, describe: "" } as unknown as ControlOption)).toBeUndefined();
    expect(sliderRange({ type: "number", min: 0, max: Infinity, step: 1, default: 0, describe: "" } as ControlOption)).toBeUndefined();
  });
});
