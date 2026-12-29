/**
 * This script writes the record `image-read/1` from the boards of `screen-v3`.
 * The record tells what the router `image` does to the routes of `shared`. It has the same read for the router `energy` with an image loss.
 * It reads counts only and no time, so each computer gives the same record. A screen in CI gives the verdict.
 * Usage: `node packages/core/scripts/image-read.ts <out.json>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { median } from "@mark1russell7/rigor-statistics";
import { checkProperties } from "../src/bench/properties.ts";
import { measureQuality } from "../src/bench/quality.ts";
import { outerGraph, type Graph, type Result } from "../src/model.ts";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_SETS } from "../src/bench/screen/index.ts";
import { ENERGY_DEFAULTS, energyRoutes, energyRules, type EnergyOptions } from "../src/routers/energy/index.ts";
import { IMAGE_LOSS_DEFAULTS, imageBounds, imageLoss, imageRoutes, type ImageLossOptions } from "../src/routers/image/index.ts";
import { freeVariables } from "../src/routers/rules/solver.ts";
import { sharedRouter } from "../src/routers/shared.ts";
import { byCollection } from "../src/routers/trunks.ts";
import { setInputs } from "./corpus-files.ts";

/** The settings of the read, one for each rule. `clutter-4` takes a right angle as order. */
export const IMAGE_SETTINGS: Readonly<Record<string, Partial<ImageLossOptions>>> = {
  ink: {},
  clutter: { density: 0, clutter: 1 },
  "clutter-4": { density: 0, clutter: 1, symmetry: 4 },
  zoom: { levels: 3 },
};

/** The settings of the router `energy` of the same read. The first one has no image loss, so it shows what the other rules of `energy` give. The other three are the rows of `screens/rule-solvers.ts`, which reads their options from here. */
export const ENERGY_SETTINGS: Readonly<Record<string, { readonly options: Partial<EnergyOptions>; readonly loss: Partial<ImageLossOptions> }>> = {
  energy: { options: {}, loss: {} },
  "energy-ink": { options: { ink: 3 }, loss: {} },
  "energy-clutter": { options: { clutter: 0.5 }, loss: { density: 0, clutter: 1 } },
  "energy-zoom": { options: { ink: 3, levels: 3 }, loss: { levels: 3 } },
};

/** The number of zoom levels of the read of the worst level. It is the count of the setting `zoom`. */
const LEVELS = 3;

/** This function gives the ink loss of a drawing at each zoom level alone (RULE-031). */
function levelLosses(graph: Graph, first: Result, result: Result): number[] {
  const boxes = outerGraph(graph).nodes.map((n) => n.box);
  const bounds = imageBounds(boxes, first.routes.map((r) => r.points));
  return Array.from({ length: LEVELS }, (_, level) => imageLoss(boxes, result.routes.map((r) => r.points), { side: IMAGE_LOSS_DEFAULTS.side / 2 ** level }, bounds).total);
}

/** This function moves the routes of `from` with one setting, and gives the loss of the image before and after. */
function moved(graph: Graph, from: Result, setting: string): { readonly result: Result; readonly free: number; readonly moved: number; readonly before: ReturnType<typeof imageLoss>; readonly after: ReturnType<typeof imageLoss> } {
  const energy = ENERGY_SETTINGS[setting];
  if (energy === undefined) return imageRoutes(graph, from, IMAGE_SETTINGS[setting]!);
  const boxes = outerGraph(graph).nodes.map((n) => n.box);
  const bounds = imageBounds(boxes, from.routes.map((r) => r.points));
  const lossOf = (r: Result): ReturnType<typeof imageLoss> => imageLoss(boxes, r.routes.map((x) => x.points), energy.loss, bounds);
  const result = energyRoutes(graph, from, energy.options);
  // A bend has two variables, and each route through it has one of its inner points. The ends and the trunks stay.
  const { pull, apart, barrier, angle, clearance } = ENERGY_DEFAULTS;
  const free = freeVariables(graph, from, energyRules({ pull, apart, barrier, angle, ...energy.options }), clearance).reduce((n, v) => n + (1 + (v.copies?.length ?? 0)) / 2, 0);
  return { result, free, moved: result.routes.filter((r, i) => r.points !== from.routes[i]!.points).length, before: lossOf(from), after: lossOf(result) };
}

