/**
 * This script writes the record `variant-gate/1`. The module `variants-rows.ts` makes the rows and tells what they hold.
 * The first argument is the out file. The record holds no time, so a local run gives the same record as a run in CI.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_V1, screenInputs } from "../src/bench/screen/set.ts";
import { KEYED_STRATEGIES } from "../src/strategies/index.ts";
import { listStrategies, type AnyStrategy } from "../src/strategies/model.ts";
import { GATE_STEPS, gateRecord, type GateBoard } from "./variants-rows.ts";

const OUT = process.argv[2] ?? "out/variants.json";
const boards: GateBoard[] = screenInputs(SCREEN_V1).map((input) => ({ id: input.id, graph: inputGraph(input) }));
const strategies = GATE_STEPS.flatMap((step) => listStrategies(KEYED_STRATEGIES, step) as readonly AnyStrategy[]);
const { rows, ...head } = gateRecord(strategies, boards, GATE_STEPS, (line) => console.log(line));
mkdirSync(dirname(OUT), { recursive: true });
const lines = rows.map((r) => `  ${JSON.stringify(r)}`).join(",\n");
writeFileSync(OUT, `${JSON.stringify(head, null, 1).slice(0, -2)},\n "rows": [\n${lines}\n ]\n}\n`);
console.log(JSON.stringify(head.total));
