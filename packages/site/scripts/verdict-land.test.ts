// The path of a read from the artifact of `Screen` to the files of the Pages build, on a repository in a temporary folder.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseSnapshot, stampText } from "../src/results-data.ts";
import { RESULT_FILES, snapshotFiles } from "../src/results-files.ts";
import { snapshotsOf } from "../src/snapshot-files.ts";
import { VERDICT_BRANCH } from "../src/verdict-land.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
/** A run id that is later than each committed read. */
const RUN = 9_000_000_000_000;
// A git hook sets variables such as GIT_DIR. They point to the repository of the hook, not to the temporary repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));

let dir = "";
let work = "";
const git = (cwd: string, ...args: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...args], { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const script = (name: string, ...args: string[]): string => execFileSync(process.execPath, [join(ROOT, "packages/site/scripts", name), ...args], { cwd: work, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** This function writes the artifact of a full read of the committed snapshots. */
function artifact(run: number): string {
  const out = join(dir, `stamps-${run}`);
  mkdirSync(out);
  for (const f of snapshotFiles(ROOT)) {
    const s = parseSnapshot(f.text, f.name);
    writeFileSync(join(out, f.name), stampText(f.text, s, { ...s, run, commit: "c".repeat(40), date: "2027-01-01", core: "0.21.0" }));
  }
  return out;
}

/** This function lands a read on the branch of the remote, with the same steps as the workflow. */
function land(run: number): void {
  const tree = join(dir, `tree-${run}`);
  git(dir, "clone", "-q", "--branch", VERDICT_BRANCH, join(dir, "origin.git"), tree);
  script("verdict-land.ts", artifact(run), tree, String(run));
  git(tree, "add", ".");
  git(tree, "commit", "-q", "-m", "read");
  git(tree, "push", "-q", "origin", `HEAD:refs/heads/${VERDICT_BRANCH}`);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "verdict-land-"));
  work = join(dir, "work");
  git(dir, "init", "-q", "--bare", "origin.git");
  mkdirSync(join(work, RESULT_FILES.verdicts), { recursive: true });
  git(work, "init", "-q");
  git(work, "remote", "add", "origin", join(dir, "origin.git"));
  for (const f of snapshotFiles(ROOT)) cpSync(join(ROOT, RESULT_FILES.verdicts, f.name), join(work, RESULT_FILES.verdicts, f.name));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** This function makes the branch on the remote with no snapshot. */
function emptyBranch(): void {
  const seed = join(dir, "seed");
  git(dir, "init", "-q", seed);
  git(seed, "commit", "-q", "--allow-empty", "-m", "seed");
  git(seed, "push", "-q", join(dir, "origin.git"), `HEAD:refs/heads/${VERDICT_BRANCH}`);
}

describe("the landing of a read", () => {
  const runs = (): number[] => [...new Set(snapshotFiles(work).map((f) => parseSnapshot(f.text, f.name).verified?.run ?? 0))];

  it("keeps the committed stamps before the first landing", () => {
    expect(script("verdict-overlay.ts")).toMatch(/gives nothing/);
    expect(snapshotFiles(work)).toEqual(snapshotFiles(ROOT));
  });

  it("gives each committed snapshot the stamp of the newest read, and keeps the rows", () => {
    emptyBranch();
    land(RUN);
    land(RUN + 1);
    const count = snapshotFiles(ROOT).length;
    expect(script("verdict-overlay.ts")).toContain(`${count} of ${count} verdict snapshots`);
    expect(runs()).toEqual([RUN + 1]);
    const rows = (root: string): unknown[] => snapshotFiles(root).map((f) => parseSnapshot(f.text, f.name).rows);
    expect(rows(work)).toEqual(rows(ROOT));
  }, 30_000);

  it("does not land an older read, and leaves the branch as it is", () => {
    emptyBranch();
    land(RUN);
    const tree = join(dir, `tree-${RUN}`);
    const before = snapshotsOf(tree);
    expect(() => script("verdict-land.ts", artifact(RUN - 1), tree, String(RUN - 1))).toThrow(/holds run/);
    expect(snapshotsOf(tree)).toEqual(before);
  }, 30_000);

  it("leaves a snapshot whose rows changed after the read", () => {
    emptyBranch();
    land(RUN);
    const name = snapshotFiles(ROOT)[0]!.name;
    const path = join(work, RESULT_FILES.verdicts, name);
    const text = readFileSync(path, "utf8").replace(/"stratified":[^,]+,/, '"stratified":12345,');
    writeFileSync(path, text);
    expect(script("verdict-overlay.ts")).toContain(`- ${name}: other rows`);
    expect(readFileSync(path, "utf8")).toBe(text);
  }, 30_000);
});
