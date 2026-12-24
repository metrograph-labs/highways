import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placementArms, placementRecord, placementRow, predictions, REGENERATE, SIZE, SLICE_SIZE, storedWindow } from "./search-placement-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/search-placement/record.json", import.meta.url), "utf8")) as ReturnType<typeof placementRecord>;
const STALE = `The record search-placement/1 is stale. Write it again with: ${REGENERATE}`;

describe("the record search-placement/1", () => {
  it("equals fresh rows on a small window", () => {
    expect(placementArms(SLICE_SIZE).map(placementRow), STALE).toEqual(record.slice);
  }, 60_000);

  it("holds the answers of its own rows", () => {
    expect(record.boxes).toBe(SIZE);
    expect(record.predictions).toEqual(predictions(record.rows));
    // The answer about the gap was true before the tie rule of the search (ROUTE-TIE). The column with twice the pitch now costs 2.07 times the column.
    expect(record.predictions.map((p) => p.met)).toEqual([true, true, false, true, false]);
  });

  it("changes only the places of the boxes, or only the ends of the edges", () => {
    const stored = storedWindow(SLICE_SIZE);
    for (const { name, graph } of placementArms(SLICE_SIZE)) {
      expect(graph.nodes.map((n) => [n.id, n.box.w, n.box.h]), name).toEqual(stored.nodes.map((n) => [n.id, n.box.w, n.box.h]));
      expect(graph.edges.length, name).toBe(stored.edges.length);
      if (name !== "column-near") expect(graph.edges, name).toEqual(stored.edges);
      expect(graph.edges.every((e) => e.source.node !== e.target.node), name).toBe(true);
    }
  });

  it("reads the stored board as one column at the left wall", () => {
    const all = storedWindow(1000);
    expect(all.nodes.filter((n) => n.box.x === 0)).toHaveLength(977);
  });
});
