// The rules of ROUTER-BUDGET: which routers pass the budget of 5 minutes on 1000 nodes, the label of each cost, and the target of each slow router.
// The test beside this file reads them from the committed record, the page `docs/research/SCALE.md` and the file `docs/ROADMAP.md`.

/** The budget of one route, in milliseconds. */
export const BUDGET_MS = 300_000;

/** The routers of ROUTER-BUDGET: each one took 4 minutes or more for one route of an earlier run. */
export const BUDGET_ROUTERS: readonly string[] = Object.freeze(["growth", "hough", "hub-arcs", "mlseb", "ridges", "search"]);

/** One row of the record: one route in a fresh process. A route that passes the limit has `over` and no time. */
export interface BudgetRow {
  readonly router: string;
  readonly nodes: number;
  readonly over?: boolean;
  readonly capMinutes?: number;
  readonly route?: { readonly cold: number };
}

/** This function reads the rows of a JSON Lines text. */
export function budgetRows(text: string): BudgetRow[] {
  return text
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as BudgetRow);
}

/** This function gives the time of a row in milliseconds. A route that passes the limit gives the limit, thus the least time that it can have. */
export function leastTime(row: BudgetRow): number {
  if (row.route !== undefined) return row.route.cold;
  if (row.over === true && row.capMinutes !== undefined) return row.capMinutes * 60_000;
  return Number.NaN;
}

/** This function names the routers with a route above the budget on boards of `nodes` nodes, in the order of their names. */
export function overBudget(rows: readonly BudgetRow[], nodes: number, budget: number = BUDGET_MS): string[] {
  return [...new Set(rows.filter((r) => r.nodes === nodes && leastTime(r) > budget).map((r) => r.router))].sort();
}

/** This function gives the label of the cost of each router from the profile table of the page: `waste` or `real growth`. */
export function costLabels(page: string): ReadonlyMap<string, string> {
  return new Map([...page.matchAll(/^\| `([\w-]+)` \|[^|\n]+\| (waste|real growth) \|$/gm)].map((m) => [m[1]!, m[2]!]));
}

/** This function gives the target of each router in milliseconds, from the rows `BUDGET-<ROUTER>` of the roadmap. The row states "Target: under <n> s". */
export function budgetTargets(roadmap: string): ReadonlyMap<string, number> {
  return new Map([...roadmap.matchAll(/^\| BUDGET-([A-Z-]+) \|.*?Target: under (\d+) s\b/gm)].map((m) => [m[1]!.toLowerCase(), Number(m[2]) * 1000]));
}
