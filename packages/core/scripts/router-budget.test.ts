import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUDGET_MS, BUDGET_ROUTERS, budgetRows, budgetTargets, costLabels, leastTime, overBudget } from "./router-budget-rows.ts";

const read = (path: string): string => readFileSync(new URL(`../../../docs/${path}`, import.meta.url), "utf8");
const rows = budgetRows(read("research/budget/2026-11-06/rows.jsonl"));
const labels = costLabels(read("research/SCALE.md"));
const targets = budgetTargets(read("ROADMAP.md"));

describe("the budget of each router (ROUTER-BUDGET)", () => {
  it("has a time of each router at each size, or the limit that the route passed", () => {
    for (const router of BUDGET_ROUTERS) {
      for (const nodes of [125, 250, 500, 1000, 2000]) {
        const times = rows.filter((r) => r.router === router && r.nodes === nodes).map(leastTime);
        expect(times.length, `${router} at ${nodes}`).toBeGreaterThanOrEqual(4);
        expect(times.every((t) => t > 0), `${router} at ${nodes}`).toBe(true);
      }
    }
  });

  it("labels the cost of each router as waste or as real growth", () => {
    expect([...labels.keys()].sort()).toEqual([...BUDGET_ROUTERS]);
    expect([...labels].filter(([, label]) => label === "real growth").map(([router]) => router)).toEqual(["mlseb"]);
  });

  it("gives each router above 5 minutes on 1000 nodes a roadmap row with a target time", () => {
    const slow = overBudget(rows, 1000);
    expect(slow).toEqual(["growth", "ridges", "search"]);
    expect(slow.filter((r) => !targets.has(r))).toEqual([]);
    for (const [router, target] of targets) expect(target, router).toBeLessThanOrEqual(BUDGET_MS);
  });

  it("finds a slow router with no row", () => {
    const more = [...rows, { router: "mlseb", nodes: 1000, over: true, capMinutes: 10 }];
    expect(overBudget(more, 1000).filter((r) => !targets.has(r))).toEqual(["mlseb"]);
    expect(leastTime({ router: "mlseb", nodes: 1000 })).toBeNaN();
  });
});
