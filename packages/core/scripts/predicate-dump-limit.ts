/**
 * The hard end of a predicate dump (DENSE-DUMP). The deadline of the dump is a question in the predicate sink, so a strategy with no predicate test does not see it.
 * On the dense board, `highway/growth`, `highway/ridges` and `highway/frechet` asked no more after 2 to 5 s, and each was still silent at 75 s (a local run of 2027-01-01).
 * A dump in such a strategy runs to the limit of its job, and the job is cancelled.
 * So a dump with a deadline runs in a child process, and `superviseCases` stops that process `GRACE_MINUTES` after the deadline.
 * The file keeps the last part of the board in work. Its total line has `"stopped": true` and names the strategy.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSupervisedProcess, superviseCases } from "@mark1russell7/rigor-bench/supervise";
import { boardLine, lastLine } from "./predicate-dump-file.ts";

/** The minutes that the dump has after its deadline to end by itself. The workflow keeps 25 minutes for this time, the installation and the upload. */
export const GRACE_MINUTES = 5;

/** A dump to hold to its deadline. */
export interface HeldDump {
  /** The command of the dump. It gets `--progress <file>` at its end, and it writes its start to that file with `caseProgress`. */
  readonly argv: readonly string[];
  /** The id that the dump writes to the progress file. */
  readonly id: string;
  /** The file of the lines. */
  readonly out: string;
  readonly deadlineMinutes: number;
  readonly graceMinutes: number;
  /** This function prints a line for a person. */
  readonly log: (line: string) => void;
  /** The time between two looks at the progress file, in milliseconds. The default is the one of `superviseCases`. */
  readonly pollMs?: number;
}

/**
 * This function runs a dump in a child process, and stops it when it does not end in its deadline and its grace.
 * A stopped dump gets the log line of its last part, so `predicate-dump-time.ts` reads it as a stopped board.
 * The time starts when the dump writes its start.
 *
 * @returns The exit code of the dump. A dump that this function stopped gives 1, and so does a dump that a signal ended.
 */
export async function holdDump({ argv, id, out, deadlineMinutes, graceMinutes, log, pollMs }: HeldDump): Promise<number> {
  const folder = mkdtempSync(join(tmpdir(), "predicate-dump-"));
  const progressFile = join(folder, "progress.jsonl");
  const budgetMs = (deadlineMinutes + graceMinutes) * 60_000;
  let stop = (): void => {};
  // The child has its own process group, so a signal to this process does not reach it.
  const end = (): void => stop();
  process.once("SIGINT", end).once("SIGTERM", end);
  try {
    const { code, ends } = await superviseCases({
      cases: [{ id, budgetMs }],
      progressFile,
      start: () => {
        const child = startSupervisedProcess([...argv, "--progress", progressFile]);
        stop = child.stop;
        return child;
      },
      onEnd: () => {},
      ...(pollMs === undefined ? {} : { pollMs }),
    });
    if (ends.length === 0) return code ?? 1;
    const last = lastLine(out);
    const named = last?.["stopped"] === true;
    if (named) log(boardLine(last, budgetMs / 1000));
    const at = named ? `in the board ${String(last["case"])}${last["stoppedAt"] === undefined ? "" : `, in ${String(last["stoppedAt"])}`}` : "in a board with no part in the file";
    log(`The dump did not end ${graceMinutes} min after its deadline of ${deadlineMinutes} min, because its work asked no predicate. Its process was stopped ${at}.`);
    return 1;
  } finally {
    process.off("SIGINT", end).off("SIGTERM", end);
    rmSync(folder, { recursive: true, force: true });
  }
}