/** One row of the record: the medians over the seeds of one family. Each ratio compares the router of the setting with `shared`. */
export interface ImageRow {
  readonly family: string;
  readonly setting: string;
  /** The number of boards. */
  readonly boards: number;
  /** The number of boards where at least one route moved. */
  readonly changed: number;
  /** The share of the inner points that can move, over all the boards. */
  readonly free: number;
  readonly loss: number;
  readonly peak: number;
  readonly density: number;
  readonly clutter: number;
  /** The ratio of the ink loss at the zoom level with the least gain, of 3 levels (RULE-031). */
  readonly worst: number;
  readonly crossings: number;
  readonly detour: number;
  /** The breaks of the hard rules that the router adds, over all the boards. */
  readonly addedBreaks: number;
}

/** This function gives a number to 4 decimals. */
const short = (v: number): number => Math.round(v * 10_000) / 10_000;

/** This function gives the ratio of two values to 4 decimals. Two values of 0 are equal, so the ratio is 1. */
const ratio = (after: number, before: number): number => (before === 0 ? (after === 0 ? 1 : Infinity) : short(after / before));

/** This function reads the rows of the families for which `keep` gives `true`. */
export function imageRows(keep: (family: string) => boolean = () => true, log: (line: string) => void = () => {}): ImageRow[] {
  const base = sharedRouter({ name: "shared", rule: byCollection });
  const families = Map.groupBy(setInputs(SCREEN_SETS["screen-v3"]!), (i) => i.id.split("/")[1]!);
  const rows: ImageRow[] = [];
  for (const [family, inputs] of families) {
    if (!keep(family)) continue;
    const boards = inputs.map((i) => {
      const graph = inputGraph(i);
      const from = base.route(graph);
      return { graph, from, levels: levelLosses(graph, from, from), quality: measureQuality(graph, from), breaks: checkProperties(graph, from, 1_000_000).length };
    });
    for (const setting of [...Object.keys(IMAGE_SETTINGS), ...Object.keys(ENERGY_SETTINGS)]) {
      const reads = boards.map((b) => {
        const report = moved(b.graph, b.from, setting);
        const levels = levelLosses(b.graph, b.from, report.result);
        const quality = measureQuality(b.graph, report.result);
        return {
          moved: report.moved,
          free: report.free,
          inner: b.from.routes.reduce((n, r) => n + Math.max(0, r.points.length - 2), 0),
          loss: ratio(report.after.total, report.before.total),
          peak: ratio(report.after.peak, report.before.peak),
          density: ratio(report.after.density, report.before.density),
          clutter: ratio(report.after.clutter, report.before.clutter),
          worst: Math.max(...levels.map((v, i) => ratio(v, b.levels[i]!))),
          crossings: ratio(quality.crossings, b.quality.crossings),
          detour: ratio(quality.detour, b.quality.detour),
          added: checkProperties(b.graph, report.result, 1_000_000).length - b.breaks,
        };
      });
      const mid = (of: (r: (typeof reads)[number]) => number): number => short(median(reads.map(of)));
      rows.push({
        family,
        setting,
        boards: reads.length,
        changed: reads.filter((r) => r.moved > 0).length,
        free: ratio(reads.reduce((n, r) => n + r.free, 0), reads.reduce((n, r) => n + r.inner, 0)),
        loss: mid((r) => r.loss),
        peak: mid((r) => r.peak),
        density: mid((r) => r.density),
        clutter: mid((r) => r.clutter),
        worst: mid((r) => r.worst),
        crossings: mid((r) => r.crossings),
        detour: mid((r) => r.detour),
        addedBreaks: reads.reduce((n, r) => n + r.added, 0),
      });
    }
    log(family);
  }
  return rows;
}

if (import.meta.main) {
  const out = process.argv[2];
  if (!out) throw new Error("Usage: node packages/core/scripts/image-read.ts <out.json>");
  const rows = imageRows(undefined, (line) => console.log(line));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify({ schema: "image-read/1", set: "screen-v3", rows }, null, 1)}\n`);
}
