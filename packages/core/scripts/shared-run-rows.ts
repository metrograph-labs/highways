// The effect of the rule of a shared run on R1: `node scripts/shared-run-rows.ts --sets <sets> --out <file>`. Its result is `docs/research/shared-run.json`.
// Each built-in router and each highway strategy routes each board of the sets. The script counts the crossings by the sign of each end and by the rule.
// Then it puts the new counts in the kept records of the verdict snapshots, and it names each label of R1 that moves.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { highwayRouters } from "../src/bench/compare.ts";
import { drawnSegments } from "../src/bench/measures/routes.ts";
import { countCrossings } from "../src/bench/quality.ts";
import { inputGraph, parseLines, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { SCREEN_SETS, screenInputs } from "../src/bench/screen/set.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { asRouter, listStrategies } from "../src/strategies/model.ts";
import { checkRows, recordsText, snapshotRows, type StoredSnapshot } from "./screen-verdict.ts";
import { recordsName } from "./verdict-records.ts";

/** The routers that read a clock, so two routes of one board can differ. */
const CLOCK = ["search", "portfolio"];

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const sets = (opt("--sets") ?? "exact-v1").split(",");
const out = opt("--out");
const routers = { router: listStrategies(STRATEGIES, "router"), highway: highwayRouters(STRATEGIES) };
const verdicts = fileURLToPath(new URL("../../../docs/research/verdicts/", import.meta.url));

const cases: { board: string; step: string; strategy: string; sign: number; rule: number }[] = [];
const totals = sets.map((set) => {
  let [runs, bySign, byRule] = [0, 0, 0];
  for (const input of screenInputs(SCREEN_SETS[set]!)) {
    const graph = inputGraph(input);
    for (const [step, list] of Object.entries(routers)) {
      for (const strategy of list) {
        if (CLOCK.includes(strategy.name) || (strategy.maxNodes !== undefined && graph.nodes.length > strategy.maxNodes)) continue;
        const { routes } = asRouter(strategy).route(graph);
        const segs = drawnSegments(routes);
        const [[sign], [rule]] = [countCrossings(segs), countCrossings(segs, { routes })];
        runs++;
        bySign += sign;
        byRule += rule;
        if (sign !== rule) cases.push({ board: input.id, step, strategy: strategy.name, sign, rule });
      }
    }
  }
  return { set, runs, changed: cases.filter((c) => c.board.startsWith(`${set}/`)).length, bySign, byRule };
});

/** This function gives the labels of R1 that move in a snapshot, with the new counts in its kept records. A record of another core with another count keeps its count. */
function movedLabels(set: string, step: string): { snapshot: string; replaced: number; moved: readonly string[] } | undefined {
  const file = `${verdicts}${set}-${step}.json`;
  if (!existsSync(file)) return undefined;
  const snapshot = JSON.parse(readFileSync(file, "utf8")) as StoredSnapshot;
  const change = new Map(cases.map((c) => [`${c.step} ${c.strategy} ${c.board}`, c]));
  let replaced = 0;
  const records = parseLines<LayoutRecord>(recordsText(`${verdicts}records/${recordsName(snapshot)}`)).map((r) => {
    const c = change.get(`${r.step} ${r.strategy} ${r.input}`);
    if (c === undefined || r.measures["route.crossings"] !== c.sign) return r;
    replaced++;
    return { ...r, measures: { ...r.measures, "route.crossings": c.rule } };
  });
  return { snapshot: `${set}-${step}.json`, replaced, moved: checkRows(snapshot.rows, snapshotRows(records, snapshot)).moved };
}

const labels = sets.flatMap((set) => Object.keys(routers).map((step) => movedLabels(set, step))).filter((l) => l !== undefined);
// The board that gave the rule. The routes e3 and e7 of `ridges` share a run there. The first census read 12 crossings, and the drawing has 13.
const named = { board: "exact-v1/clustered/s4", strategy: "ridges", edges: ["e3", "e7"], reported: 12, true: 13 };
// One line of `cases` is the board, the step, the strategy, the count by the sign and the count by the rule.
const head = JSON.stringify({ schema: "shared-run/1", named, totals, labels }, null, 2).replace(/\n}$/, ",");
const lines = cases.map((c) => `    ${JSON.stringify([c.board, c.step, c.strategy, c.sign, c.rule])}`).join(",\n");
if (out !== undefined) writeFileSync(out, `${head}\n  "cases": [\n${lines}\n  ]\n}\n`);
console.log(JSON.stringify({ totals, labels, cases: cases.length }, null, 2));
