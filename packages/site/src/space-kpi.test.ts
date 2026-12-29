import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { KpiError, kpiFile, kpiProblems } from "@mark1russell7/site-pages";
import { BUILT_IN_STRATEGIES, HIGHWAYS_FAMILIES, OPT_IN_STRATEGIES, SCREEN_SETS, STEPS, UNSCREENED_STRATEGIES } from "@mark1russell7/highways";
import { spaceFacts } from "./kpi-files.ts";
import { siteKpiInput } from "./kpi.ts";
import { TARGET_DATES } from "./kpi-targets.ts";
import { distinctVariantsOf, fullCorpusSets, grammarScreenOf, operatorsByStep, physicalOperatorsOf, screenedStrategies, SPACE_NOT_COUNTED, spaceMeasures, spaceSizeOf, type SpaceFacts } from "./space-kpi.ts";

const FACTS: SpaceFacts = { operators: { router: 3, highway: 21, plugs: 1 }, grammar: { points: 1000, levels: 3, date: "2026-11-07T10:00:00Z" }, screened: 40, measuredFull: 0, inputFamilies: 28, fittedShare: 2.5 };
const value = (id: string, facts = FACTS): number | undefined => spaceMeasures(facts).find((m) => m.id === id)?.value;

describe("operatorsByStep", () => {
  it("counts the strategies of each step", () => {
    expect(operatorsByStep([{ step: "router" }, { step: "highway" }, { step: "router" }])).toEqual({ router: 2, highway: 1 });
    expect(operatorsByStep([])).toEqual({});
  });
});

describe("screenedStrategies", () => {
  const snapshots = [
    { set: "screen-v1", step: "router", rows: [{ strategy: "a" }, { strategy: "b" }, { strategy: "a" }] },
    { set: "screen-v2", step: "router", rows: [{ strategy: "a" }] },
    { set: "screen-v2", step: "highway", rows: [{ strategy: "a" }, { strategy: "" }, {}] },
    { schema: "remeasure/1", jobs: [] },
    null,
  ];

  it("gives each strategy of each step once, in the form step/strategy", () => {
    expect(screenedStrategies(snapshots)).toEqual(["highway/a", "router/a", "router/b"]);
  });

  it("reads only the snapshots of the sets of the list", () => {
    expect(screenedStrategies(snapshots, ["screen-v2"])).toEqual(["highway/a", "router/a"]);
    expect(screenedStrategies(snapshots, [])).toEqual([]);
  });
});

describe("spaceSizeOf", () => {
  it("reads a record space-size/1, and refuses another value", () => {
    expect(spaceSizeOf({ schema: "space-size/1", base: "31717809875", levels: 3, date: "2026-11-08T15:23:33Z" })).toEqual({ points: 31_717_809_875, levels: 3, date: "2026-11-08T15:23:33Z" });
    expect(spaceSizeOf({ schema: "space-size/1", base: "1", levels: 3, date: "2026-11-08" })).toBeUndefined();
    expect(spaceSizeOf({ schema: "space-size/2", base: "1", levels: 3, date: "2026-11-08" })).toBeUndefined();
    expect(spaceSizeOf({ schema: "space-size/1", base: "-1", levels: 3, date: "2026-11-08" })).toBeUndefined();
    expect(spaceSizeOf(null)).toBeUndefined();
  });
});

describe("fullCorpusSets", () => {
  it("gives only the sets with a family of each name of the corpus", () => {
    const sets = [
      { id: "small", families: [{ name: "a" }] },
      { id: "full", families: [{ name: "b" }, { name: "a" }, { name: "c" }] },
    ];
    expect(fullCorpusSets(sets, [{ name: "a" }, { name: "b" }])).toEqual(["full"]);
    expect(fullCorpusSets(sets, [{ name: "d" }])).toEqual([]);
  });
});

