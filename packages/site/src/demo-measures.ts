// The measures of the live demo as rows of text. Each row can compare its value with straight lines, and with the default options.
// This module has no DOM, so the tests use it.
import type { RouteDone } from "./protocol.ts";

/** The part of a reply that the measures read. */
export type Measured = Pick<RouteDone, "quality" | "ms" | "violations">;

/** The direction of a change: `good` for less, `bad` for more, and `same`. Less is better for each measure of the demo. */
export type Trend = "good" | "bad" | "same";

/** A note under a value. */
export interface MeasureNote {
  readonly trend: Trend;
  readonly text: string;
}

/** One row of the measures. */
export interface MeasureRow {
  readonly label: string;
  readonly value: string;
  /** The value is a fault, for example a broken rule. */
  readonly fault?: boolean;
  readonly notes: readonly MeasureNote[];
}

/** One measure of the short line above the sliders. */
export interface ShortMeasure {
  readonly label: string;
  readonly value: string;
  /** The change from the default options, in percent. It is absent without the defaults, or for a value that is the same. */
  readonly change?: string;
  readonly trend: Trend;
}

/** The routes that a row compares with. */
export interface MeasureBases {
  /** Straight lines on the same board. Without them, or for the router `straight`, the rows have no such note. */
  readonly straight?: Measured | undefined;
  /** The same strategies with their default options. The page gives them when an option differs from its default. */
  readonly defaults?: Measured | undefined;
}

const whole = new Intl.NumberFormat("en-US");
const msText = (v: number): string => `${v < 10 ? v.toFixed(1) : whole.format(Math.round(v))} ms`;

interface Reading {
  readonly label: string;
  readonly get: (m: Measured) => number;
  readonly show: (v: number, m: Measured) => string;
  /** The words of the comparison with straight lines: the name of the unit, and the word for less. */
  readonly straight?: { readonly unit: string; readonly less: string };
  readonly estimated?: (m: Measured) => boolean;
}

const crossed = (m: Measured): boolean => m.quality.crossingsEstimated;

/** The measures, in the order of the page. */
const READINGS: readonly Reading[] = [
  { label: "Ink", get: (m) => m.quality.ink, show: (v) => whole.format(Math.round(v)), straight: { unit: "ink", less: "less" } },
  { label: "Crossings", get: (m) => m.quality.crossings, show: (v, m) => `${crossed(m) ? "≈" : ""}${whole.format(v)}`, straight: { unit: "crossings", less: "fewer" }, estimated: crossed },
  { label: "Bends", get: (m) => m.quality.bends, show: (v) => `${v.toFixed(1)} for each route` },
  { label: "Detour", get: (m) => m.quality.detour, show: (v) => `${v.toFixed(2)} times the line between the plugs` },
  { label: "Broken rules", get: (m) => m.violations, show: (v) => whole.format(v) },
];

/** This function compares a value with straight lines, in whole percent. */
function straightNote(value: number, base: number, words: { readonly unit: string; readonly less: string }, estimated: boolean): MeasureNote | undefined {
  if (base === 0) return undefined;
  const p = Math.round((1 - value / base) * 100);
  const near = estimated ? "near " : "";
  if (p === 0) return { trend: "same", text: `${near}the same as straight lines` };
  return { trend: p > 0 ? "good" : "bad", text: `${near}${Math.abs(p)}% ${p > 0 ? words.less : "more"} ${words.unit} than straight lines` };
}

/** This function gives the trend of a value. Two values that differ only in the last digits of a sum are the same. */
function trendOf(value: number, base: number): Trend {
  if (Math.abs(value - base) <= 1e-9 * Math.max(1, Math.abs(base))) return "same";
  return value < base ? "good" : "bad";
}

/** This function writes a change in percent, with its sign. */
const percent = (value: number, base: number): string => `${value > base ? "+" : "−"}${((Math.abs(value - base) / Math.abs(base)) * 100).toFixed(1)}%`;

/** This function compares a value with the default options. It names the value of the defaults, and the change in percent when that value is not 0. */
function defaultsNote(value: number, base: number, shown: string): MeasureNote {
  const trend = trendOf(value, base);
  return { trend, text: trend === "same" ? "the same as the defaults" : `defaults: ${shown}${base === 0 ? "" : `, ${percent(value, base)}`}` };
}

/** The labels of the short line. The bends stay in the full list. */
const SHORT: ReadonlySet<string> = new Set(["Ink", "Crossings", "Detour", "Broken rules"]);

/** This function gives the measures of the short line. The line stays in view above the sliders, so a visitor sees each change. */
export function shortMeasures(done: Measured, defaults?: Measured): ShortMeasure[] {
  return READINGS.filter((r) => SHORT.has(r.label)).map((r) => {
    const value = r.get(done);
    const base = defaults ? r.get(defaults) : value;
    const trend = trendOf(value, base);
    return {
      label: r.label,
      value: r.show(value, done).split(" ")[0]!,
      ...(trend === "same" ? {} : { change: base === 0 ? `from ${r.show(base, defaults!).split(" ")[0]!}` : percent(value, base) }),
      trend,
    };
  });
}

/** This function gives the rows of the measures of one route. The time has no trend, because it changes from run to run. */
export function measureRows(done: Measured, bases: MeasureBases = {}): MeasureRow[] {
  const { straight, defaults } = bases;
  const rows = READINGS.map((r): MeasureRow => {
    const value = r.get(done);
    const estimated = r.estimated?.(done) === true || (straight !== undefined && r.estimated?.(straight) === true);
    const first = straight && r.straight ? straightNote(value, r.get(straight), r.straight, estimated) : undefined;
    const second = defaults ? defaultsNote(value, r.get(defaults), r.show(r.get(defaults), defaults).split(" ")[0]!) : undefined;
    return { label: r.label, value: r.show(value, done), ...(r.label === "Broken rules" ? { fault: value > 0 } : {}), notes: [first, second].filter((n) => n !== undefined) };
  });
  const time: MeasureRow = { label: "Time", value: `${msText(done.ms)} on this device`, notes: defaults ? [{ trend: "same", text: `defaults: ${msText(defaults.ms)}` }] : [] };
  return [time, ...rows];
}
