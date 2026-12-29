import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { findStrategy, type Step } from "../src/strategies/model.ts";
import { loadIdeas } from "./ideas.ts";
import { KEEP_READS, keepValues, PHYSICAL_VERDICTS, recordFiles, verdictArgs, verdictName, verdictsOf, type KeepRow } from "./physical-verdicts.ts";
import * as screen from "./screens/physical-operators.ts";

const row = (strategy: string, input: string, value: number, step = "plugs"): KeepRow => ({ step, strategy, input, set: "s", measures: { m: value } }) as KeepRow;
const folder = mkdtempSync(join(tmpdir(), "physical-verdicts-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("the verdict files of the physical operators", () => {
  it("names each strategy of the screen module once, and a built-in base", () => {
    const own = Object.values(screen).map((s) => `${s.step}/${s.name}`).filter((key) => key !== "router/repel");
    expect(PHYSICAL_VERDICTS.flatMap((v) => v.strategies.map((s) => `${v.step}/${s}`)).sort()).toEqual(own.sort());
    for (const v of PHYSICAL_VERDICTS) expect(findStrategy(STRATEGIES, v.step as Step, v.base), `${v.step}/${v.base}`).toBeDefined();
  });

  it("gives each file a name of its own", () => {
    const names = PHYSICAL_VERDICTS.map((v) => verdictName("screen-v1", v));
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("screen-v1-links-physical.json");
  });

  it("gives a verdict only for records with the base and each strategy of the file", () => {
    const rows = [row("facing", "a", 1), row("divided", "a", 1)];
    expect(verdictsOf(rows).map((v) => v.step)).toEqual(["plugs"]);
    expect(verdictsOf(rows.slice(1))).toEqual([]);
    expect(verdictsOf([row("shared", "a", 1, "router"), row("multilevel", "a", 1, "router")])).toEqual([]);
  });

  it("gives the word of the file and its guards to the script of the verdicts", () => {
    const links = PHYSICAL_VERDICTS.find((v) => v.step === "levels")!;
    expect(verdictArgs("f", links, "o", false)).toEqual(["f", "--default", "depths", "--strategies", "repel,nudge,divided", "--part", "physical", "--json", "o", "--guards", "links"]);
    expect(verdictArgs("f", PHYSICAL_VERDICTS[0]!, "o", true).at(-1)).toBe("--local");
  });
});

describe("the reads of the keep rules", () => {
  const read = { idea: "I", step: "plugs", strategy: "divided", base: "facing", measure: "m" };

  it("compares the sums over the inputs that the two strategies have", () => {
    const rows = [row("facing", "a", 10), row("facing", "b", 10), row("facing", "c", 99), row("divided", "a", 9), row("divided", "b", 12)];
    expect(keepValues(rows, [{ ...read, most: 5 }])).toMatchObject([{ inputs: 2, from: 20, to: 21, holds: true }]);
    expect(keepValues(rows, [{ ...read, most: 4 }])[0]!.holds).toBe(false);
    expect(keepValues(rows, [{ ...read, least: 6 }])[0]!.holds).toBe(false);
    expect(keepValues(rows, [{ ...read, strategy: "none", most: 4 }])).toEqual([]);
  });

  it("reads a rise from 0 as a break of the limit, and two sums of 0 as no change", () => {
    expect(keepValues([row("facing", "a", 0), row("divided", "a", 1)], [{ ...read, most: 5 }])[0]).toMatchObject({ change: Infinity, holds: false });
    expect(keepValues([row("facing", "a", 0), row("divided", "a", 0)], [{ ...read, most: 0 }])[0]).toMatchObject({ change: 0, holds: true });
  });

  it("has the limits that the idea records state", () => {
    const text = new Map(loadIdeas().map((r) => [r.id, String(r["screen"])]));
    expect([...new Set(KEEP_READS.map((r) => r.idea))]).toEqual(["RULE-056", "RULE-057", "RULE-058", "RULE-059", "RULE-060", "RULE-061", "RULE-062"]);
    // The words give the direction: a limit below 0 falls, a least value rises, and a limit of 0 is "not up".
    const words = ({ most, least }: { readonly most?: number; readonly least?: number }): RegExp => {
      if (least !== undefined) return new RegExp(`rises by ${least}%`);
      if (most === 0) return /not up/;
      return most! < 0 ? new RegExp(`falls by ${-most!}%`) : new RegExp(`(up|rises) by ${most}% or less|stay within ${most}%`);
    };
    for (const r of KEEP_READS) expect(text.get(r.idea), `${r.idea} ${r.measure}`).toMatch(words(r));
  });
});

describe("the command", () => {
  const start = (...args: string[]): string => execFileSync(process.execPath, [fileURLToPath(new URL("physical-verdicts.ts", import.meta.url)), ...args], { encoding: "utf8", stdio: "pipe" });

  it("finds the records of the artifacts of CI, and the files of a local screen", () => {
    mkdirSync(join(folder, "7", "screen-a"), { recursive: true });
    writeFileSync(join(folder, "7", "screen-a", "screen.jsonl"), "");
    writeFileSync(join(folder, "v1.jsonl"), "");
    expect(recordFiles(folder, false)).toEqual([join(folder, "7", "screen-a", "screen.jsonl")]);
    expect(recordFiles(folder, true)).toHaveLength(2);
  });

  it("stops for a folder with no records of a physical operator", () => {
    const empty = mkdtempSync(join(folder, "empty-"));
    expect(() => start(empty, "--dry")).toThrow(/gives no verdict of a physical operator/);
    expect(() => start(join(folder, "none"))).toThrow(/Usage/);
  });
});
