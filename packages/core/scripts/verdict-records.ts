// The records behind the verdict snapshots: `node scripts/verdict-records.ts <screen.jsonl> --for <snapshot> [--out <file>]`.
// GitHub keeps the artifact of a run for 90 days, and a snapshot lives longer. So this repository keeps the records of each snapshot.
// The script writes `docs/research/verdicts/records/<run>-<set>-<step>.jsonl.gz`. The run, the set and the step come from the header of the snapshot. The run of a local screen is `local-<date>`.
// A line keeps only the fields that `screen-verdict.ts` reads. The full record of a screen has about 60 measures, and a verdict reads at most 7 of them.
// The script reads the rows from the full records and from the small records before it writes a file. A difference in one bit of a row stops it.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { OVERLAP_BASE, OVERLAP_LIMITS, NO_LANES_ROUTERS } from "../src/bench/measures/overlap.ts";
import { parseLines, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { measureByName } from "../src/bench/screen/measures.ts";
import { checkRows, GUARDS, recordsText, snapshotRows, type StoredSnapshot } from "./screen-verdict.ts";

/** The fields of a record that a verdict reads. */
export type VerdictRecord = Pick<LayoutRecord, "step" | "strategy" | "set" | "input" | "seed" | "measures" | "hard" | "skipped">;

/** The names of the measures that a verdict of a step reads: the guards, the flag of an estimate and the limits of the overlap. */
export function verdictMeasures(step: string): string[] {
  const guards = (GUARDS[step] ?? []).map((g) => g.name);
  const flags = guards.map((name) => measureByName(name)?.estimatedBy).filter((name) => name !== undefined);
  return [...new Set([...guards, ...flags])];
}

/** This function gives the small form of a record. It keeps the measures in `names`. A router of the limits of the overlap also keeps the measures of these limits. */
export function verdictRecord(record: LayoutRecord, names: readonly string[]): VerdictRecord {
  const limited = record.strategy === OVERLAP_BASE || NO_LANES_ROUTERS.includes(record.strategy);
  const keep = limited ? [...names, ...OVERLAP_LIMITS.map((l) => l.name)] : names;
  const measures: Record<string, number> = {};
  for (const name of keep) if (record.measures[name] !== undefined) measures[name] = record.measures[name];
  const through = record.hard["no-pass-through"];
  return {
    step: record.step,
    strategy: record.strategy,
    set: record.set,
    input: record.input,
    seed: record.seed,
    measures,
    hard: through === undefined ? {} : { "no-pass-through": through },
    ...(record.skipped === undefined ? {} : { skipped: record.skipped }),
  };
}

/** This function gives the name of the records of a snapshot in the folder `records`. A second snapshot of the same guards has its word `part` in the name. */
export function recordsName(header: Pick<StoredSnapshot, "run" | "set" | "step" | "guards" | "part">): string {
  return `${header.run}-${header.set}-${header.guards ?? header.step}${header.part === undefined ? "" : `-${header.part}`}.jsonl.gz`;
}

function main(): void {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const [file, snapshotFile] = [args[0], opt("--for")];
  if (file === undefined || file.startsWith("--") || snapshotFile === undefined) {
    console.error("Usage: node scripts/verdict-records.ts <screen.jsonl> --for <snapshot> [--out <file>]");
    process.exit(2);
  }
  const snapshot = JSON.parse(readFileSync(snapshotFile, "utf8")) as StoredSnapshot;
  const names = verdictMeasures(snapshot.guards ?? snapshot.step);
  // A local screen can have more strategies than its snapshot, for example the settings of a parameter. The snapshot tells which records stay.
  const kept = new Set([snapshot.base, ...snapshot.rows.map((r) => r.strategy)]);
  const local = typeof snapshot.run === "string";
  const full = parseLines<LayoutRecord>(recordsText(file)).filter((r) => !local || kept.has(r.strategy));
  const small = full.map((r) => verdictRecord(r, names));
  // The rows read only the fields of `VerdictRecord`. The next check compares them with the rows of the full records.
  const rows = snapshotRows(small as readonly VerdictRecord[] as unknown as readonly LayoutRecord[], snapshot);
  if (JSON.stringify(rows) !== JSON.stringify(snapshotRows(full, snapshot))) throw new Error(`The small records of ${snapshotFile} do not give the rows of the full records.`);
  const { moved, missing } = checkRows(snapshot.rows, rows);
  if (moved.length + missing.length > 0) throw new Error(`The records do not give the rows of ${snapshotFile}: ${[...moved, ...missing].join(", ")}`);
  const out = opt("--out") ?? fileURLToPath(new URL(`../../../docs/research/verdicts/records/${recordsName(snapshot)}`, import.meta.url));
  mkdirSync(dirname(out), { recursive: true });
  const bytes = gzipSync(small.map((r) => `${JSON.stringify(r)}\n`).join(""), { level: 9 });
  writeFileSync(out, bytes);
  console.log(`${out}: ${small.length} records, ${bytes.length} bytes, and the ${snapshot.rows.length} rows hold.`);
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
