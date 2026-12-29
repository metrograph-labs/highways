import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { measureQuality } from "../../bench/quality.ts";
import { resultHash } from "../../bench/screen/exercise.ts";
import { inputGraph } from "../../bench/screen/forms.ts";
import { sha256Hex } from "../../bench/screen/hash.ts";
import { SCREEN_SETS, screenInputs } from "../../bench/screen/index.ts";
import { census } from "../../census.test-util.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import { checkOptions } from "../../strategies/options.ts";
import { ADAM_DEFAULTS, adamStrategy } from "../adam/index.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { checkRules, compileRules, ELASTIC_RULES, RULE_PRESETS, RULES_DEFAULTS, RULES_SCHEMA, rulesRouter, rulesStrategy, type RuleSet } from "./index.ts";

/**
 * This constant is the digest of the routes of the hand-written `adam` on the 150 boards of `screen-v3`.
 * `node scripts/adam-reference.ts` calculates it again from the git history. That router is the last one before its rule file, in the parent of commit 35566b35. The `adam` of now reads `ADAM_RULES`, so it is no reference for that file.
 */
const HAND_WRITTEN_ADAM = "33d8c7fb8c3d9521";

/** The same digest over the first board of each family. The main check reads these 15 boards, and the census job reads the 150. */
const HAND_WRITTEN_PART = "b3e4aa9f3305b424";

describe("the rule language (RULE-036)", () => {
  it("takes each rule file of the package", () => {
    for (const set of Object.values(RULE_PRESETS)) {
      expect(checkRules(set)).toEqual([]);
      expect(compileRules(set)).toHaveLength(set.rules.length);
    }
  });

  it("names each fault of a rule file, and the compiler refuses that file", () => {
    const bad = {
      rules: [
        { select: "free", term: "gap", weight: 1 },
        { select: "free", term: "hold", weight: 0 },
        { select: "free", term: "spring", weight: 1, distance: 4 },
        { select: "free", term: "flow", weight: 1 },
      ],
    } as unknown as RuleSet;
    expect(checkRules(bad)).toHaveLength(4);
    expect(checkRules({ rules: [] })).toHaveLength(1);
    expect(() => compileRules(bad)).toThrow(/does not read the selection/);
  });

  it("keeps a rule file as JSON data, with the same routes after a round trip", () => {
    const copy = JSON.parse(JSON.stringify(ELASTIC_RULES)) as RuleSet;
    const a = rulesRouter({ name: "x", rule: byCollection, rules: ELASTIC_RULES }).route(hub);
    expect(rulesRouter({ name: "x", rule: byCollection, rules: copy }).route(hub)).toEqual(a);
  }, 60_000);
});

describe("the router rules (RULE-036)", () => {
  it("gives the routes of `adam` from the rule file of `adam`", () => {
    for (const graph of [hub, clustered]) {
      const compiled = rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset: "adam" });
      expect(compiled.routes).toEqual(adamStrategy.run(graph, { ...ADAM_DEFAULTS }).routes);
    }
  }, 60_000);

  it("gives the bytes of `adam` from the rule file of `adam` on each board of `screen-v3`", () => {
    const inputs = screenInputs(SCREEN_SETS["screen-v3"]!);
    expect(inputs).toHaveLength(150);
    const hashes: string[] = [];
    const part = inputs.filter((input) => input.seed < census(Infinity, 1));
    expect(part).toHaveLength(census(150, 15));
    const other = part.filter((input) => {
      const graph = inputGraph(input);
      const compiled = rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset: "adam" });
      hashes.push(resultHash(compiled));
      return JSON.stringify(compiled) !== JSON.stringify(adamStrategy.run(graph, { ...ADAM_DEFAULTS }));
    });
    expect(other.map((input) => input.id)).toEqual([]);
    // `adam` reads the same rule file. Only this digest fails when a rule of the file changes.
    expect(sha256Hex(hashes.join("\n")).slice(0, 16)).toBe(census(HAND_WRITTEN_ADAM, HAND_WRITTEN_PART));
  }, 240_000);

  it("gives the same routes for the same seed, with no break of a hard rule and no added crossing", () => {
    for (const preset of ["elastic", "repulsion"] as const) {
      for (const graph of [hub, clustered]) {
        const first = rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset });
        expect(rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset })).toEqual(first);
        expect(checkProperties(graph, first, 1_000_000), preset).toEqual([]);
        const base = sharedRouter({ name: "x", rule: byCollection }).route(graph);
        expect(measureQuality(graph, first).crossings, preset).toBeLessThanOrEqual(measureQuality(graph, base).crossings);
      }
    }
  }, 120_000);

  it("moves other legs with another rule file", () => {
    const elastic = rulesStrategy.run(clustered, { ...RULES_DEFAULTS, preset: "elastic" });
    const repulsion = rulesStrategy.run(clustered, { ...RULES_DEFAULTS, preset: "repulsion" });
    expect(JSON.stringify(elastic.routes)).not.toBe(JSON.stringify(repulsion.routes));
  }, 60_000);

  it("gives the boxes of a larger distance to a term `gap`", () => {
    const wide: RuleSet = { rules: [{ select: "free-boxes", term: "gap", weight: 4, distance: 64 }] };
    const near: RuleSet = { rules: [{ select: "free-boxes", term: "gap", weight: 4, distance: 2 }] };
    const route = (rules: RuleSet): string => JSON.stringify(rulesRouter({ name: "x", rule: byCollection, rules }).route(clustered).routes);
    expect(route(wide)).not.toBe(route(near));
  }, 60_000);

  it("declares each option in its schema", () => {
    expect(checkOptions(rulesStrategy, RULES_DEFAULTS)).toEqual([]);
    expect(Object.keys(RULES_SCHEMA).sort()).toEqual(Object.keys(RULES_DEFAULTS).sort());
  });
});
