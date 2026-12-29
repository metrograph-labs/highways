import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STEPS } from "../src/strategies/model.ts";
import { strategyOfKey } from "../src/strategies/opt-in.ts";
import { loadIdeas } from "./ideas.ts";
import { cellFaults, PHYSICAL_FITS, PHYSICAL_METHODS, PHYSICAL_RECORD_URL, physicalCells, physicalRecord } from "./physical-fits.ts";
import { strategyIdeas } from "./strategy-ideas.ts";

const VERDICTS = new URL("../../../docs/research/verdicts/", import.meta.url);
const CATALOG = readFileSync(new URL("../../../docs/research/CATALOG.md", import.meta.url), "utf8");

/**
 * This function gives the keys of the strategies with a row in a verdict snapshot of the folders `dirs`.
 * A room operator runs in a screen as the whole strategy `room-<name>`, so its snapshot has the guards of the step `room`.
 */
function keysIn(dirs: readonly string[]): Set<string> {
  return new Set(
    dirs.flatMap((dir) =>
      readdirSync(new URL(dir, VERDICTS))
        .filter((f) => f.startsWith("screen-") && f.endsWith(".json"))
        .flatMap((f) => {
          const s = JSON.parse(readFileSync(new URL(dir + f, VERDICTS), "utf8")) as { step: string; guards?: string; rows: readonly { strategy: string }[] };
          return s.rows.map((r) => (s.guards === "room" ? `room/${r.strategy.replace(/^room-/, "")}` : `${s.step}/${r.strategy}`));
        }),
    ),
  );
}
const inSnapshot = keysIn(["", "opt-in/"]);
const inLocal = keysIn(["local/"]);
const ideas = new Map(loadIdeas().map((r) => [r.id, r] as const));
const operators = STEPS.flatMap((step) => PHYSICAL_FITS[step].operators.map((o) => ({ key: `${step}/${o.name}`, step, ...o })));

describe("the physical methods at each step (D23-PHYSICAL)", () => {
  it("has an operator or a reason in each cell of the steps and the methods", () => {
    expect(Object.keys(PHYSICAL_FITS).sort()).toEqual([...STEPS].sort());
    expect(physicalCells()).toHaveLength(STEPS.length * PHYSICAL_METHODS.length);
    expect(cellFaults(physicalCells())).toEqual([]);
    // Each step has a method that fits it, so no step has only reasons.
    expect(STEPS.filter((s) => PHYSICAL_FITS[s].operators.length === 0)).toEqual([]);
    expect(operators.filter((o) => o.methods.length === 0).map((o) => o.key)).toEqual([]);
  });

  it("finds a cell with no operator and no reason, a short reason, and a cell with the two", () => {
    const operator = { name: "a", methods: ["nudge"], forces: "", verdict: "waits" } as const;
    const long = "x".repeat(81);
    const reasons = { multilevel: long, skeleton: long, repulsion: long, springs: "It does not fit.", nudge: long };
    expect(cellFaults(physicalCells({ plugs: { operators: [operator], reasons } }))).toEqual([
      "plugs and springs: the reason is too short.",
      "plugs and divided: the cell has no operator and no reason.",
      "plugs and nudge: the cell has an operator and a reason.",
    ]);
  });

  it("has the counts of the table in its record, which kpi.json reads", () => {
    // Start `node scripts/physical-fits.ts` after a change of the table.
    expect(JSON.parse(readFileSync(PHYSICAL_RECORD_URL, "utf8"))).toEqual(physicalRecord());
  });

  it("names registered operators only", () => {
    expect(operators.filter((o) => !strategyOfKey(o.key).ok).map((o) => o.key)).toEqual([]);
    expect(new Set(operators.map((o) => o.key)).size).toBe(operators.length);
  });

  it.each(operators)("finds the verdict of $key at the place $verdict", ({ key, name, verdict }) => {
    const found = strategyOfKey(key);
    if (!found.ok) throw new Error(found.reason);
    const runs = strategyIdeas([found.strategy]).flatMap((s) => s.ideas).filter((id) => (ideas.get(id)?.["result"] as { run?: string } | undefined)?.run !== undefined);
    const place = inSnapshot.has(key) ? "snapshot" : runs.length > 0 ? "run" : inLocal.has(key) ? "local" : verdict === "section" ? "section" : "waits";
    // An operator that gets a verdict leaves the place `waits`, so the table stays current.
    expect(place).toBe(verdict);
    if (verdict === "section") expect(CATALOG).toMatch(new RegExp(`^#+ The physical routers[^]*?\`${name}\``, "m"));
  });
});
