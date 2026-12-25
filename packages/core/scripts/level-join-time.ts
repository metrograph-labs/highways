/**
 * The added time of the join of the levels over many runs (JOIN-SHADOW), and the most that a skip of the join can save (JOIN-SKIP).
 * One run has a noise of a few percent, and the cost of the join is near 1 percent. So one run cannot show it, but the side of the ratio over many runs can.
 *
 * `node packages/core/scripts/level-join-time.ts --record <run id>=<file>...` reads the output of `join-cost.ts`, or the log of its job, and writes the record.
 * With no argument, the script prints the tables of `docs/research/GROUPING.md` from the record.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { median, medianInterval, signTest } from "@mark1russell7/rigor-statistics";

/** The record of the runs. */
export const LEVEL_JOIN_TIME: string = new URL("./data/level-join/time.json", import.meta.url).pathname;

/** One run of the workflow `Join cost`. Each ratio is a median, and a ratio above 1 is a slower route. */
export interface JoinCostRun {
  readonly run: string;
  readonly date: string;
  readonly cpu: string;
  /** The A/A band of `sections-tree`: its p10 and its p90. */
  readonly band: readonly [number, number];
  /** `levelJoinWork` on over off, with the join of the routes in both arms. */
  readonly levels: Readonly<Record<string, number>>;
  /** The join of the routes on over off, for `sections-tree`. */
  readonly tree: Readonly<Record<string, number>>;
  /** The boards of `corners` that pay for the join and gain no link: the time with no join, and the time with it, in milliseconds. */
  readonly paying: readonly (readonly [string, number, number])[];
  readonly boards: number;
}

/** This function reads `name 1.234, name 1.234` as an object. */
function ratios(text: string): Record<string, number> {
  return Object.fromEntries([...text.matchAll(/([\w-]+) (\d+\.\d+)/g)].map(([, name, value]) => [name!, Number(value)]));
}

/** This function reads the output of `join-cost.ts`. A log line can have the job name and the time before the text. */
export function readJoinCost(run: string, text: string): JoinCostRun {
  const need = (pattern: RegExp, what: string): RegExpMatchArray => {
    const match = text.match(pattern);
    if (!match) throw new Error(`run ${run} has no ${what}`);
    return match;
  };
  const cpu = need(/CPU: (.+?)\. Median ratio/, "line of the processor")[1]!;
  const tree = need(/Group ratios of sections-tree, on\/off: (.+?)\. A\/A band/, "ratios of sections-tree")[1]!;
  const levels = need(/levelJoinWork on\/off with the join of the routes in both arms: (.+?)\. A\/A band: ([\d.]+) to (\d+\.\d+)/, "ratios of the levels");
  const date = need(/(\d{4}-\d\d-\d\d)T[\d:.]+Z CPU: /, "date")[1]!;
  const rows = [...text.matchAll(/\| ([\w-]+) \| \d+ \| (\d+) \| (\d+) \| \d+ \| (\d+) \| (?:true|false) \| (?:true|false) \| ([\d.]+) \| ([\d.]+) \| [\d.]+ \|/g)];
  if (rows.length === 0) throw new Error(`run ${run} has no table of the boards`);
  const paying = rows.filter(([, , cells, looks, links]) => Number(cells) + Number(looks) > 0 && Number(links) === 0);
  return {
    run,
    date,
    cpu,
    band: [Number(levels[2]), Number(levels[3])],
    levels: ratios(levels[1]!),
    tree: ratios(tree),
    paying: paying.map(([, id, , , , off, on]) => [id!, Number(off), Number(on)] as const),
    boards: rows.length,
  };
}

/** The added time of one group over the runs. */
export interface GroupTime {
  readonly group: string;
  readonly median: number;
  /** The 95 % interval of the median. */
  readonly low: number;
  readonly high: number;
  /** The runs above 1, the runs below 1 and the runs above the A/A band of their own run. */
  readonly slower: number;
  readonly faster: number;
  readonly pastBand: number;
  /** The two-sided sign test of the runs. */
  readonly p: number;
}

