import { fileURLToPath } from "node:url";
import { bestKey, percentOf, TUNE_OBJECTIVES, TUNE_TARGETS, TUNE_SCHEMA, type TunedSetting, type TuneRecord } from "@mark1russell7/highways/tune";
import { ALL_STRATEGIES, listStrategies, type Step } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { changesOf, changeText, choiceOf, orderCards, ranksOf, searchOf, settingText, specOf, tunedCount, tuneView } from "./objective.ts";
import { readTune } from "./objective-files.ts";

/** The strategies that move points or plugs with forces. The view must rank each of them. */
const PHYSICAL = ["router/adam", "router/annealing", "router/attraction", "router/nudge", "router/repel", "router/rules", "router/springs", "router/stress", "highway/fdeb", "highway/drainage", "highway/vascular", "highway/colonies", "plugs/charges", "room/springs", "room/sandpile", "room/displace"];

const setting = (options: Record<string, number>, length: number, crossings: number, gaps: readonly number[] = [0, 0, 0]): TunedSetting => ({
  options,
  ratios: { length: Math.log(length), crossings: Math.log(crossings), clearance: 0, bends: 0 },
  percents: { length: percentOf(Math.log(length)), crossings: percentOf(Math.log(crossings)), clearance: 0, bends: 0 },
  gaps,
  through: 0,
});
const keys = TUNE_OBJECTIVES.flatMap((o) => [undefined, ...TUNE_TARGETS].map((t) => bestKey(o, t)));
const best = (of: Record<string, number>): Record<string, number> => Object.fromEntries(keys.map((k) => [k, of[k] ?? 0]));

/** A made record: `short` has the least ink, and `calm` has the fewest crossings at one of its settings. */
const record: TuneRecord = {
  schema: TUNE_SCHEMA,
  core: "0.0.0",
  steps: [
    {
      step: "router",
      reference: "base",
      inputs: 4,
      noRead: ["slow"],
      strategies: [
        { name: "base", settings: [setting({}, 1, 1)], front: [0], best: best({}) },
        { name: "calm", settings: [setting({}, 1.2, 1), setting({ k: 1 }, 1.3, 0.9), setting({ k: 2 }, 1.2, 0.5)], front: [0, 2], best: best({ crossings: 2 }) },
        { name: "short", settings: [setting({}, 0.7, 2, [1, 0, 0])], front: [0], best: best({}) },
      ],
    },
  ],
};
const [ink, crossings] = TUNE_OBJECTIVES as unknown as [(typeof TUNE_OBJECTIVES)[number], (typeof TUNE_OBJECTIVES)[number]];

