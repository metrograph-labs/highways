// The study of the hub test (`docs/research/HUB-TEST.md`): `node packages/core/scripts/hub-test.ts [<out file>]`.
// It routes the boards of the study with `sections` and `sections-tree`, with `hubTest` at `line` and at `direct`. It prints a table, and it writes the rows to the file.
// It measures no time.
import { writeFileSync } from "node:fs";
import { HUB_BOARDS, HUB_ROUTERS, hubRow, type HubRead, type HubRouter, type HubRow } from "./hub-test-rows.ts";

const rows: HubRow[] = HUB_BOARDS.flatMap((board) => (Object.keys(HUB_ROUTERS) as HubRouter[]).map((router) => hubRow(board, router)));

const groups = new Map<string, HubRow[]>();
for (const row of rows) {
  const key = `${row.router} | ${row.board.split("/")[0]!}`;
  groups.set(key, [...(groups.get(key) ?? []), row]);
}
const total = (list: readonly HubRow[], get: (r: HubRow) => number): number => list.reduce((sum, r) => sum + get(r), 0);
console.log("| Router | Boards | Edges | Direct way over the limit | Direct way out and back | Hub routes | Shared ways | Edges on them | Ink ratio | Detour, mean | Crossings | `through` |");
console.log("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const [key, list] of groups) {
  const pair = (k: keyof HubRead, digits = 0, part = 1): string => (["line", "direct"] as const).map((arm) => (total(list, (r) => r[arm][k]) / part).toFixed(digits)).join(" → ");
  const ink = total(list, (r) => r.direct.ink) / total(list, (r) => r.line.ink);
  console.log(
    `| ${key} | ${total(list, (r) => r.edges)} | ${total(list, (r) => r.directTooLong)} | ${total(list, (r) => r.directBack)} | ${pair("hubRoutes")} | ${pair("ways")} | ${pair("onWays")} | ${ink.toFixed(3)} | ${pair("detour", 2, list.length)} | ${pair("crossings")} | ${pair("through")} |`,
  );
}
const out = process.argv[2];
if (out !== undefined) writeFileSync(out, `${JSON.stringify({ schema: "hub-test/1", rows }, null, 1)}\n`);
