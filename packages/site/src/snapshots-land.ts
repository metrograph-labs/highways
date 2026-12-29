// The plan of the landing of one full read of `Screen` on the committed snapshots.
// This module has no access to the file system. `scripts/snapshots-land.ts` reads the files, starts the checks and writes the result.
import { compareReads, parseSnapshot, stampText, type ReadDiff } from "./results-data.ts";
import type { SnapshotFile } from "./verdict-land.ts";

/** One snapshot of the landing. */
export interface LandedSnapshot extends SnapshotFile {
  /** `stamped` tells that only the stamp changes. `new` tells that a row moved, so the read is the new snapshot. */
  readonly status: "stamped" | "new";
  /** The rows that differ from the committed snapshot. The list is empty for a stamped snapshot. */
  readonly diffs: readonly ReadDiff[];
  /** The path of the read in the artifact folder. The records of a new snapshot are next to it. */
  readonly from: string;
}

/** The plan of a landing: the run, its core, and each committed snapshot with its new text. */
export interface LandingPlan {
  readonly run: number;
  readonly core: string;
  readonly snapshots: readonly LandedSnapshot[];
}

/**
 * This function gives the new text of each committed snapshot from the reads of one run.
 * A read with the same rows gives its stamp to the snapshot. A read with a row that differs becomes the snapshot.
 * It throws an error with each fault. A fault is a snapshot with no read, a folder with two runs, or a later committed read.
 *
 * @param committed - The snapshots of the main branch.
 * @param reads - Each `verdict.json` of the run, with its path as the name.
 */
export function landingPlan(committed: readonly SnapshotFile[], reads: readonly SnapshotFile[]): LandingPlan {
  const parsed = reads.map((r) => ({ ...r, read: parseSnapshot(r.text, r.name) }));
  const first = parsed[0]?.read;
  if (first === undefined) throw new Error("The folder has no verdict.json, so no snapshot has a read.");
  const faults: string[] = [];
  const runs = [...new Set(parsed.map((p) => p.read.run))];
  if (runs.length > 1) faults.push(`the folder has the reads of ${runs.length} runs: ${runs.join(", ")}`);
  const snapshots = committed.flatMap(({ name, text }): LandedSnapshot[] => {
    const old = parseSnapshot(text, name);
    const found = parsed.filter((p) => p.read.set === old.set && p.read.step === old.step);
    const [hit] = found;
    if (hit === undefined || found.length > 1) {
      faults.push(`${name}: the run has ${found.length} reads of it, not 1`);
      return [];
    }
    const last = old.verified?.run ?? old.run;
    if (last > hit.read.run) {
      faults.push(`${name}: the committed read is of the later run ${last}`);
      return [];
    }
    const diffs = compareReads(old, hit.read);
    // A second landing of the run that made the rows changes nothing.
    if (diffs.length === 0) return [{ name, status: "stamped", diffs, from: hit.name, text: old.run === hit.read.run ? text : stampText(text, old, hit.read) }];
    return [{ name, status: "new", diffs, from: hit.name, text: hit.text }];
  });
  if (faults.length > 0) throw new Error(`The read cannot land.\n${faults.map((f) => `- ${f}`).join("\n")}`);
  return { run: first.run, core: first.core, snapshots };
}

/** This function gives the report of a landing as Markdown: a table of the snapshots, then each row that moved. A moved label has its own mark. */
export function landingText(plan: LandingPlan): string {
  const fresh = plan.snapshots.filter((s) => s.status === "new");
  const moved = fresh.flatMap((s) => s.diffs.map((d) => ({ name: s.name, ...d })));
  const labels = moved.filter((d) => d.fields.includes("label")).length;
  return [
    `Run ${plan.run} on core ${plan.core}: ${plan.snapshots.length - fresh.length} snapshots get its stamp, and ${fresh.length} are new.`,
    "",
    "| Snapshot | Result |",
    "|---|---|",
    ...plan.snapshots.map((s) => `| \`${s.name}\` | ${s.status === "new" ? `new, ${s.diffs.length} rows differ` : "the same rows, stamped"} |`),
    ...(moved.length === 0 ? [] : ["", `${moved.length} rows differ, and ${labels} of them have a new label.`, "", ...moved.map((d) => `- \`${d.name}\` ${d.key}: ${d.fields.join(", ")}`)]),
  ].join("\n");
}
