import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIT_R2, WINDOW_LIMIT, WINDOW_NOTE } from "./work-fit.ts";

const text = readFileSync(new URL("../../../../docs/PROMOTION.md", import.meta.url), "utf8");
const noise = JSON.parse(readFileSync(new URL("../data/gate-noise/work-fit-2026-12-22.json", import.meta.url), "utf8")) as { counts: { runs: number; note: number; fail: number }; largest: number; lowestR2: number };

/** This function gives the cells of each body row of the first table below a heading. */
function rowsBelow(heading: string): string[][] {
  const at = text.indexOf(`\n${heading}\n`);
  expect(at, heading).toBeGreaterThan(-1);
  const lines = text.slice(at).split("\n");
  const start = lines.findIndex((l) => l.startsWith("|"));
  const length = lines.slice(start).findIndex((l) => !l.startsWith("|"));
  return lines.slice(start + 2, start + length).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
}
/** This function gives the names in code font of a cell. */
const names = (cell: string): string[] => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

describe("the origin of each limit in docs/PROMOTION.md (GATE-LIMITS)", () => {
  const origins = rowsBelow("### Where each value comes from");

  it("has one row for each parameter and each setting of the time test", () => {
    const used = new Set(["## The parameters", "### The settings of the time test"].flatMap((h) => rowsBelow(h).flatMap((r) => names(r[0]!))));
    const given = origins.flatMap((r) => names(r[0]!));
    expect(used.size).toBeGreaterThan(14);
    expect(given.toSorted()).toEqual([...used].toSorted());
    for (const [name, origin] of origins) expect(origin, name).not.toBe("");
  });

  it("gives the limits of the search work with the values of the code and of the 38 runs", () => {
    const rows = new Map(rowsBelow("### The limits of the search work").map(([name, value, runs]) => [names(name!)[0]!, { value: Number(value), runs: runs! }]));
    expect(Object.fromEntries([...rows].map(([k, v]) => [k, v.value]))).toEqual({ FIT_R2, WINDOW_NOTE, WINDOW_LIMIT });
    expect(rows.get("FIT_R2")!.runs).toContain(`${noise.lowestR2}`);
    expect(rows.get("WINDOW_NOTE")!.runs).toContain(`${noise.counts.note} of ${noise.counts.runs} runs`);
    expect(rows.get("WINDOW_LIMIT")!.runs).toContain(`${noise.counts.fail} of ${noise.counts.runs} runs`);
    expect(rows.get("WINDOW_LIMIT")!.runs).toContain(`${noise.largest}`);
  });
});
