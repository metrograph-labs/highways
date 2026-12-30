// The path of one finished run of `Screen` to the committed records, on a copy of the repository in a temporary folder.
// The test takes the newest read of this branch away from the copy, gives the run back as artifacts, and compares the result with this branch.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseSnapshot, stampText } from "../src/results-data.ts";
import { RESULT_FILES, snapshotFiles } from "../src/results-files.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CLAIMS = "packages/core/scripts/data/route-pairs/claims.json";
const committed = snapshotFiles(ROOT).map((f) => ({ ...f, snapshot: parseSnapshot(f.text, f.name) }));
/** The run of the newest read of this branch. */
const RUN = Math.max(...committed.map((c) => c.snapshot.verified?.run ?? c.snapshot.run));
/** The read of that run: its core, its commit and its date. */
const READ = committed.map(({ snapshot: s }) => (s.run === RUN ? s : { ...s, ...s.verified })).find((s) => s.run === RUN)!;
/** The snapshots whose rows come from that run. Each other snapshot has only its stamp. */
const fresh = committed.filter((c) => c.snapshot.run === RUN);
const recordsOf = (name: string): string => join(RESULT_FILES.verdicts, "records", `${RUN}-${name.replace(/\.json$/u, ".jsonl.gz")}`);
/** The new snapshot with the smallest record file. It lands in full. A read of the other new ones is already on the branch, so it changes nothing. */
const moved = fresh.map((c) => ({ ...c, size: statSync(join(ROOT, recordsOf(c.name))).size })).sort((a, b) => a.size - b.size)[0];
const unstamped = (text: string): string => text.replace(/^ {2}"verified": .*\n/mu, "");
const withHead = (text: string, head: Readonly<Record<string, unknown>>): string =>
  Object.entries(head).reduce((t, [key, value]) => t.replace(new RegExp(`^ {2}"${key}": .*\\n`, "mu"), () => `  "${key}": ${JSON.stringify(value)},\n`), text);

let work = "";
let artifacts = "";
const text = (file: string, root = work): string => readFileSync(join(root, file), "utf8");
const folderOf = (name: string): string => join(artifacts, `screen-${name.replace(/\.json$/u, "")}-none-0-0-${READ.commit}`);
const land = (): { status: number | null; out: string; err: string } => {
  const run = spawnSync(process.execPath, ["packages/site/scripts/snapshots-land.ts", artifacts], { cwd: work, encoding: "utf8" });
  return { status: run.status, out: run.stdout, err: run.stderr };
};
/** The text of each file that the command can write, and the names of the record files and the change notes. */
const state = (): Record<string, string> => ({
  ...Object.fromEntries(snapshotFiles(work).map((f) => [f.name, f.text])),
  records: readdirSync(join(work, RESULT_FILES.verdicts, "records")).sort().join(),
  notes: readdirSync(join(work, ".changeset")).sort().join(),
  claims: text(CLAIMS),
  queue: text(RESULT_FILES.queue),
});

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "snapshots-land-test-"));
  work = join(dir, "work");
  artifacts = join(dir, "run");
  const kept = (from: string): boolean => !["node_modules", "build", "sweeps", "tune", "coverage"].includes(basename(from)) && !from.endsWith(".test.ts");
  for (const part of ["packages/core/src", "packages/core/scripts", "packages/core/package.json", "packages/site/src", "packages/site/scripts", "packages/site/package.json", "docs/research", "package.json", ".changeset"]) {
    mkdirSync(dirname(join(work, part)), { recursive: true });
    cpSync(join(ROOT, part), join(work, part), { recursive: true, filter: kept });
  }
  for (const part of ["packages/core", "packages/site"]) symlinkSync(join(ROOT, part, "node_modules"), join(work, part, "node_modules"));

  const { run, commit, date, core } = READ;
  for (const c of committed) {
    const plain = unstamped(c.text);
    mkdirSync(folderOf(c.name), { recursive: true });
    writeFileSync(join(folderOf(c.name), "verdict.json"), fresh.includes(c) ? plain : withHead(plain, { run, commit, date, core }));
    writeFileSync(join(work, RESULT_FILES.verdicts, c.name), plain);
  }
  if (moved !== undefined) {
    // Before the landing, this snapshot has an older run and another value in one row, and the branch has no record file of the run.
    writeFileSync(join(folderOf(moved.name), "screen.jsonl"), gunzipSync(readFileSync(join(ROOT, recordsOf(moved.name)))));
    writeFileSync(join(work, RESULT_FILES.verdicts, moved.name), withHead(unstamped(moved.text), { run: 1 }).replace(/"stratified":[^,]+,/u, '"stratified":12345,'));
    rmSync(join(work, recordsOf(moved.name)));
  }
  writeFileSync(join(work, CLAIMS), "{}\n");
  writeFileSync(join(work, RESULT_FILES.queue), text(RESULT_FILES.queue).replaceAll(`"run": ${RUN}`, '"run": 1'));
});

