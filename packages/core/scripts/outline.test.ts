// The record of the study of polygons, holes and ellipses (`docs/research/SHAPES.md`). A change of a route of `corners` or of a pack fails here until the record is written again.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OUTLINE_PACKS, outlinePack, outlineRow, type OutlineRow } from "./outline-rows.ts";

const FILE = new URL("../../../docs/research/true-shape/outlines.json", import.meta.url);

describe("the record true-shape-outlines/1", () => {
  const record = JSON.parse(readFileSync(FILE, "utf8")) as { schema: string; rows: OutlineRow[] };

  it("has each pack with the seeds 1 to 5", () => {
    expect(record.schema).toBe("true-shape-outlines/1");
    expect(record.rows.map((r) => `${r.pack}/${r.seed}`)).toEqual(OUTLINE_PACKS.flatMap((p) => [1, 2, 3, 4, 5].map((s) => `${p}/${s}`)));
  });

  // Each pack has its own test, so the time limit of a test holds for the routes of one pack.
  it.each(OUTLINE_PACKS)("holds the row of the current code for %s", (pack) => {
    const row = record.rows.find((r) => r.pack === pack && r.seed === 1)!;
    const now = outlineRow(row.pack, row.seed);
    expect([now.moved, now.box.through, now.shape.through, now.box.crossings, now.shape.crossings]).toEqual([row.moved, row.box.through, row.shape.through, row.box.crossings, row.shape.crossings]);
    expect(now.shape.ink / row.shape.ink).toBeCloseTo(1, 9);
    expect(now.shape.detour).toBeCloseTo(row.shape.detour, 9);
  });

  it("reads packs with the declared number of nodes and edges", () => {
    expect(OUTLINE_PACKS.map((p) => outlinePack(p, 1)).map((g) => [g.nodes.length, g.edges.length])).toEqual([[144, 198], [144, 198], [144, 198], [96, 160]]);
  });
});