describe("spaceMeasures", () => {
  it("gives the total and each step of the operators, and the steps over the bar", () => {
    expect(value("operators")).toBe(25);
    expect(value("operators-highway")).toBe(21);
    expect(value("operators-plugs")).toBe(1);
    expect(value("steps-with-20-operators")).toBe(1);
  });

  it("counts the operators by key and the physical operators beside the built-in operators", () => {
    const facts: SpaceFacts = { ...FACTS, keyed: { router: 5, group: 2 }, physical: { router: 4, group: 3 } };
    expect(value("operators", facts)).toBe(25);
    expect(["keyed-operators", "keyed-operators-group", "keyed-operators-router", "keyed-operators-plugs"].map((id) => value(id, facts))).toEqual([7, 2, 5, 0]);
    expect(["physical-operators", "physical-operators-group", "physical-operators-router", "physical-operators-plugs"].map((id) => value(id, facts))).toEqual([7, 3, 4, 0]);
    expect(spaceMeasures(FACTS).filter((m) => /^(keyed|physical)-/.test(m.id))).toEqual([]);
  });

  it("reads the physical operators from the record of the table, and refuses another form", () => {
    expect(physicalOperatorsOf({ schema: "physical-fits/1", operators: { group: 3 } })).toEqual({ group: 3 });
    for (const bad of [undefined, null, {}, { schema: "physical-fits/2", operators: { group: 1 } }, { schema: "physical-fits/1", operators: {} }, { schema: "physical-fits/1", operators: { group: "1" } }]) expect(physicalOperatorsOf(bad)).toBeUndefined();
  });

  it("gives the facts of the grammar, the screens and the corpus", () => {
    expect(value("grammar-strategies")).toBe(1000);
    expect(value("strategies-screened")).toBe(40);
    expect(value("strategies-measured-full")).toBe(0);
    expect(value("input-families")).toBe(28);
    expect(value("fitted-share")).toBe(2.5);
  });

  it("gives the count of the grammar the date of its record, and no count without a record", () => {
    expect(spaceMeasures(FACTS, "2026-11-08").find((m) => m.id === "grammar-strategies")?.at).toBe("2026-11-07T10:00:00Z");
    const noRecord: SpaceFacts = { operators: FACTS.operators, screened: 1, measuredFull: 0, inputFamilies: 1, fittedShare: 0 };
    expect(spaceMeasures(noRecord).map((m) => m.id)).not.toContain("grammar-strategies");
  });

  it("reads 0 for each measure with no tool, and says what it does not count", () => {
    const measures = spaceMeasures(FACTS);
    for (const id of ["distinct-variants", "views-generated", "solved-share"]) {
      const m = measures.find((x) => x.id === id);
      expect(m?.value).toBe(0);
      expect(m?.notCounted).toBeTruthy();
    }
  });

  it("reads the distinct variants from the record of the gate, and refuses another form", () => {
    expect(distinctVariantsOf({ schema: "variant-gate/1", total: { distinct: 252 } })).toBe(252);
    for (const bad of [undefined, null, {}, { schema: "variant-gate/2", total: { distinct: 1 } }, { schema: "variant-gate/1", total: {} }]) expect(distinctVariantsOf(bad)).toBeUndefined();
    expect(spaceMeasures({ ...FACTS, variants: 252 }).find((m) => m.id === "distinct-variants")?.value).toBe(252);
  });

  it("gives the points of the grammar screen only when its record exists", () => {
    const read = (facts: SpaceFacts) => spaceMeasures(facts).filter((m) => m.id.startsWith("grammar-points-")).map((m) => m.value);
    expect(read(FACTS)).toEqual([]);
    const grammarScreen = grammarScreenOf({ schema: "grammar-screen/1", n: 1000, distinct: 700 });
    expect(grammarScreen).toEqual({ points: 1000, distinct: 700 });
    expect(read({ ...FACTS, grammarScreen: grammarScreen! })).toEqual([1000, 700]);
    for (const bad of [undefined, {}, { schema: "grammar-screen/1", n: "9", distinct: 1 }]) expect(grammarScreenOf(bad)).toBeUndefined();
  });

  it("gives each measure the time of the data, or no time", () => {
    const others = (at?: string) => spaceMeasures(FACTS, at).filter((m) => m.id !== "grammar-strategies");
    expect(others("2026-11-08").every((m) => m.at === "2026-11-08")).toBe(true);
    expect(others().every((m) => m.at === undefined)).toBe(true);
  });

  it("gives each id once", () => {
    const ids = spaceMeasures(FACTS).map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("the layout space measures in kpi.json", () => {
  it("adds them after the other measures only with their facts", () => {
    const meta = { date: "2026-11-08", core: "0.16.0" };
    const base = { demoComplete: true, coverageCells: 1, verdictReads: [] };
    const without = siteKpiInput(meta, "0.16.0", () => false, base)!.measures.map((m) => m.id);
    const with_ = siteKpiInput(meta, "0.16.0", () => false, { ...base, space: FACTS })!.measures.map((m) => m.id);
    expect(without).not.toContain("operators");
    expect(with_.slice(0, without.length)).toEqual(without);
    expect(with_.slice(without.length)).toEqual(spaceMeasures(FACTS).map((m) => m.id));
  });
});

describe("the targets of the measures", () => {
  const space: SpaceFacts = { ...FACTS, grammarScreen: { points: 1000, distinct: 700 } };
  const input = siteKpiInput({ date: "2026-11-08", core: "0.16.0" }, "0.16.0", () => true, { demoComplete: true, coverageCells: 1, verdictReads: ["0.16.0"], space })!;
  const { measures } = input;

  it("gives each measure a target or the reason for none, and not the two", () => {
    expect(measures.map((m) => m.id)).toEqual(expect.arrayContaining(["results-lag", "grammar-strategies", "grammar-points-distinct", "solved-share"]));
    expect(measures.filter((m) => (m.targets === undefined) === (m.noTarget === undefined)).map((m) => m.id)).toEqual([]);
    expect(measures.filter((m) => m.targets?.length === 0 || m.noTarget?.trim() === "").map((m) => m.id)).toEqual([]);
  });

  it("serves each target and each reason, because the writer of the build keeps them", () => {
    const { requireTargets, ...data } = input;
    const served = kpiFile({ ...data, commit: "a".repeat(40) }, undefined, { requireTargets }).measures;
    expect(served.map((m) => [m.id, m.targets, m.noTarget])).toEqual(measures.map((m) => [m.id, m.targets, m.noTarget]));
  });

  it("stops the build for a measure with no target and no reason", () => {
    const { requireTargets, ...data } = input;
    const bare = { ...data, measures: [...measures, { id: "a-new-count", value: 1 }], commit: "a".repeat(40) };
    expect(() => kpiFile(bare, undefined, { requireTargets })).toThrow(KpiError);
    expect(() => kpiFile(bare, undefined, { requireTargets })).toThrow(/a-new-count/);
  });

  it("puts the target of the screened strategies at the count of the registry", () => {
    expect(measures.find((m) => m.id === "strategies-screened")?.targets).toEqual([{ value: 25, by: TARGET_DATES.runs }]);
    expect(measures.find((m) => m.id === "steps-with-20-operators")?.targets).toEqual([{ value: 3, by: TARGET_DATES.rung }]);
  });
});

describe("the layout space facts of the repository (SPACE-KPI)", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const facts = spaceFacts(root);

  it("counts each built-in strategy of the registry once, by its step", () => {
    expect(Object.values(facts.operators).reduce((a, b) => a + b, 0)).toBe(BUILT_IN_STRATEGIES.length);
    for (const s of BUILT_IN_STRATEGIES) expect(facts.operators[s.step]).toBeGreaterThan(0);
  });

  it("counts each operator by key once, without the baselines", () => {
    expect(Object.values(facts.keyed!).reduce((a, b) => a + b, 0)).toBe(OPT_IN_STRATEGIES.length + UNSCREENED_STRATEGIES.length);
    expect(facts.keyed!["group"]).toBeGreaterThan(0);
  });

  it("counts a physical operator at each step of the grammar", () => {
    expect(STEPS.filter((s) => !(facts.physical![s]! > 0))).toEqual([]);
  });

  it("counts the families of the corpus registry", () => {
    expect(facts.inputFamilies).toBe(HIGHWAYS_FAMILIES.length);
  });

  it("reads the strategies of the committed snapshots", () => {
    expect(facts.screened).toBeGreaterThan(0);
    expect(facts.measuredFull).toBeLessThanOrEqual(facts.screened);
  });

  it("measures on the full corpus only on a set with each family of the corpus", () => {
    for (const id of fullCorpusSets(Object.values(SCREEN_SETS), HIGHWAYS_FAMILIES)) {
      const names = new Set(SCREEN_SETS[id]!.families.map((f) => f.name));
      expect(HIGHWAYS_FAMILIES.every((f) => names.has(f.name))).toBe(true);
    }
  });

  // The core test `space-size.test.ts` fails when the record does not count the current space.
  it("reads the count of the grammar from its record", () => {
    expect(facts.grammar?.points).toBeGreaterThan(0);
    expect(facts.grammar?.date).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z$/);
  });

  // The build of the pages refuses a measure that this check refuses, so the test gives the same check.
  it("gives measures that the check of kpi.json takes", () => {
    const file = { format: "kpi/1", project: "highways", at: "2026-11-08T15:00:00Z", commit: "0".repeat(40), measures: spaceMeasures(facts, "2026-11-08T15:00:00Z") };
    expect(kpiProblems(file)).toEqual([]);
  });

  it("reads the fitted share as a percent", () => {
    expect(facts.fittedShare).toBeGreaterThanOrEqual(0);
    expect(facts.fittedShare).toBeLessThanOrEqual(100);
  });

  it("says what each measure does not count", () => {
    for (const text of Object.values(SPACE_NOT_COUNTED)) expect(text.length).toBeGreaterThan(0);
  });
});
