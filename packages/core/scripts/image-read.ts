/**
 * This script writes the record `image-read/1`: what the router `image` does to the routes of `shared` on the boards of `screen-v3`.
 * It reads counts only and no time, so each computer gives the same record. A screen in CI gives the verdict.
 * Usage: `node packages/core/scripts/image-read.ts <out.json>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { median } from "@mark1russell7/rigor-statistics";
import { checkProperties } from "../src/bench/properties.ts";
import { measureQuality } from "../src/bench/quality.ts";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_SETS } from "../src/bench/screen/index.ts";
import { imageRoutes, type ImageLossOptions } from "../src/routers/image/index.ts";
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

/** One row of the record: the medians over the seeds of one family. Each ratio compares the router `image` with `shared`. */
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
  readonly crossings: number;
  readonly detour: number;
  /** The breaks of the hard rules that `image` adds, over all the boards. */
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
      return { graph, from, quality: measureQuality(graph, from), breaks: checkProperties(graph, from, 1_000_000).length };
    });
    for (const [setting, options] of Object.entries(IMAGE_SETTINGS)) {
      const reads = boards.map((b) => {
        const report = imageRoutes(b.graph, b.from, options);
        const quality = measureQuality(b.graph, report.result);
        return {
          moved: report.moved,
          free: report.free,
          inner: b.from.routes.reduce((n, r) => n + Math.max(0, r.points.length - 2), 0),
          loss: ratio(report.after.total, report.before.total),
          peak: ratio(report.after.peak, report.before.peak),
          density: ratio(report.after.density, report.before.density),
          clutter: ratio(report.after.clutter, report.before.clutter),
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
