// The proven bounds of the regions of the atlas: `node scripts/atlas-bounds.ts [--sets <a,b>] [--steps <a,b>] [--families <a,b>] [--out <file.json>]`.
// A region is one family of one guard measure of one step of one screen set. The verdict snapshots give each leader as a difference against the base of its step.
// The script reads the mean of the base from the kept records of the same snapshot. It also writes a bound that no routing can pass.
// It routes only `corners`, for the bound of the stretch.
// The site adds the difference of the leader to the mean of the base. Then it knows the gap from the leader to the bound.
// The default output is `docs/research/atlas/bounds.json`, the record that the site reads. The README of that folder tells the proof of each bound.
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mean } from "@mark1russell7/rigor-statistics";
import { polylineLength, type Box } from "../src/geom.ts";
import { nodeIndex, type Graph, type Route } from "../src/model.ts";
import { quantile } from "../src/bench/measures/stats.ts";
import { parseLines, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { inputGraph, SCREEN_SETS, type LayoutInput } from "../src/bench/screen/index.ts";
import { asRouter, getStrategy } from "../src/strategies/model.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { setInputs } from "./corpus-files.ts";
import { familyOfRecord, GUARDS, recordsText, STEP_BASE, VERDICT_STEPS, type StoredSnapshot } from "./screen-verdict.ts";
import { recordsName } from "./verdict-records.ts";

/** The format of the record of the bounds. */
export const ATLAS_BOUNDS_FORMAT = "atlas-bounds/1";

/** The sets that have verdict snapshots, thus regions in the atlas. */
export const ATLAS_SETS: readonly string[] = ["screen-v1", "screen-v2", "screen-v3"];

/** One row of the record: the mean of the base on one family of boards, and the bound of each routing. */
export interface BoundRow {
  readonly set: string;
  readonly step: string;
  readonly base: string;
  readonly guard: string;
  readonly measure: string;
  readonly family: string;
  /** The count of the boards of the family with a value. */
  readonly n: number;
  /** The mean of the base over the boards. */
  readonly mean: number;
  /** The proven bound of the mean over the same boards: a lower limit when lower is better, else an upper limit. */
  readonly bound: number;
}

/** The bound of one measure that holds on each board, because of its definition. */
export interface FixedBound {
  readonly bound: number;
  readonly why: string;
}

/** The measures with one bound for each board. The measure `route.bundle.stretch.q95` has its own bound on each board (`stretchBound`). */
export const FIXED_BOUNDS: Readonly<Record<string, FixedBound>> = {
  "route.crossings": { bound: 0, why: "A count is 0 or more." },
  "route.turn.mean": { bound: 0, why: "A sum of absolute angles is 0 or more." },
  "route.detour.q95": { bound: 1, why: "A route is not shorter than the straight line between its two ends." },
  "route.plug-spacing.min": { bound: 1, why: "The measure limits the spacing of each side to 1." },
  "route.bundle.ink-saved": { bound: 1, why: "The drawn ink is not below 0. A tighter limit has no proof, because a longer route also saves more ink." },
  "route.bundle.merge-angle.max": { bound: 0, why: "A turn is 0 degrees or more." },
};

/** The reason of the bound of the stretch. */
export const STRETCH_WHY = "A route is not shorter than the distance between its two boxes. The bound is the same quantile over these distances and the routes of `corners`.";

/** This function gives the distance between two boxes. Boxes that touch or overlap have the distance 0. */
export function boxGap(a: Box, b: Box): number {
  const x = Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w);
  const y = Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h);
  return Math.hypot(x, y);
}

/**
 * This function gives the bound of the measure `route.bundle.stretch.q95` on one board.
 * The measure divides the length of each route by the length of the route of `corners` on the same edge, and takes the 0.95 quantile.
 * A route starts and ends on its two boxes, so its length is at least the distance between them. Each ratio has this limit, thus also the quantile.
 * The edges are the edges of `bundleStretch`: a route of `corners` longer than 1 unit.
 */
export function stretchBound(graph: Graph, corners: readonly Route[]): number {
  const byId = nodeIndex(graph);
  const edges = new Map(graph.edges.map((e) => [e.id, e]));
  const ratios: number[] = [];
  for (const r of corners) {
    const length = polylineLength(r.points);
    const e = edges.get(r.edge);
    const s = e && byId.get(e.source.node);
    const t = e && byId.get(e.target.node);
    if (length <= 1 || !s || !t) continue;
    ratios.push(boxGap(s.box, t.box) / length);
  }
  return ratios.length === 0 ? 1 : quantile(ratios, 0.95);
}

