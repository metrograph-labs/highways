import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Route } from "../src/model.ts";
import { MEMBER_SETS, RACE, REGENERATE, repeatedCrossings, SCHEMA, sliceRows, type MoveRow, type PartRow } from "./move-others-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/move-others/record.json", import.meta.url), "utf8")) as {
  schema: string;
  boards: number;
  sets: number;
  rows: MoveRow[];
  parts: PartRow[];
  slice: { rows: MoveRow[]; parts: PartRow[] };
};
const row = (router: string): MoveRow => record.rows.find((r) => r.router === router)!;
const part = (router: string): PartRow => record.parts.find((r) => r.router === router)!;

describe("the record move-others/1", () => {
  it("holds a row for each router of the race", () => {
    expect(record.schema).toBe(SCHEMA);
    expect(record.sets).toBe(MEMBER_SETS.length);
    expect(record.rows.map((r) => r.router)).toEqual(RACE.map((r) => r.name));
    expect(record.parts.map((r) => r.router)).toEqual(["shared", "repel", "springs", "nudge"]);
  });

  it("equals a fresh read of two small families", () => {
    expect(sliceRows(), `The record is stale. Write it again with: ${REGENERATE}`).toEqual(record.slice);
  }, 60_000);

  it("holds the claims of the catalog", () => {
    // A router that reads no other route leaves each other route in its place.
    for (const router of ["straight", "plugs"]) expect(row(router)).toMatchObject({ still: 1, others: { mean: 0 } });
    // The routes of the moved box follow it for each router except `repel`.
    expect(record.rows.filter((r) => r.own.mean > 1.2).map((r) => r.router)).toEqual(["repel"]);
    const shared = part("shared");
    // `repel` breaks the shared ink, `springs` breaks the single crossing of a pair, and `nudge` breaks the shared ink.
    expect(part("repel").pairs).toBeLessThan(shared.pairs);
    expect((part("springs").repeats - shared.repeats) / (part("springs").pairs - shared.pairs)).toBeGreaterThan(0.9);
    expect(part("nudge").pairs / shared.pairs).toBeLessThan(1.1);
    for (const router of ["repel", "springs", "nudge"]) expect(part(router).painted, router).toBeGreaterThan(shared.painted);
  });
});

describe("repeatedCrossings", () => {
  const route = (edge: string, ...points: [number, number][]): Route => ({ edge, points: points.map(([x, y]) => ({ x, y })) });

  it("counts the crossings of a pair after the first one", () => {
    const wave = route("w", [0, -5], [10, 5], [20, -5], [30, 5]);
    expect(repeatedCrossings([route("a", [-10, 0], [40, 0]), wave])).toBe(2);
    expect(repeatedCrossings([route("a", [-10, 0], [8, 0]), wave])).toBe(0);
    // Two other routes that cross the wave one time each have no repeat.
    expect(repeatedCrossings([route("a", [5, -9], [5, 9]), route("b", [15, -9], [15, 9]), wave])).toBe(0);
  });
});
