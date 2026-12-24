// The record of the study of the true shapes (`docs/research/SHAPES.md`). A change of a route of `corners` or of a pack fails here until the record is written again.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { circlePack, shapeRow, type ShapeRow } from "./true-shape-rows.ts";

const FILE = new URL("../../../docs/research/true-shape/record.json", import.meta.url);

describe("the record true-shape/1", () => {
  it("holds the rows of the current code", () => {
    const record = JSON.parse(readFileSync(FILE, "utf8")) as { schema: string; rows: ShapeRow[] };
    expect(record.schema).toBe("true-shape/1");
    expect(record.rows.map((r) => `${r.pack}/${r.seed}`)).toEqual(["loose", "tight"].flatMap((p) => [1, 2, 3, 4, 5].map((s) => `${p}/${s}`)));
    for (const row of [record.rows[0]!, record.rows[5]!]) {
      const now = shapeRow(row.pack, row.seed);
      expect([now.moved, now.box.through, now.disc.through, now.box.crossings, now.disc.crossings]).toEqual([row.moved, row.box.through, row.disc.through, row.box.crossings, row.disc.crossings]);
      // The work of the search is a count, so it is exact too.
      expect([now.box.corners, now.disc.corners, now.box.sight, now.disc.sight], "The record is stale. Write it again with: node packages/core/scripts/true-shape.ts docs/research/true-shape/record.json").toEqual([row.box.corners, row.disc.corners, row.box.sight, row.disc.sight]);
      expect(now.disc.ink / row.disc.ink).toBeCloseTo(1, 9);
      expect(now.disc.detour).toBeCloseTo(row.disc.detour, 9);
    }
  });

  it("reads packs of 144 circles and 198 edges, with no two circles that touch", () => {
    for (const name of ["loose", "tight"] as const) {
      const { nodes, edges } = circlePack(name, 1);
      expect([nodes.length, edges.length]).toEqual([144, 198]);
      const c = nodes.map((n) => ({ x: n.box.x + n.box.w / 2, y: n.box.y + n.box.h / 2, r: n.box.w / 2 }));
      for (let i = 0; i < c.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(c[i]!.x - c[j]!.x, c[i]!.y - c[j]!.y)).toBeGreaterThan(c[i]!.r + c[j]!.r);
    }
  });
});