afterEach(() => rmSync(dirname(work), { recursive: true, force: true }));

describe("the landing of a finished run", () => {
  it("writes the snapshots, the records, the route pairs and the queue of this branch from the run", () => {
    const run = land();
    expect(run.status, run.err).toBe(0);
    const count = moved === undefined ? 0 : 1;
    expect(run.out).toContain(`Run ${RUN} on core ${READ.core}: ${committed.length - count} snapshots get its stamp, and ${count} are new.`);
    // A snapshot of this branch that has no read of the run gets its stamp. Each other one is this branch, byte for byte.
    for (const c of committed) expect(text(join(RESULT_FILES.verdicts, c.name)), c.name).toBe(fresh.includes(c) ? unstamped(c.text) : stampText(c.text, c.snapshot, READ));
    if (moved !== undefined) expect(gunzipSync(readFileSync(join(work, recordsOf(moved.name)))).equals(gunzipSync(readFileSync(join(ROOT, recordsOf(moved.name)))))).toBe(true);
    expect(text(CLAIMS)).toBe(text(CLAIMS, ROOT));
    // The date and the commit of the queue tell the landing, not the rows.
    const queue = (root: string): unknown => ({ ...(JSON.parse(text(RESULT_FILES.queue, root)) as object), date: "", commit: "" });
    expect(queue(work)).toEqual(queue(ROOT));
    expect(text(`.changeset/snapshots-of-run-${RUN}.md`)).toMatch(/^---\n---\n/u);

    const before = state();
    expect(land().status).toBe(0);
    expect(state(), "a second landing of the same run changes no byte").toEqual(before);
  }, 180_000);

  it("changes no file when a snapshot has no read, or when no records prove the new rows", () => {
    const before = state();
    if (moved !== undefined) {
      const lines = join(folderOf(moved.name), "screen.jsonl");
      const records = readFileSync(lines, "utf8");
      // The records of a screen with only the base and one other strategy do not give the rows of the snapshot. Few strategies make the proof short.
      const some = [moved.snapshot.base, moved.snapshot.rows.at(-1)!.strategy].map((s) => `"strategy":"${s}"`);
      writeFileSync(lines, records.split("\n").filter((l) => some.some((s) => l.includes(s))).join("\n"));
      const unproved = land();
      expect(unproved.status).toBe(1);
      expect(unproved.err).toContain("The records do not give the rows of");
      expect(state()).toEqual(before);
      rmSync(lines);
      expect(land().err).toContain(`${moved.name}: the artifact has no screen.jsonl`);
      expect(state()).toEqual(before);
      writeFileSync(lines, records);
    }
    // The first test proves the records. Here a small program writes the proved file in place of a second proof, because a proof takes most of the time of a landing.
    if (moved !== undefined) {
      const proved = JSON.stringify(join(ROOT, recordsOf(moved.name)));
      writeFileSync(join(work, "packages/core/scripts/verdict-records.ts"), `import { copyFileSync } from "node:fs";\ncopyFileSync(${proved}, process.argv[process.argv.indexOf("--out") + 1]!);\n`);
    }
    // A step after the snapshots fails, so the command puts each file back.
    for (const script of ["route-pairs-claims.ts", "queue.ts"]) {
      const file = join(work, "packages/core/scripts", script);
      const source = readFileSync(file, "utf8");
      writeFileSync(file, 'throw new Error("no record");\n');
      expect(land().status, script).toBe(1);
      expect(state(), script).toEqual(before);
      writeFileSync(file, source);
    }
    const last = committed.at(-1)!;
    rmSync(folderOf(last.name), { recursive: true });
    const unread = land();
    expect(unread.status).toBe(1);
    expect(unread.err).toContain(`${last.name}: the run has 0 reads of it, not 1`);
    expect(state()).toEqual(before);
  }, 180_000);
});
