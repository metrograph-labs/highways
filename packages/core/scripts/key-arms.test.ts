// The record of the read of the key of the edges (`docs/research/KEY-ARMS.md`). A change of a route of `shared` or `trunks` on these boards fails here until the record is written again.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { census } from "../src/census.test-util.ts";
import { keyArmRows, KEY_ARMS, KEY_ROUTERS, type KeyArmRow } from "./key-arms-rows.ts";

const root = new URL("../../../", import.meta.url);
const record = JSON.parse(readFileSync(new URL("docs/research/key-split/arms.json", root), "utf8")) as { schema: string; rows: KeyArmRow[] };

describe("the record key-arms/1", () => {
  it("has one row for each arm and each router, over the 150 boards", () => {
    expect(record.schema).toBe("key-arms/1");
    expect(record.rows.map((r) => `${r.arm} ${r.router}`)).toEqual(KEY_ARMS.flatMap((a) => KEY_ROUTERS.map((r) => `${a} ${r}`)));
    for (const r of record.rows) expect(r.ways.of, `${r.arm} ${r.router}`).toBe(150);
  });

  it("has no way and no verdict without a key", () => {
    for (const r of record.rows.filter((x) => x.arm === "none")) {
      expect([r.ways.ways, ...new Set(r.guards.map((g) => g.label))], r.router).toEqual([0, "no verdict"]);
    }
  });

  it("holds the shared ways of the current code on two small families", () => {
    const families = census(["tiny-uniform", "bipartite"], ["tiny-uniform"]);
    for (const arm of KEY_ARMS) {
      for (const now of keyArmRows(arm, families)) {
        const row = record.rows.find((r) => r.arm === arm && r.router === now.router)!;
        const kept = Object.fromEntries(Object.entries(row.ways.families).filter(([name]) => families.includes(name.split(".key-")[0]!)));
        expect(now.ways.families, `${arm} ${now.router}`).toEqual(kept);
      }
    }
  }, 120_000);
});
