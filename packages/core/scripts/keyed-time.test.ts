import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rng } from "../src/fixtures.ts";
import { fingerprintProbes, routerEntries } from "../src/index.ts";
import { confirmPair } from "./gates/pair-confirm.ts";
import type { PairedReport } from "./gates/paired.ts";
import { KEYED_ROUNDS, keyedText, keyedVerdict, NEAREST_KEYS } from "./keyed-time-rows.ts";

/** This function gives a report of two arms with the noise of a seeded computer. The commit takes `factor` times the time of the parent. */
function reportOf(factor: (key: string) => number, rounds = KEYED_ROUNDS, seed = 5): Promise<PairedReport> {
  const random = rng(seed);
  return confirmPair({
    parent: ["parent"],
    commit: ["commit"],
    inputs: NEAREST_KEYS,
    rounds,
    startChild: ([arm], key) => Promise.resolve({ ms: 300 * (1 + 0.02 * (random() - 0.5)) * (arm === "commit" ? factor(key) : 1) }),
  });
}

describe("the paired time of keyed strategies (NEAREST-COPIES)", () => {
  it("names only strategies of the core, and the core has probes to route", () => {
    const keys = new Set(routerEntries().map((e) => e.key));
    expect(NEAREST_KEYS.filter((k) => !keys.has(k))).toEqual([]);
    expect(fingerprintProbes().length).toBeGreaterThan(30);
  });

  it("reads each strategy as not slower when the two trees take the same time", async () => {
    const v = keyedVerdict(await reportOf(() => 1));
    expect(v).toEqual({ notSlower: NEAREST_KEYS, slower: [], noRead: [], falseBlocks: [] });
  });

  it("names the one strategy that takes 15% more time", async () => {
    const report = await reportOf((key) => (key === "highway/sbeb" ? 1.15 : 1));
    expect(keyedVerdict(report).slower).toEqual(["highway/sbeb"]);
    const text = keyedText(report).join("\n");
    expect(text).toContain("11 not slower, 1 slower, 0 no read");
    expect(text).toMatch(/`highway\/sbeb` \| \d+ \| \d+ \| 1\.1\d+ \|.*\| slower \|/);
  });

  it("gives no read, and not a pass, when the rounds are too few", async () => {
    const v = keyedVerdict(await reportOf(() => 1, 4));
    expect(v.noRead).toEqual(NEAREST_KEYS);
    expect(v.notSlower).toEqual([]);
  });

  it("has a record of the move to the home with no slower strategy, and a longer run for the one with no read", () => {
    const read = (name: string): PairedReport => JSON.parse(readFileSync(new URL(`./data/keyed-time/${name}.json`, import.meta.url), "utf8")) as PairedReport;
    const first = keyedVerdict(read("nearest-1225"));
    const longer = keyedVerdict(read("nearest-1225-traclus-48"));
    expect([first.slower, first.falseBlocks, longer.slower, longer.falseBlocks]).toEqual([[], [], [], []]);
    expect(longer.notSlower).toEqual(first.noRead);
    expect([...first.notSlower, ...longer.notSlower].sort()).toEqual(NEAREST_KEYS);
  });
});
