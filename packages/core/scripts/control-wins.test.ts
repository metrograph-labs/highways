import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROUTERS } from "../src/routers/index.ts";
import { CONTROL_PARTNERS, CONTROLS, controlWins, measureRows, readBoards, readsWorse, SLICE, THROUGH_PARTNERS, type MeasureRow, type winsRecord } from "./control-wins-rows.ts";

const saved = JSON.parse(readFileSync(new URL("./data/control-wins/record.json", import.meta.url), "utf8")) as ReturnType<typeof winsRecord>;
const byName = new Map<string, MeasureRow>(saved.rows.map((r) => [r.name, r]));

describe("the record control-wins/1", () => {
  it("holds fresh values for its part of the boards", () => {
    expect(saved.slice, `The record is stale. Write it again with: ${saved.regenerate}`).toEqual(measureRows(readBoards(SLICE.families, SLICE.seeds)));
  }, 30_000);

  it("gives each measure that a control wins a partner that the control loses", () => {
    for (const control of CONTROLS) {
      for (const row of saved.rows.filter((r) => controlWins(r, control))) {
        const partner = CONTROL_PARTNERS[control][row.name];
        expect(partner, `${control} wins ${row.name} and has no partner`).toBeDefined();
        expect(readsWorse(byName.get(partner!)!, control), `${control} wins ${row.name} and does not lose ${partner}`).toBe(true);
      }
    }
  });

  it("names no partner for a measure that the control does not win", () => {
    for (const control of ["straight"] as const) {
      for (const name of Object.keys(CONTROL_PARTNERS[control])) expect(controlWins(byName.get(name)!, control), `${control} on ${name}`).toBe(true);
    }
    const shared = Object.keys(CONTROL_PARTNERS["one-trunk"]);
    for (const name of shared) expect(controlWins(byName.get(name)!, "one-trunk"), `one-trunk on ${name}`).toBe(true);
  });

  // On `nested`, a box can hold other boxes, and the ends of a link can lie in a box. There a walker has no free side to follow, so its count is not 0.
  it("gives a walker 0 on route.through off the family `nested`, and it loses a partner of that measure to corners on the whole read", () => {
    for (const walker of ["border-walk", "border-walk-short"]) {
      const bought = Object.entries(saved.throughByFamily).filter(([, routers]) => routers[walker]! > 0);
      expect(bought, walker).toEqual([["nested", expect.objectContaining({ [walker]: 21 })]]);
      expect(THROUGH_PARTNERS.some((name) => readsWorse(byName.get(name)!, walker)), `${walker} loses no partner`).toBe(true);
      expect(readsWorse(byName.get("route.clearance.tight")!, walker), walker).toBe(true);
    }
  });

  it("keeps the new controls out of the default routers", () => {
    const names = ROUTERS.map((r) => r.name);
    for (const control of ["one-trunk", "perimeter", "border-walk", "border-walk-short"]) expect(names).not.toContain(control);
  });
});
