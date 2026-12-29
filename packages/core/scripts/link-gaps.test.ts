import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Level } from "../src/model.ts";
import { hiddenLinks, type LinkGapRow, linkGapRows } from "./link-gaps.ts";

const record = JSON.parse(readFileSync(new URL("./data/link-gaps/record.json", import.meta.url), "utf8")) as LinkGapRow[];

describe("the space between the links of the zoom levels", () => {
  it("counts the two links of opposite directions on one line, and no link on a line of its own", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    const link = (source: string, target: string, points: readonly { x: number; y: number }[]) => ({ source, target, points }) as unknown as Level["links"][number];
    const level = (links: Level["links"]) => ({ links }) as unknown as Level;
    expect(hiddenLinks(level([link("p", "q", [a, b]), link("q", "p", [b, a])]))).toBe(2);
    expect(hiddenLinks(level([link("p", "q", [a, b]), link("q", "p", [{ x: 10, y: 1 }, { x: 0, y: 1 }])]))).toBe(0);
    expect(hiddenLinks(level([link("p", "q", [a, b])]))).toBe(0);
  });

  it("gives the rows of the record on the first set", () => {
    expect(linkGapRows("screen-v1")).toEqual(record.filter((r) => r.set === "screen-v1"));
  }, 60_000);

  it("holds the keep rule of RULE-062 on each set: 80% fewer links lie on the opposite link", () => {
    for (const set of ["screen-v1", "screen-v2", "screen-v3"]) {
      const of = (strategy: string): LinkGapRow => record.find((r) => r.set === set && r.strategy === strategy)!;
      expect(of("divided").hidden, set).toBeLessThanOrEqual(0.2 * of("depths").hidden);
      expect(of("divided").links, set).toBe(of("depths").links);
    }
  });
});
