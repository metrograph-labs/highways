import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hookRecord, REGENERATE } from "./outer-hook.ts";

const FILE = new URL("../../../docs/research/outer-hook.json", import.meta.url);

describe("the record of the outer hooks", () => {
  const record = hookRecord();
  const row = (name: string) => record.rows.find((r) => r.router === name)!;

  it("is not stale", () => {
    expect(JSON.parse(JSON.stringify(record)), `Write it again: ${REGENERATE}`).toEqual(JSON.parse(readFileSync(FILE, "utf8")));
  });

  it("gives each hook one cause", () => {
    for (const r of record.rows) {
      expect(Object.values(r.causes).reduce((a, b) => a + b, 0), r.router).toBe(r.hooks);
      expect(Object.values(r.families).reduce((a, b) => a + b, 0), r.router).toBe(r.hooks);
    }
  });

  it("has no hook at a free plug of `corners` with `turnHooks`, and its routes are shorter", () => {
    expect(row("corners").hooks - row("corners").causes.fixed).toBeGreaterThan(0);
    expect(row("corners+turnHooks").causes).toMatchObject({ close: 0, "shared-way": 0, blocked: 0 });
    expect(record.turnedLength.after).toBeLessThan(record.turnedLength.before);
  });
}, 60_000);
