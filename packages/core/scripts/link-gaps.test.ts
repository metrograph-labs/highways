import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { census } from "../src/census.test-util.ts";
import type { Level } from "../src/model.ts";
import { hiddenLinks, nearLinks, type LinkGapRow, linkGapRows } from "./link-gaps.ts";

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

  it("counts two links with a shift that no reader sees as near, and two sides of a road as not near", () => {
    const pair = (shift: number): Level => ({ links: [{ source: "p", target: "q", points: [{ x: 0, y: 0 }, { x: 50, y: shift }, { x: 100, y: 0 }] }, { source: "q", target: "p", points: [{ x: 100, y: 0 }, { x: 0, y: 0 }] }] }) as unknown as Level;
    expect(nearLinks(pair(0))).toBe(2);
    expect(hiddenLinks(pair(0.01))).toBe(0);
    expect(nearLinks(pair(0.01))).toBe(2);
    expect(nearLinks(pair(12))).toBe(0);
    expect(nearLinks({ links: pair(0).links.slice(0, 1) } as unknown as Level)).toBe(0);
  });

  it("gives the rows of the record on the first set", () => {
    // The main check reads the two strategies of the keep rule, and the census job reads each strategy.
    const rows = record.filter((r) => r.set === "screen-v1" && census(true, r.strategy === "depths" || r.strategy === "divided"));
    expect(linkGapRows("screen-v1", rows.map((r) => r.strategy))).toEqual(rows);
    expect(rows.length).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it("holds the keep rule of RULE-062 on each set: 80% fewer links lie on the opposite link, and 80% fewer stay in its lane", () => {
    for (const set of ["screen-v1", "screen-v2", "screen-v3"]) {
      const of = (strategy: string): LinkGapRow => record.find((r) => r.set === set && r.strategy === strategy)!;
      expect(of("divided").hidden, set).toBeLessThanOrEqual(0.2 * of("depths").hidden);
      expect(of("divided").near, set).toBeLessThanOrEqual(0.2 * of("depths").near);
      expect(of("divided").links, set).toBe(of("depths").links);
    }
  });
});
