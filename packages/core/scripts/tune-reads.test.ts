import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changedReads, READ_MEASURES, joinReads, parseReads, readsText, type StepReads } from "./tune-reads.ts";
import { parseTune, TUNE_OBJECTIVES, tuneText, type SettingRuns } from "./tune-rows.ts";
import { READS_FILE, TUNE_FILE, tuneReads } from "./tune.ts";

const BOARDS = ["d1", "d2", "d3", "d4"];
const setting = (options: Record<string, number>, length = 100, boards: readonly string[] = BOARDS): SettingRuns => ({ options, runs: new Map(boards.map((b) => [b, { length, crossings: 3, clearance: 0.1, bends: 2, gap: null, through: 0 }])) });
const reads = (strategies: Record<string, SettingRuns[]>): StepReads => new Map([["router", new Map(Object.entries(strategies))]]);

describe("the reads of the harness", () => {
  it("read back to the same settings", () => {
    const start = reads({ a: [setting({}), setting({ x: 1, y: 2 }, 90)], corners: [setting({})] });
    expect(parseReads(readsText(start))).toEqual(start);
    expect(() => parseReads('{"schema":"tune-reads/0"}')).toThrow("tune-reads/1");
    expect(() => readsText(reads({ a: [setting({}, 1, ["d1"]), setting({ x: 1 })] }))).toThrow("1 of the 4 boards");
  });

  it("take a new setting, and keep each other setting and strategy", () => {
    const joined = joinReads(reads({ a: [setting({}), setting({ x: 1 })], b: [setting({})] }), reads({ a: [setting({}), setting({ x: 1, y: 2 }, 80)], c: [setting({})] })).get("router")!;
    expect([...joined.keys()]).toEqual(["a", "b", "c"]);
    expect(joined.get("a")!.map((s) => s.options)).toEqual([{}, { x: 1 }, { x: 1, y: 2 }]);
  });

  it("refuse a new sweep that does not compare with the old one", () => {
    const old = reads({ a: [setting({}), setting({ x: 1 })] });
    expect(() => joinReads(old, reads({ a: [setting({}, 99)] }))).toThrow("another length for {} on d1");
    expect(() => joinReads(old, reads({ b: [setting({}, 100, ["d1", "d9"])] }))).toThrow("does not have the boards");
    expect(joinReads(old, reads({ a: [setting({}, 99)] }), true).get("router")!.get("a")).toHaveLength(1);
  });

  it("name each strategy that a new sweep changed, with its measures and boards", () => {
    const old = reads({ a: [setting({}), setting({ x: 1 })], b: [setting({})] });
    const other: SettingRuns = { options: {}, runs: new Map([...setting({}).runs].map(([b, v]) => [b, b === "d3" ? { ...v, through: 2, length: 7 } : v])) };
    expect(changedReads(old, reads({ a: [setting({})], b: [setting({})] }))).toEqual([]);
    expect(changedReads(old, reads({ a: [other], b: [setting({})] }))).toEqual([{ step: "router", name: "a", measures: ["length", "through"], boards: ["d3"] }]);
    // A setting, a board or a strategy that the reads do not have is new, and it is not a change.
    expect(changedReads(old, reads({ a: [setting({ y: 2 }, 5), setting({}, 100, ["d9"])], c: [setting({}, 5)] }))).toEqual([]);
  });
});

describe("the committed reads", () => {
  const text = readFileSync(READS_FILE, "utf8");
  const committed = parseReads(text);

  it("give the committed settings, so each number of the pages has its input in the repository", () => {
    const { core } = parseTune(readFileSync(TUNE_FILE, "utf8"));
    expect(tuneText(tuneReads(committed, core)) === readFileSync(TUNE_FILE, "utf8")).toBe(true);
  });

  it("have each measure of an objective, and each strategy has its defaults first", () => {
    for (const o of TUNE_OBJECTIVES) expect(READ_MEASURES).toContain(o.first);
    for (const [step, strategies] of committed) for (const [name, settings] of strategies) expect(settings[0]!.options, `${step}/${name}`).toEqual({});
    expect(readsText(committed) === text).toBe(true);
  });
});