describe("the objective selector", () => {
  const view = tuneView(record);

  it("keeps the choice in the address", () => {
    for (const objective of TUNE_OBJECTIVES) for (const target of [undefined, ...TUNE_TARGETS]) expect(choiceOf(searchOf(target === undefined ? { objective } : { objective, target }))).toEqual(target === undefined ? { objective } : { objective, target });
    expect(choiceOf("")).toEqual({});
    expect(choiceOf("?objective=beauty&gap=8")).toEqual({});
    expect(choiceOf("?objective=ink&gap=9")).toEqual({ objective: ink });
    expect(searchOf({ target: 8 })).toBe("");
  });

  it("ranks each strategy at its best setting, so another objective gives another order", () => {
    const order = (o: typeof ink): string[] => [...ranksOf(view, { objective: o })].sort((a, b) => a[1].place - b[1].place).map(([k]) => k);
    expect(order(ink)).toEqual(["router/short", "router/base", "router/calm"]);
    expect(order(crossings)).toEqual(["router/calm", "router/base", "router/short"]);
    expect(ranksOf(view, { objective: crossings }).get("router/calm")).toMatchObject({ place: 1, of: 3, options: { k: 2 } });
    expect(ranksOf(view, { objective: ink }).get("router/calm")!.options).toEqual({});
    expect(ranksOf(view, {}).size).toBe(0);
  });

  it("keeps only the settings that a choice can show, with the same ranks as the full record", () => {
    expect(view.steps[0]!.strategies.find((s) => s.name === "calm")!.settings.map((s) => s.options)).toEqual([{}, { k: 2 }]);
    for (const objective of TUNE_OBJECTIVES) for (const target of [undefined, ...TUNE_TARGETS]) {
      const choice = target === undefined ? { objective } : { objective, target };
      expect([...ranksOf(view, choice)]).toEqual([...ranksOf(record, choice)]);
    }
    expect(tunedCount(view, { objective: crossings })).toBe(1);
    expect(tunedCount(view, { objective: ink })).toBe(0);
    expect(tunedCount(view, {})).toBe(0);
  });

  it("orders the cards in each step, and a strategy with no read comes last", () => {
    const cards = [["plugs", "even"], ["router", "slow"], ["router", "base"], ["router", "calm"], ["router", "short"]].map(([step, name]) => ({ step: step!, name: name! }));
    const names = (choice: Parameters<typeof ranksOf>[1]): string[] => orderCards(cards, ranksOf(view, choice)).map((c) => c.name);
    expect(names({ objective: crossings })).toEqual(["even", "calm", "base", "short", "slow"]);
    expect(names({})).toEqual(["even", "slow", "base", "calm", "short"]);
  });

  it("gives the objective of a choice as data, with the target gap as a term", () => {
    expect(specOf({})).toBeUndefined();
    expect(specOf({ objective: ink })).toBe(ink.spec);
    expect(specOf({ objective: ink, target: 8 })).toMatchObject({ schema: "layout-objective/1", id: "ink/8" });
    expect(specOf({ objective: ink, target: 8 })!.tiers.at(-1)!.terms).toContainEqual({ measure: "route.balance.gap", target: 8 });
  });

  it("gives the numbers and the settings as text", () => {
    expect(changeText(percentOf(Math.log(1.12)))).toBe("+12%");
    expect(changeText(percentOf(Math.log(0.5)))).toBe("−50%");
    expect(changeText(percentOf(-0.001))).toBe("0%");
    expect(settingText({})).toBe("its defaults");
    expect(settingText({ penalty: 12, depth: 0 })).toBe("penalty = 12, depth = 0");
    expect(changesOf(ranksOf(view, { objective: crossings }).get("router/calm")!, crossings).map((c) => `${c.label} ${c.text}`)).toEqual(["crossings −50%", "ink +20%", "routes near a box 0%", "bends 0%"]);
  });
});

describe("the committed settings", () => {
  const view = readTune(fileURLToPath(new URL("../../../", import.meta.url)));

  it("have the most of the cards of each step", () => {
    for (const s of view.steps) {
      const cards = listStrategies(ALL_STRATEGIES, s.step as Step).map((x) => x.name);
      const read = new Set([...s.strategies.map((x) => x.name), ...s.noRead]);
      // A new strategy has no read until the next run of the harness, and its card tells so.
      expect(cards.filter((n) => read.has(n)).length, s.step).toBeGreaterThan(cards.length / 2);
    }
  });

  it("tell which strategies have a card, so the atlas has no link to a card that is not there", () => {
    expect(view.cards).toContain("router/corners");
    expect(view.cards).not.toContain("router/stress");
  });

  it("put the physical strategies in the view of each objective and of each target gap", () => {
    for (const objective of TUNE_OBJECTIVES) for (const target of [undefined, ...TUNE_TARGETS]) {
      const ranks = ranksOf(view, target === undefined ? { objective } : { objective, target });
      for (const key of PHYSICAL) expect(ranks.has(key), `${bestKey(objective, target)}: ${key}`).toBe(true);
    }
  });

  it("give another order of the routers for each target gap", () => {
    for (const objective of TUNE_OBJECTIVES) {
      const orders = [undefined, ...TUNE_TARGETS].map((target) => [...ranksOf(view, target === undefined ? { objective } : { objective, target }).keys()].filter((k) => k.startsWith("router/")).join(" "));
      expect(new Set(orders).size, objective.id).toBe(orders.length);
    }
  });

  it("give another order for another objective", () => {
    const first = (o: (typeof TUNE_OBJECTIVES)[number]): string[] => [...ranksOf(view, { objective: o })].filter(([k]) => k.startsWith("router/")).map(([k]) => k);
    expect(first(ink)).not.toEqual(first(crossings));
  });
});
