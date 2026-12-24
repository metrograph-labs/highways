// The record of the study of polygons, holes and ellipses (`docs/research/SHAPES.md`). A change of a route of `corners` or of a pack fails here until the record is written again.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OUTLINE_PACKS, outlinePack, outlineRow, type OutlineRow } from "./outline-rows.ts";

const FILE = new URL("../../../docs/research/true-shape/outlines.json", import.meta.url);

describe("the record true-shape-outlines/1", () => {
  const record = JSON.parse(readFileSync(FILE, "utf8")) as { schema: string; rows: OutlineRow[] };

  it("has a row for each pack and each of the 5 seeds", () => {
    expect(record.schema).toBe("true-shape-outlines/1");
    expect(record.rows.map((r) => `${r.pack}/${r.seed}`)).toEqual(OUTLINE_PACKS.flatMap((p) => [1, 2, 3, 4, 5].map((s) => `${p}/${s}`)));
  });

  // Each pack is a test of its own, because one row routes its pack two times.
  it.each(OUTLINE_PACKS)("holds the row of the current code for seed 1 of the pack %s", (pack) => {
    const row = record.rows.find((r) => r.pack === pack && r.seed === 1)!;
    const now = outlineRow(pack, 1);
    expect([now.moved, now.box.through, now.shape.through, now.box.crossings, now.shape.crossings]).toEqual([row.moved, row.box.through, row.shape.through, row.box.crossings, row.shape.crossings]);
    // The work of the search is a count, so it is exact too.
    expect([now.box.corners, now.shape.corners, now.box.sight, now.shape.sight], "The record is stale. Write it again with: node packages/core/scripts/outline.ts docs/research/true-shape/outlines.json").toEqual([row.box.corners, row.shape.corners, row.box.sight, row.shape.sight]);
    expect(now.shape.ink / row.shape.ink).toBeCloseTo(1, 9);
    expect(now.shape.detour).toBeCloseTo(row.shape.detour, 9);
  });

  it("reads packs with the declared number of nodes and edges", () => {
    expect(OUTLINE_PACKS.map((p) => outlinePack(p, 1)).map((g) => [g.nodes.length, g.edges.length])).toEqual([[144, 198], [144, 198], [144, 198], [96, 160]]);
  });
});
