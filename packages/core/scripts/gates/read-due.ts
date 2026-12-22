// The rule of the read after a release: `node scripts/gates/read-due.ts --before <version> --now <version>`.
// The workflow `Read on release` starts this script. A read starts only when the major or the minor of the core changed.
// `results-unread` of `kpi.json` counts the snapshots with no read on the minor of the engine, so a read of a patch adds nothing.
// A patch read also shares the concurrency group of `Screen` with the read of its minor, and it cancels that read.
// The script writes `due=true` or `due=false` to standard output, for `GITHUB_OUTPUT`. The reason goes to standard error.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The decision of the read after a release, with its reason in one sentence. */
export interface ReadDue {
  readonly due: boolean;
  readonly why: string;
}

/** This function gives the major and the minor of a version as `<major>.<minor>`, or `undefined` for a text that is not a version. */
const minorOf = (version: string): string | undefined => /^(\d+\.\d+)\.\d+(?:[-+].*)?$/.exec(version)?.[1];

/**
 * This function tells if a release of the core needs a read of the verdict snapshots.
 * A release inside the same minor needs none. A version that is not known gives a read, because a needless read is better than no read.
 */
export function readDue(before: string, now: string): ReadDue {
  if (before === now) return { due: false, why: `The version of the core did not change from ${now}, so no read starts.` };
  const [a, b] = [minorOf(before), minorOf(now)];
  if (a === undefined || b === undefined) return { due: true, why: `The core changed from "${before}" to "${now}", and one of them is not a version, so a read starts.` };
  if (a === b) return { due: false, why: `The core changed from ${before} to ${now} in the minor ${b}, so no read starts.` };
  return { due: true, why: `The core changed from the minor ${a} to ${now}, so a read starts.` };
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name: string): string => args[args.indexOf(name) + 1] ?? "";
  if (!args.includes("--before") || !args.includes("--now")) throw new Error("The script needs --before <version> and --now <version>.");
  const { due, why } = readDue(opt("--before"), opt("--now"));
  process.stdout.write(`due=${due}\n`);
  process.stderr.write(`${why}\n`);
}
