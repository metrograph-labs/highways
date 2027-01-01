/**
 * The time of a full predicate dump as a law over the count of the edges (DENSE-DUMP).
 * Each time is from a job log of the workflow `Predicate dump`. A local time is not an input.
 *
 * `node packages/core/scripts/predicate-dump-time.ts --record <run id>=<file>...` reads the job log of each run and writes the record.
 * Give the jobs of the sets `fixtures` and `dense-board`. A run can have more than one file, for example one for each cell.
 * With no argument, the script prints the tables of `docs/research/SCALE.md` from the record.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { leastSquares, leaveOneOutResiduals, mean, median, tQuantile } from "@mark1russell7/rigor-statistics";
import { DUMP_SETS } from "./predicate-dump.ts";

/** The record of the runs. */
export const DUMP_TIMES: string = fileURLToPath(new URL("./data/predicate-dump/times.json", import.meta.url));

/** The times of one run. */
export interface DumpRun {
  readonly run: string;
  readonly date: string;
  /** The boards that ended: the name and the seconds of all its steps. */
  readonly boards: readonly (readonly [string, number])[];
  /** The seconds from the start of the script to the cut of the job, for a dump that did not end. The full time is larger. */
  readonly cutAfter?: number;
  /** The boards that did not do all their work: a deadline stopped them, a step threw, or a cell has no log. The full time is larger than these seconds. */
  readonly atLeast?: readonly (readonly [string, number])[];
}

/** The record: the boxes and the edges of each board, and the runs. */
export interface DumpTimes {
  readonly sizes: Readonly<Record<string, readonly [number, number]>>;
  readonly runs: readonly DumpRun[];
}

/** One job log. */
interface DumpJob {
  readonly date: string;
  /** The boards of the log. A board is whole when its line has no word after its seconds. The words are `stopped` and `errors`. */
  readonly boards: readonly { readonly board: string; readonly seconds: number; readonly whole: boolean }[];
  readonly cutAfter?: number;
  /** A job of one cell has the count of its strategies, and the count of all of them. */
  readonly cell?: readonly [number, number];
}