/** This function gives the mean with 9 digits, so the last bits of a sum do not change the record. */
const mean9 = (values: readonly number[]): number => Number(mean(values).toPrecision(9));

/** What `boundRows` reads: a set, its steps and its families. */
export interface BoundOptions {
  readonly steps?: readonly string[];
  readonly families?: readonly string[];
  /** The source of the records of the base. The default is the kept records of the committed snapshot. */
  readonly records?: (set: string, step: string) => readonly LayoutRecord[];
}

const VERDICTS = fileURLToPath(new URL("../../../docs/research/verdicts/", import.meta.url));

/**
 * This function gives the kept records of the committed snapshot of one set and step.
 * The snapshot holds the difference of each strategy against the base. So the mean of the base must come from the same run.
 */
export function keptRecords(set: string, step: string): LayoutRecord[] {
  const snapshot = JSON.parse(readFileSync(`${VERDICTS}${set}-${step}.json`, "utf8")) as StoredSnapshot;
  return parseLines<LayoutRecord>(recordsText(`${VERDICTS}records/${recordsName(snapshot)}`));
}

/**
 * This function gives the rows of one set: for each step, guard measure and family, the mean of the base and the bound.
 * The mean comes from the kept records of the snapshot. The function routes only `corners`, for the bound of the stretch.
 */
export function boundRows(setId: string, options: BoundOptions = {}): BoundRow[] {
  const set = SCREEN_SETS[setId];
  if (set === undefined) throw new Error(`There is no screen set "${setId}".`);
  const inputs = setInputs(set).filter((i) => options.families?.includes(i.family) ?? true);
  const stretch = new Map<string, number>();
  const stretchOf = (input: LayoutInput): number => {
    const known = stretch.get(input.id);
    if (known !== undefined) return known;
    const graph = inputGraph(input);
    const found = stretchBound(graph, asRouter(getStrategy(STRATEGIES, "router", "corners")).route(graph).routes);
    stretch.set(input.id, found);
    return found;
  };
  const byId = new Map(inputs.map((i) => [i.id, i]));
  const rows: BoundRow[] = [];
  for (const step of options.steps ?? VERDICT_STEPS) {
    const base = STEP_BASE[step];
    const guards = GUARDS[step];
    if (base === undefined || guards === undefined) throw new Error(`The step "${step}" has no base or no guard measures.`);
    const mine = (options.records ?? keptRecords)(setId, step).filter((r) => r.strategy === base && r.skipped === undefined && byId.has(r.input));
    for (const family of [...new Set(mine.map(familyOfRecord))].sort()) {
      const of = mine.filter((r) => familyOfRecord(r) === family);
      for (const { id, name } of guards) {
        const read = of.filter((r) => r.measures[name] !== undefined);
        if (read.length === 0) continue;
        const bound = FIXED_BOUNDS[name]?.bound ?? (name === "route.bundle.stretch.q95" ? mean9(read.map((r) => stretchOf(byId.get(r.input)!))) : undefined);
        if (bound === undefined) throw new Error(`The measure ${name} has no bound.`);
        rows.push({ set: setId, step, base, guard: id, measure: name, family, n: read.length, mean: mean9(read.map((r) => r.measures[name]!)), bound });
      }
    }
  }
  return rows;
}

/** This function gives the text of the record: one row on each line, so a diff shows each change of a bound. */
export function boundsText(rows: readonly BoundRow[]): string {
  const why = { ...Object.fromEntries(Object.entries(FIXED_BOUNDS).map(([name, b]) => [name, b.why])), "route.bundle.stretch.q95": STRETCH_WHY };
  return `{\n  "format": ${JSON.stringify(ATLAS_BOUNDS_FORMAT)},\n  "why": ${JSON.stringify(why, null, 2).replaceAll("\n", "\n  ")},\n  "rows": [\n${rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n")}\n  ]\n}\n`;
}

const isMain = process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const list = (name: string): string[] | undefined => opt(name)?.split(",");
  const steps = list("--steps");
  const families = list("--families");
  const rows = (list("--sets") ?? ATLAS_SETS).flatMap((set) => boundRows(set, { ...(steps ? { steps } : {}), ...(families ? { families } : {}) }));
  const out = opt("--out") ?? fileURLToPath(new URL("../../../docs/research/atlas/bounds.json", import.meta.url));
  writeFileSync(out, boundsText(rows));
  console.log(`${rows.length} rows in ${out}`);
}
