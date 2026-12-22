import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IMAGE_SETTINGS, imageRows, type ImageRow } from "./image-read.ts";

const record = JSON.parse(readFileSync(new URL("./data/image-read/record.json", import.meta.url), "utf8")) as { readonly schema: string; readonly rows: readonly ImageRow[] };

describe("the record image-read/1", () => {
  it("equals fresh rows on two families", () => {
    const part = new Set(["hub-chain", "two-hubs"]);
    expect(imageRows((f) => part.has(f)), "Start `node packages/core/scripts/image-read.ts packages/core/scripts/data/image-read/record.json`.").toEqual(record.rows.filter((r) => part.has(r.family)));
  }, 120_000);

  it("has each family and each setting, with no added break of a hard rule and no larger loss", () => {
    expect(record.schema).toBe("image-read/1");
    expect(record.rows).toHaveLength(15 * Object.keys(IMAGE_SETTINGS).length);
    for (const r of record.rows) {
      const name = `${r.family} ${r.setting}`;
      expect(r.addedBreaks, name).toBeLessThanOrEqual(0);
      expect(r.loss, name).toBeLessThanOrEqual(1);
      expect(r.crossings, name).toBeLessThanOrEqual(1);
    }
  });
});
