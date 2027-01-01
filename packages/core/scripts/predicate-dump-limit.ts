/**
 * The hard limits of a predicate dump. The deadline of the dump is a question in the predicate sink, so a strategy with no predicate test does not see it.
 * On the dense board, four strategies asked nothing for a minute or more and were still silent at 75 s (a local run of 2027-01-01).
 * They are `highway/growth`, `highway/ridges`, `highway/frechet` and `highway/corridors+ambiguity`.
 * A dump in such a strategy runs to the limit of its job, and the job is cancelled.
 *
 * So a dump with a deadline runs in a child process, and `superviseCases` holds each named strategy to `STRATEGY_MINUTES`.
 * After a stop, a new process takes the strategies that are left. So one strategy does not use the time of its cell.
 * The whole dump ends at most `GRACE_MINUTES` after its deadline.
 * The file keeps the last part of each process that was stopped. Its total line has `"stopped": true` and names the strategy.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSupervisedProcess, superviseCases } from "@mark1russell7/rigor-bench/supervise";
import { boardLine, writeWhole, type DumpLine } from "./predicate-dump-file.ts";

/** The minutes that the dump has after its deadline to end by itself. The workflow keeps 25 minutes for this time, the installation and the upload. */
export const GRACE_MINUTES = 5;

/** The limit of one named strategy, in minutes. A cell of the dense board has 10 or 11 strategies and 320 minutes, so it can lose a few strategies and still do the others. */
export const STRATEGY_MINUTES = 60;

/** The state of a dump that its processes give to each other, and to the process that holds them. Each time is in milliseconds of `Date.now`. */
export interface DumpState {
  /** The start of the whole dump. Its deadline counts from here. */
  readonly began: number;
  /** The start of the process in work. */
  readonly from: number;
  /** The start of the strategy in work. */
  readonly since: number;
  /** The count of the strategies of the whole dump. */
  readonly planned: number;
  /** The total lines in the file, also the one of the part in work. */
  readonly totals: readonly DumpLine[];
  readonly times: readonly { readonly strategy: string; readonly seconds: number; readonly stopped: boolean }[];
}

/** This function gives the progress file of the folder of a held dump. The dump writes it with `caseProgress`. */
export const progressOf = (folder: string): string => join(folder, "progress.jsonl");

/** This function reads the state in the folder of a held dump. */
export const readState = (folder: string): DumpState => JSON.parse(readFileSync(join(folder, "state.json"), "utf8")) as DumpState;

/** This function writes the state in the folder of a held dump, in one step. */
export const writeState = (folder: string, state: DumpState): void => writeWhole(join(folder, "state.json"), JSON.stringify(state));

/** A dump to hold to its limits. */
export interface HeldDump {
  /** The ids that the dump writes to its progress file: its strategies, or one id for a dump with no named strategies. */
  readonly ids: readonly string[];
  /** With `true`, each id is a strategy with the limit `strategyMinutes`. If not, only the deadline holds the dump. */
  readonly strategies: boolean;
  /** This function gives the command of a process that does the work of `left`, with the folder of the held dump. */
  readonly command: (left: readonly string[], folder: string) => readonly string[];
  readonly deadlineMinutes: number;
  readonly graceMinutes: number;
  readonly strategyMinutes: number;
  /** This function writes the summary of the state after a stop. */
  readonly summarize: (state: DumpState) => void;
  /** This function prints a line for a person. */
  readonly log: (line: string) => void;
  /** The time between two looks at the progress file, in milliseconds. The default is the one of `superviseCases`. */
  readonly pollMs?: number;
}

/**
 * This function runs a dump in child processes, and stops a process that passes a limit.
 * A stopped process gets the log line of its last part, so `predicate-dump-time.ts` reads it as a stopped board.
 *
 * @returns The exit code of the dump. It is 1 after a stop, and also after a process that a signal ended.
 */
export async function holdDump({ ids, strategies, command, deadlineMinutes, graceMinutes, strategyMinutes, summarize, log, pollMs }: HeldDump): Promise<number> {
  const folder = mkdtempSync(join(tmpdir(), "predicate-dump-"));
  const began = Date.now();
  writeState(folder, { began, from: began, since: began, planned: ids.length, totals: [], times: [] });
  let stop = (): void => {};
  let late = false;
  // The child has its own process group, so a signal to this process does not reach it.
  const end = (): void => stop();
  process.once("SIGINT", end).once("SIGTERM", end);
  const timer = setTimeout(() => {
    late = true;
    stop();
  }, Math.min((deadlineMinutes + graceMinutes) * 60_000, 2 ** 31 - 1));
  const close = (why: string): void => {
    const old = readState(folder);
    const now = Date.now();
    const last = old.totals.at(-1);
    const part = last?.["stopped"] === true ? last : undefined;
    const at = part?.["stoppedAt"];
    const state = at === undefined ? old : { ...old, times: [...old.times, { strategy: String(at), seconds: (now - old.since) / 1000, stopped: true }] };
    writeState(folder, state);
    summarize(state);
    if (part !== undefined) log(boardLine(part, (now - old.from) / 1000));
    log(`${why} The stop was ${part === undefined ? "in a board with no part in the file" : `in the board ${String(part["case"])}${at === undefined ? "" : `, in ${String(at)}`}`}.`);
  };
  try {
    const { code, ends } = await superviseCases({
      cases: ids.map((id) => ({ id, budgetMs: strategies ? strategyMinutes * 60_000 : Infinity })),
      progressFile: progressOf(folder),
      start: (left) => {
        const child = startSupervisedProcess(command(left, folder));
        stop = child.stop;
        return child;
      },
      onEnd: () => close(`A strategy passed its limit of ${strategyMinutes} min. A new process does the strategies that are left.`),
      ...(pollMs === undefined ? {} : { pollMs }),
    });
    if (late) close(`The dump did not end ${graceMinutes} min after its deadline of ${deadlineMinutes} min, because its work asked no predicate.`);
    return late || ends.length > 0 ? 1 : (code ?? 1);
  } finally {
    clearTimeout(timer);
    process.off("SIGINT", end).off("SIGTERM", end);
    rmSync(folder, { recursive: true, force: true });
  }
}
