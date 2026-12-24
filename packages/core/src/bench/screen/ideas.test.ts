import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildIndex, checkIdeas, FAMILIES, indexText, INDEX_URL, loadIdeas, loadMeas3, loadSchema, validate, type Idea } from "../../../scripts/ideas.ts";
import { strategyIdeas } from "../../../scripts/strategy-ideas.ts";
import { BUILT_IN_STRATEGIES } from "../../strategies/builtins.ts";
import { OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "../../strategies/opt-in.ts";

const ideas = loadIdeas();
const schema = loadSchema();
const meas3 = loadMeas3();

describe("the idea catalog (IDEA0)", () => {
  it("reads the five family files", () => {
    expect(FAMILIES.length).toBe(5);
    expect(ideas.length).toBeGreaterThanOrEqual(273);
  });

  it("has records that agree with the schema, unique ids, links to ids that exist and known measures", () => {
    expect(checkIdeas(ideas, schema, meas3)).toEqual([]);
  });

  it("has an index that is current", () => {
    const old = readFileSync(INDEX_URL, "utf8").replace(/\r\n/g, "\n");
    expect(old === indexText(buildIndex(ideas, meas3)), "index.json is old. Run `pnpm ideas`.").toBe(true);
  });

  it("has a guarantee on each idea that a strategy builds", () => {
    const built = new Set(strategyIdeas().flatMap((s) => [...s.ideas, ...Object.values(s.options ?? {}).flat()]));
    expect(ideas.filter((r) => built.has(r.id) && r.guarantee === undefined).map((r) => r.id)).toEqual([]);
  });

  it("has a first read on each idea that an operator of the catalog builds in the steps room, curve, group, plugs and levels", () => {
    const steps = new Set(["room", "curve", "group", "plugs", "levels"]);
    const built = new Set(strategyIdeas(UNSCREENED_STRATEGIES.filter((s) => steps.has(s.step))).flatMap((s) => s.ideas));
    expect(built.size).toBeGreaterThanOrEqual(22);
    expect(ideas.filter((r) => built.has(r.id) && (r.stage === "cataloged" || ((r["result"] as { records?: readonly string[] } | undefined)?.records ?? []).length === 0)).map((r) => r.id)).toEqual([]);
  });

  it("has a strategy or a written reason in RULES.md for each idea of the rules", () => {
    const map = strategyIdeas([...BUILT_IN_STRATEGIES, ...OPT_IN_STRATEGIES, ...UNSCREENED_STRATEGIES]);
    const built = new Set(map.flatMap((s) => [...s.ideas, ...Object.values(s.options ?? {}).flat()]));
    const note = readFileSync(new URL("../../../../../docs/research/RULES.md", import.meta.url), "utf8");
    const section = note.slice(note.indexOf("## The ideas with no strategy"), note.indexOf("## Combinations with the other families"));
    const reasons = [...section.matchAll(/^\| \[(RULE-\d{3})\]\(#rule-\d{3}\) \| ([^|]{40,}) \| ([^|]+) \|$/gm)].map((m) => m[1]!);
    const rules = ideas.filter((r) => r.family === "rules").map((r) => r.id);
    expect(rules.length).toBeGreaterThanOrEqual(55);
    expect(reasons).toEqual(rules.filter((id) => !built.has(id)));
  });

  it("finds a guarantee that is not correct", () => {
    const { guarantee: _, ...base } = ideas.find((r) => r.id === "HWY-001")!;
    const faultsOf = (guarantee: unknown): string[] => checkIdeas([...ideas, { ...base, id: "HWY-999", guarantee } as Idea], schema, meas3);
    expect(faultsOf({ kind: "none" })).toEqual([]);
    expect(faultsOf({ kind: "ratio", text: "x" }).join()).toContain('the field "value" is missing');
    expect(faultsOf({ kind: "bound" }).join()).toContain('the field "text" is missing');
    expect(faultsOf({ kind: "bound", text: "x", value: 2 }).join()).toContain("a guarantee of the kind bound has a value");
    expect(faultsOf({ kind: "bound", text: "x", source: "https://example.com" }).join()).toContain("is not in the sources of the record");
  });

  it("finds the faults that it must find", () => {
    // The copy has no result, so the stage "dropped" is a fault.
    const base = Object.fromEntries(Object.entries(ideas.find((r) => r.id === "HWY-001")!).filter(([k]) => k !== "result")) as Idea;
    const bad: Idea[] = [
      { ...base, id: "HWY-999", stage: "dropped", related: ["HWY-998"], wins: ["Q7"], screen: "B99 falls" },
      { ...base, id: "HWY-999", kind: "guess" },
    ];
    const faults = checkIdeas([...ideas, ...bad], schema, meas3).join("\n");
    expect(faults).toContain('HWY-999: $: the field "result" is missing');
    expect(faults).toContain("HWY-999: the id is not unique");
    expect(faults).toContain("related holds HWY-998, which does not exist");
    expect(faults).toContain("the measure Q7 is not in MEASURES or in MEAS3");
    expect(faults).toContain("the measure B99 is not in MEASURES or in MEAS3");
    expect(faults).toContain('"guess" is not one of');
    expect(validate(schema, { ...base, extra: 1 })).toEqual(['$: the field "extra" is not in the schema']);
  });
});