function readJob(run: string, text: string): DumpJob {
  const at = (pattern: RegExp): number | undefined => {
    const match = pattern.exec(text);
    return match === null ? undefined : Date.parse(match[1]!);
  };
  const start = at(/^(\S+Z) ##\[group\]Run # The script exits with the code 1 at its deadline/mu);
  if (start === undefined) throw new Error(`run ${run} has no step of the dump`);
  const lines = [...text.matchAll(/^\S+Z (\S+\/\S+): \d+ pairs .*? lines, ([\d.]+) s(.*)$/gmu)].map(([, board, seconds, rest]) => ({ board: board!, seconds: Number(seconds), whole: rest!.trim() === "" }));
  // A dump that stopped a strategy has one line of the board for each of its processes. Together they are the board of the job.
  const boards = [...new Set(lines.map((l) => l.board))].map((board) => {
    const own = lines.filter((l) => l.board === board);
    return { board, seconds: own.reduce((sum, l) => sum + l.seconds, 0), whole: own.every((l) => l.whole) };
  });
  const cut = at(/^(\S+Z) ##\[error\]The operation was canceled/mu);
  if (boards.length === 0 && cut === undefined) throw new Error(`run ${run} has no line of a board, and no cut`);
  const cell = /^\S+Z (\d+) of (\d+) strategies: /mu.exec(text);
  return {
    date: new Date(start).toISOString().slice(0, 10),
    boards,
    ...(cut === undefined ? {} : { cutAfter: Math.round((cut - start) / 1000) }),
    ...(cell === null ? {} : { cell: [Number(cell[1]), Number(cell[2])] as const }),
  };
}

/**
 * This function reads the job logs of one run: the time of each board that ended, and the time of the cut.
 * The cells of a board have a part of its strategies each, so the time of the board is the sum of its cells.
 * A board with a cell that is missing or stopped goes to `atLeast`, so the law does not take its time.
 */
export function readDumpRun(run: string, logs: readonly string[]): DumpRun {
  const jobs = logs.map((text) => readJob(run, text));
  if (jobs.length === 0) throw new Error(`run ${run} has no job log`);
  const boards = new Map<string, { seconds: number; strategies: number; all: number; whole: boolean }>();
  for (const { boards: lines, cell } of jobs)
    for (const { board, seconds, whole } of lines) {
      const [strategies, all] = cell ?? [1, 1];
      const old = boards.get(board) ?? { seconds: 0, strategies: 0, all, whole: true };
      if (old.strategies + strategies > all) throw new Error(`run ${run} has ${board} two times`);
      boards.set(board, { seconds: old.seconds + seconds, strategies: old.strategies + strategies, all, whole: old.whole && whole });
    }
  const times = (whole: boolean): (readonly [string, number])[] => [...boards].filter(([, b]) => (b.whole && b.strategies === b.all) === whole).map(([board, b]) => [board, b.seconds]);
  const atLeast = times(false);
  const cuts = jobs.flatMap((j) => j.cutAfter ?? []);
  return { run, date: jobs.map((j) => j.date).sort()[0]!, boards: times(true), ...(cuts.length === 0 ? {} : { cutAfter: Math.max(...cuts) }), ...(atLeast.length === 0 ? {} : { atLeast }) };
}

/** The law `seconds = scale * edges ** power`, from the median time of each board over the runs. */
export interface DumpLaw {
  readonly scale: number;
  readonly power: number;
  readonly r2: number;
  readonly boards: number;
  /** The measured time over the time of the law, for each board. The law of a board has no time of that board. */
  readonly heldOut: Readonly<Record<string, number>>;
  /** The time of a new board with `edges`, with its 95 % prediction interval. */
  readonly at: (edges: number) => { readonly seconds: number; readonly low: number; readonly high: number };
}

/** This function fits the law on the boards whose names start with `prefix`. The boards are the rows, because the runs repeat the same boards. */
export function dumpLaw(record: DumpTimes, prefix = "fixtures/"): DumpLaw {
  const names = [...new Set(record.runs.flatMap((r) => r.boards.map(([board]) => board)))].filter((name) => name.startsWith(prefix));
  const x = names.map((name) => {
    const size = record.sizes[name];
    if (size === undefined) throw new Error(`the record has no size of ${name}`);
    return [Math.log(size[1])];
  });
  const y = names.map((name) => Math.log(median(record.runs.flatMap((r) => r.boards.filter(([board]) => board === name).map(([, seconds]) => seconds)))));
  const fit = leastSquares(x, y);
  const [a, power] = fit.coefficients as [number, number];
  const center = mean(x.map(([v]) => v!));
  const spread = x.reduce((sum, [v]) => sum + (v! - center) ** 2, 0);
  const residuals = leaveOneOutResiduals(x, y);
  return {
    scale: Math.exp(a),
    power,
    r2: fit.r2,
    boards: names.length,
    heldOut: Object.fromEntries(names.map((name, i) => [name, Math.exp(residuals[i]!)])),
    at: (edges) => {
      const log = a + power * Math.log(edges);
      const half = tQuantile(0.975, fit.n - fit.k) * fit.residualSd * Math.sqrt(1 + 1 / fit.n + (Math.log(edges) - center) ** 2 / spread);
      return { seconds: Math.exp(log), low: Math.exp(log - half), high: Math.exp(log + half) };
    },
  };
}

/** This function reads the record. */
export function dumpTimes(): DumpTimes {
  return JSON.parse(readFileSync(DUMP_TIMES, "utf8")) as DumpTimes;
}

/** The dense board in the record. */
export const DENSE = "dense-board/route-scale";

/** This function gives the Markdown table of the boards. The note has the table, and a test compares the two. */
export function timeTable(record: DumpTimes): string {
  const law = dumpLaw(record);
  const rows = Object.keys(law.heldOut)
    .map((name) => ({ name, edges: record.sizes[name]![1], times: record.runs.flatMap((r) => r.boards.filter(([board]) => board === name).map(([, s]) => s)) }))
    .sort((p, q) => p.edges - q.edges || p.name.localeCompare(q.name));
  const text = (v: number): string => (v < 100 ? v.toFixed(1) : v.toFixed(0));
  return [
    "| Board | Boxes | Edges | Median seconds | Least to most | Measured over the law without the board |",
    "|---|---:|---:|---:|---:|---:|",
    ...rows.map((r) => `| \`${r.name.split("/")[1]}\` | ${record.sizes[r.name]![0]} | ${r.edges} | ${text(median(r.times))} | ${text(Math.min(...r.times))} to ${text(Math.max(...r.times))} | ${law.heldOut[r.name]!.toFixed(2)} |`),
  ].join("\n");
}

/** The prefix of the dense board and of its sets with fewer edges. */
const DENSE_PREFIX = "dense-board";

/** This function tells if the record can give the law of the dense board alone: a fit with an interval needs 3 boards. */
export function hasDenseLaw(record: DumpTimes): boolean {
  return new Set(record.runs.flatMap((r) => r.boards.map(([board]) => board)).filter((board) => board.startsWith(DENSE_PREFIX))).size >= 3;
}

/**
 * This function gives the sentence of the law at the dense board. The note has the sentence, and a test compares the two.
 * With `dense`, the law reads only the dense boards. The record needs 3 of them (`hasDenseLaw`).
 */
export function lawText(record: DumpTimes, dense = false): string {
  const law = dense ? dumpLaw(record, DENSE_PREFIX) : dumpLaw(record);
  const edges = record.sizes[DENSE]![1];
  const { seconds, low, high } = law.at(edges);
  return `The law ${dense ? "of the dense boards " : ""}is \`seconds = ${law.scale.toFixed(4)} * edges ^ ${law.power.toFixed(2)}\`. At ${edges} edges it gives ${seconds.toFixed(0)} s, with a 95 % prediction interval of ${low.toFixed(0)} to ${high.toFixed(0)} s.`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args[0] === "--record") {
    const logs = new Map<string, string[]>();
    for (const arg of args.slice(1)) {
      const [run, file] = arg.split("=") as [string, string];
      logs.set(run, [...(logs.get(run) ?? []), readFileSync(file, "utf8")]);
    }
    // A run that is not in the arguments stays in the record.
    const runs = [...dumpTimes().runs.filter((r) => !logs.has(r.run)), ...[...logs].map(([run, texts]) => readDumpRun(run, texts))].sort((a, b) => a.run.localeCompare(b.run));
    const seen = new Set([DENSE, ...runs.flatMap((r) => [...r.boards, ...(r.atLeast ?? [])].map(([board]) => board))]);
    const sizes = [...new Set([...seen].map((board) => board.split("/")[0]!))]
      .flatMap((set) => DUMP_SETS[set]!.inputs())
      .filter((input) => seen.has(input.id))
      .map((input) => `    ${JSON.stringify(input.id)}: [${input.boxes.length}, ${input.edges.length}]`);
    writeFileSync(DUMP_TIMES, `{\n  "about": "The seconds of the predicate dump of each board, from the job logs of the workflow Predicate dump. Each size is the count of the boxes and the count of the edges.",\n  "sizes": {\n${sizes.join(",\n")}\n  },\n  "runs": [\n${runs.map((r) => `    ${JSON.stringify(r)}`).join(",\n")}\n  ]\n}\n`);
  }
  const record = dumpTimes();
  console.log(`${timeTable(record)}\n\n${lawText(record)}`);
  if (hasDenseLaw(record)) console.log(`\n${lawText(record, true)}`);
}
