/**
 * This module holds the claim "the commit is not slower than the parent" for keyed strategies, on the paired times of `keyed-time.ts`.
 * A keyed strategy is an entry of `routerEntries`, for example `highway/meet`. The script of the bisect reaches only the names of `ROUTERS`.
 * The script does not import the core of this tree, because each child loads the core of its own tree.
 */
import { COMMIT_ARM, pairVerdicts } from "./gates/pair-confirm.ts";
import type { PairedReport } from "./gates/paired.ts";
import { scaleTime, scaleTimeAA } from "./gates/scale-time.ts";

/** The highway strategies that read the nearest point of a segment, so the move of the copies to the home can change their speed. */
export const NEAREST_KEYS: readonly string[] = Object.freeze([
  "highway/areas",
  "highway/crossbars",
  "highway/frechet",
  "highway/interchanges",
  "highway/meet",
  "highway/sbeb",
  "highway/search",
  "highway/select",
  "highway/traclus",
  "highway/vascular",
  "highway/zipper",
  "router/image",
]);

/** The rounds of a run. The verdict takes looks at 12, 24 and 48 pairs, and one round gives one pair. */
export const KEYED_ROUNDS = 24;

/** The result of a run: the count of each read, and the reads that stop the claim. */
export interface KeyedVerdict {
  readonly notSlower: readonly string[];
  readonly slower: readonly string[];
  readonly noRead: readonly string[];
  /** The strategies that the A/A arm reads as slower than itself. Each one is a false block of the run. */
  readonly falseBlocks: readonly string[];
}

/** This function gives the verdict of a report on the claim "not slower by more than 5%", for each strategy. */
export function keyedVerdict(report: PairedReport): KeyedVerdict {
  const cases = scaleTime(report, COMMIT_ARM).cases;
  const of = (read: string): string[] => cases.filter((c) => c.read === read).map((c) => c.case);
  return { notSlower: of("not slower"), slower: of("slower"), noRead: of("no read"), falseBlocks: scaleTimeAA(report).cases.filter((c) => c.read === "slower").map((c) => c.case) };
}

/** This function gives the Markdown lines of a report: one row for each strategy, and the sentence of the claim. */
export function keyedText(report: PairedReport): string[] {
  const v = keyedVerdict(report);
  const readOf = (key: string): string => (v.slower.includes(key) ? "slower" : v.notSlower.includes(key) ? "not slower" : "no read");
  const n = (x: number | null, d: number): string => (x === null ? "-" : x.toFixed(d));
  return [
    `The claim "the commit is not slower by more than 5%": ${v.notSlower.length} not slower, ${v.slower.length} slower, ${v.noRead.length} no read. A no read is not a pass.`,
    `The A/A arm against itself gives ${v.falseBlocks.length} false blocks.`,
    "",
    "| strategy | parent ms | commit ms | ratio | A/A band | claim |",
    "|---|---:|---:|---:|---|---|",
    ...pairVerdicts(report).map((r) => `| \`${r.input}\` | ${n(r.parentMs, 0)} | ${n(r.commitMs, 0)} | ${n(r.ratio, 3)} | ${r.band === null ? "-" : `${n(r.band.lo, 3)} to ${n(r.band.hi, 3)}`} | ${readOf(r.input)} |`),
  ];
}
