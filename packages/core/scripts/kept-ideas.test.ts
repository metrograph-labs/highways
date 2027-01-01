import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { formatKeptIdeas, KEPT_BOARDS, KEPT_IDEAS, keptIdeaRows, type KeptRow, MEASURES, verdictOf } from "./kept-ideas.ts";

interface IdeaRecord {
  readonly id: string;
  readonly wave: number;
  readonly stage: string;
}

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");
const catalog = JSON.parse(read("../../../docs/research/ideas/index.json")) as { readonly records: readonly IdeaRecord[] };

describe("the rows of the kept ideas of wave 1 in the benchmark", () => {
  let rows: readonly KeptRow[] = [];
  beforeAll(() => {
    rows = keptIdeaRows();
  }, 120_000);

  it("has one arm for each idea of wave 1 that the catalog keeps, and no other arm", () => {
    const kept = catalog.records.filter((r) => r.wave === 1 && r.stage === "kept").map((r) => r.id);
    expect(kept.length).toBeGreaterThan(0);
    expect(KEPT_IDEAS.map((k) => k.id).sort()).toEqual(kept.sort());
  });

  it("gives each idea a row on each board, with a value of its keep measure", () => {
    const table = formatKeptIdeas(rows).split("\n");
    expect(table).toHaveLength(2 + KEPT_IDEAS.length * KEPT_BOARDS.length);
    for (const { id, keep } of KEPT_IDEAS)
      for (const { name } of KEPT_BOARDS) {
        expect(table.filter((line) => line.startsWith(`| ${id} | ${name} |`)), `${id} on ${name}`).toHaveLength(1);
        const row = rows.find((r) => r.idea === id && r.fixture === name)!;
        expect(Number.isFinite(row.values.base[keep]) && Number.isFinite(row.values.arm[keep]), `${id} on ${name}: ${MEASURES[keep].label}`).toBe(true);
      }
  });

  it("keeps the gain of each idea: its keep measure is better on at least one board", () => {
    for (const { id, keep } of KEPT_IDEAS) {
      const verdicts = rows.filter((r) => r.idea === id).map((r) => `${r.fixture} ${verdictOf(r)}`);
      expect(verdicts.filter((v) => v.endsWith(" 1")).length, `${id}, ${MEASURES[keep].label}: ${verdicts.join(", ")}`).toBeGreaterThan(0);
    }
  });

  it("is a side table of the benchmark, so the nightly run prints it", () => {
    const script = read("./bench.ts");
    expect(script.slice(script.indexOf("function sideTables()"))).toContain("show(formatKeptIdeas(keptIdeaRows()));");
  });
});
