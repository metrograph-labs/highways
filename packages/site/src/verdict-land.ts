// The rules of the branch `verdict-data`. A full read of `Screen` lands its stamped snapshots on that branch, and the Pages build reads the stamps.
// This module has no access to the file system and to the network, so the scripts and the tests use the same rules.
import { compareReads, parseSnapshot, stampText, type Snapshot, type VerifiedRead } from "./results-data.ts";

/** The name of the branch that holds the snapshots of the newest full read. */
export const VERDICT_BRANCH = "verdict-data";

/** The name and the text of one snapshot. */
export interface SnapshotFile {
  readonly name: string;
  readonly text: string;
}

/** This function gives the run of the last read of a snapshot. The ids of the runs of GitHub Actions increase, so the larger id is the later run. */
const lastRun = (s: Snapshot): number => s.verified?.run ?? s.run;

/**
 * This function gives the reason that a read cannot land, or `undefined` when the read can land.
 *
 * @param stamped - The snapshots of the artifact `stamps-<sha>` of the run.
 * @param run - The run of the workflow `Screen` that made the read.
 * @param current - The snapshots that the branch holds. The list is empty before the first landing.
 */
export function landFault(stamped: readonly SnapshotFile[], run: number, current: readonly SnapshotFile[]): string | undefined {
  if (stamped.length === 0) return "The artifact has no snapshots.";
  for (const f of stamped) {
    const read = parseSnapshot(f.text, f.name).verified;
    if (read?.run !== run) return `The snapshot ${f.name} has no stamp of run ${run}.`;
  }
  // A run that starts again lands an older read than the branch holds. The job stops, so the page does not go back in time.
  const newest = Math.max(0, ...current.map((f) => lastRun(parseSnapshot(f.text, f.name))));
  if (newest >= run) return `The branch holds run ${newest}, which is not older than run ${run}.`;
  return undefined;
}

/** The result of the overlay of one committed snapshot. The text changes only with the status `stamped`. */
export interface OverlayOutcome extends SnapshotFile {
  /** `other rows` tells that the committed rows changed after the read, so the stamp of the read is not for them. */
  readonly status: "stamped" | "not later" | "other rows" | "no read";
}

/** This function gives the stamp of a landed snapshot when it is for the committed snapshot, or else the reason that it is not. */
function landedRead(committed: Snapshot, landed: Snapshot): VerifiedRead | "not later" | "other rows" | "no read" {
  if (landed.verified === undefined) return "no read";
  if (landed.verified.run <= lastRun(committed)) return "not later";
  if ((["set", "step", "base", "level"] as const).some((key) => committed[key] !== landed[key])) return "other rows";
  return compareReads(committed, landed).length > 0 ? "other rows" : landed.verified;
}

/**
 * This function writes the later stamps of the branch into the committed snapshots.
 * The rows always come from the committed file. The branch gives a stamp only, and only for a snapshot with the same rows.
 * Thus a pull request that changes a row does not get the stamp of a read of the old rows.
 */
export function overlayStamps(committed: readonly SnapshotFile[], landed: readonly SnapshotFile[]): OverlayOutcome[] {
  const byName = new Map(landed.map((f) => [f.name, f.text]));
  return committed.map(({ name, text }) => {
    const other = byName.get(name);
    if (other === undefined) return { name, text, status: "no read" };
    const snapshot = parseSnapshot(text, name);
    const read = landedRead(snapshot, parseSnapshot(other, `${name} of the branch`));
    if (typeof read === "string") return { name, text, status: read };
    return { name, text: stampText(text, snapshot, { ...snapshot, ...read }), status: "stamped" };
  });
}