/** This function summarizes one group of one column over the runs. */
export function groupTime(runs: readonly JoinCostRun[], column: "levels" | "tree", group: string): GroupTime {
  const values = runs.map((r) => {
    const value = r[column][group];
    if (value === undefined) throw new Error(`run ${r.run} has no group ${group}`);
    return value;
  });
  const slower = values.filter((v) => v > 1).length;
  const faster = values.filter((v) => v < 1).length;
  const { low, high } = medianInterval(values);
  return { group, median: median(values), low, high, slower, faster, pastBand: runs.filter((r, i) => values[i]! > r.band[1]).length, p: signTest(faster, slower, 2) };
}

/**
 * This function tells if the join of the levels can be on by default.
 * It is on when it removes a crossing, or when no group of walled boards is slower in most runs at the level 0.05.
 */
export function levelJoinDefault(times: readonly GroupTime[], removedCrossings: number): "on" | "off" {
  return removedCrossings > 0 || times.every((t) => t.median <= 1 || t.p >= 0.05) ? "on" : "off";
}

/** The most that a perfect skip can save on the boards that pay and gain nothing. A real test costs time too, so it saves less. */
export interface SkipBound {
  readonly boards: number;
  readonly paying: number;
  /** The median over the runs of the median saving of a run, in milliseconds and as a share of the route. */
  readonly ms: number;
  readonly share: number;
}

export function skipBound(runs: readonly JoinCostRun[]): SkipBound {
  const saving = (of: (off: number, on: number) => number): number => median(runs.map((r) => median(r.paying.map(([, off, on]) => of(off, on)))));
  return { boards: runs[0]!.boards, paying: runs[0]!.paying.length, ms: saving((off, on) => on - off), share: saving((off, on) => 1 - off / on) };
}

/** This function reads the record. */
export function levelJoinRuns(): readonly JoinCostRun[] {
  return (JSON.parse(readFileSync(LEVEL_JOIN_TIME, "utf8")) as { readonly runs: readonly JoinCostRun[] }).runs;
}

/** This function gives the Markdown table of one column. */
export function timeTable(runs: readonly JoinCostRun[], column: "levels" | "tree", groups: readonly string[]): string {
  const rows = groups.map((g) => groupTime(runs, column, g));
  return [
    "| Boards | Median | 95 % interval | Runs above 1 | Runs above the band | Sign test |",
    "| --- | ---: | --- | ---: | ---: | ---: |",
    ...rows.map((t) => `| \`${t.group}\` | ${t.median.toFixed(3)} | ${t.low.toFixed(3)} to ${t.high.toFixed(3)} | ${t.slower} of ${runs.length} | ${t.pastBand} | ${t.p < 0.001 ? "< 0.001" : t.p.toFixed(3)} |`),
  ].join("\n");
}

/** The groups of the note. */
export const TIME_GROUPS: readonly string[] = ["walled", "walled-largest", "unpicked", "default", "2x", "4x", "largest", "screen", "sample", "large-clustered"];

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args[0] === "--record") {
    const runs = args.slice(1).map((arg) => {
      const [run, file] = arg.split("=");
      return readJoinCost(run!, readFileSync(file!, "utf8"));
    });
    runs.sort((a, b) => a.run.localeCompare(b.run));
    writeFileSync(LEVEL_JOIN_TIME, `{\n  "schema": "level-join-time/1",\n  "runs": [\n${runs.map((r) => `    ${JSON.stringify(r)}`).join(",\n")}\n  ]\n}\n`);
  }
  const runs = levelJoinRuns();
  console.log(timeTable(runs, "levels", TIME_GROUPS));
  console.log(`\n${timeTable(runs, "tree", TIME_GROUPS)}`);
  console.log(`\n${JSON.stringify(skipBound(runs))}`);
}
