import { fileURLToPath } from "node:url";
import { parseResponseRecord } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { CARD_DIMENSIONS, firstOption, isSweepRecord, sweepFacts } from "./explorer-data.ts";
import { explorerPage, PAGE_RECORD_LIMIT, pageRecord, sweepFiles } from "./explorer-files.ts";
import { FAMILY_DIMENSION } from "./kpi.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

describe("the committed sweep records", () => {
  // The parser reads each point of each record, so each record gets one parse and one test of its own.
  const files = sweepFiles(root).map((f) => ({ ...f, parsed: parseResponseRecord(f.record) }));

  it("has one record or more", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("gives a record that parseResponseRecord takes, with the categorical dimensions step and strategy: $file", ({ file, record, parsed }) => {
    if (!parsed.ok) {
      expect(parsed.faults, file).toEqual([]);
      return;
    }
    for (const id of CARD_DIMENSIONS) expect(parsed.record.dimensions.find((d) => d.id === id)?.kind, `${file} ${id}`).toBe("categorical");
    expect(isSweepRecord(record), file).toBe(true);
  });

  it("puts each option under a condition on the strategy, and each input dimension under one on the family", () => {
    for (const f of files) {
      const { parsed } = f;
      if (!parsed.ok) continue;
      const own: readonly string[] = [...CARD_DIMENSIONS, FAMILY_DIMENSION];
      const others = parsed.record.dimensions.filter((d) => !own.includes(d.id));
      const inputs = others.filter((d) => d.id.startsWith("input:"));
      const options = others.filter((d) => !d.id.startsWith("input:"));
      for (const d of inputs) expect(d.when?.dimension, `${f.file} ${d.id}`).toBe(FAMILY_DIMENSION);
      expect(options.length, f.file).toBeGreaterThan(0);
      for (const d of options) expect(d.when?.dimension, `${f.file} ${d.id}`).toBe("strategy");
    }
  });

  it("gives the page the newest record with its size", () => {
    const page = explorerPage(root);
    expect(page.facts.faults).toBe(0);
    expect(page.facts.strategies.length).toBeGreaterThan(0);
    expect(page.facts.options).toBeGreaterThan(0);
    expect(page.facts.points).toBeGreaterThan(page.facts.inputs);
    expect(page.others).toHaveLength(files.length - 1);
    expect(firstOption(page.record)).toBeDefined();
  });

  it("has a sweep record of each rule router, and the record of the three solvers of the rule files fits the page", () => {
    const strategies = (record: unknown): readonly string[] => (record as { dimensions: { id: string; levels?: readonly string[] }[] }).dimensions.find((d) => d.id === "strategy")?.levels ?? [];
    const solvers = files.find((f) => f.file === "router-screen-v1-part-4.json")!.record;
    expect(strategies(solvers)).toEqual(["rules", "energy", "xpbd"]);
    expect(pageRecord([{ file: "solvers", record: solvers }, { file: "smallest", record: "" }])?.file).toBe("solvers");
    const swept = new Set(files.flatMap((f) => strategies(f.record)));
    expect(["adam", "annealing", "energy", "image", "reroute", "rules", "stress", "xpbd"].filter((name) => !swept.has(name))).toEqual([]);
  });

  it("keeps the record of the page small", () => {
    expect(JSON.stringify(explorerPage(root).record).length).toBeLessThanOrEqual(PAGE_RECORD_LIMIT);
  });

  it("picks the newest record under the limit, then the smallest record", () => {
    const old = { file: "b.json", record: "xx", date: "2026-01-01" };
    const recent = { file: "a.json", record: "xx", date: "2026-02-01" };
    const large = { file: "c.json", record: "x".repeat(50), date: "2026-03-01" };
    const local = { file: "0.json", record: "xx" };
    expect(pageRecord([old, recent, large], 10)?.file).toBe("a.json");
    expect(pageRecord([old, recent, large], 100)?.file).toBe("c.json");
    expect(pageRecord([old, local, recent], 10)?.file).toBe("0.json");
    expect(pageRecord([large, old], 1)?.file).toBe("b.json");
    expect(pageRecord([])).toBeUndefined();
  });
});

describe("the facts of a sweep record", () => {
  it("gives the faults and no counts for a record that parseResponseRecord refuses", () => {
    const facts = sweepFacts("bad.json", { schema: "response-records/1" }, "2026-11-07");
    expect(facts.faults).toBeGreaterThan(0);
    expect({ points: facts.points, options: facts.options, date: facts.date }).toEqual({ points: 0, options: 0, date: "2026-11-07" });
    expect(isSweepRecord({ schema: "response-records/1" })).toBe(false);
    expect(firstOption("not a record")).toBeUndefined();
  });
});
