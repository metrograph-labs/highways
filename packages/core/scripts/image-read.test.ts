import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { census } from "../src/census.test-util.ts";
import { ENERGY_SETTINGS, IMAGE_SETTINGS, imageRows, type ImageRow } from "./image-read.ts";

const record = JSON.parse(readFileSync(new URL("./data/image-read/record.json", import.meta.url), "utf8")) as { readonly schema: string; readonly rows: readonly ImageRow[] };

describe("the record image-read/1", () => {
  it("equals fresh rows on the smallest families", () => {
    // Each setting moves a route on each of the 5 boards of the smallest family, so the part reads each solver at work.
    const small = ["tiny-uniform"];
    expect(record.rows.filter((r) => small.includes(r.family)).every((r) => r.changed === r.boards && r.loss < 1)).toBe(true);
    const part = new Set(census([...small, "pipeline", "hub-chain", "two-hubs"], small));
    expect(imageRows((f) => part.has(f)), "Start `node packages/core/scripts/image-read.ts packages/core/scripts/data/image-read/record.json`.").toEqual(record.rows.filter((r) => part.has(r.family)));
  }, 120_000);

  it("shows that the ink loss of `energy` works: with it, the ink falls more than without it on most families", () => {
    const of = (setting: string): Map<string, ImageRow> => new Map(record.rows.filter((r) => r.setting === setting).map((r) => [r.family, r]));
    const wins = (setting: string, key: "density" | "clutter" | "worst"): number => {
      const plain = of("energy");
      return [...of(setting)].filter(([family, r]) => r[key] < plain.get(family)![key]).length;
    };
    expect(wins("energy-ink", "density")).toBeGreaterThanOrEqual(12);
    expect(wins("energy-clutter", "clutter")).toBeGreaterThanOrEqual(12);
    expect(wins("energy-zoom", "worst")).toBeGreaterThanOrEqual(12);
  });

  it("has each family and each setting, with no added break of a hard rule and no larger loss of `image`", () => {
    expect(record.schema).toBe("image-read/1");
    expect(record.rows).toHaveLength(15 * (Object.keys(IMAGE_SETTINGS).length + Object.keys(ENERGY_SETTINGS).length));
    for (const r of record.rows) {
      const name = `${r.family} ${r.setting}`;
      expect(r.addedBreaks, name).toBeLessThanOrEqual(0);
      // The router `image` keeps the first routes when its loss does not fall. The router `energy` has other rules beside the loss, so it has no such limit.
      if (r.setting in IMAGE_SETTINGS) expect(r.loss, name).toBeLessThanOrEqual(1);
      expect(r.crossings, name).toBeLessThanOrEqual(1);
    }
  });
});
