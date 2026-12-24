import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verdictReadsOf } from "./kpi-files.ts";
import { siteKpiInput } from "./kpi.ts";
import type { VerifiedRead } from "./results-data.ts";
import { RESULT_FILES } from "./results-files.ts";
import { newestSnapshots, readLandedSnapshots, VERDICT_REF } from "./verdict-branch.ts";

const CORE = "0.22.0";
const stamp = (run: number, core: string): VerifiedRead => ({ core, run, commit: "b".repeat(40), date: "2026-12-21" });

/** This function gives the text of a snapshot in the form of the committed files, with one row. */
function snapshot(pooled: number, verified?: VerifiedRead): string {
  const row = { strategy: "a", guard: "R1", measure: "route.crossings", label: "worse", old: "worse", stratified: -1, pooled, p: 0.5, families: [{ family: "f", n: 1, mean: -1, sign: -1 }], breadth: { against: 1, of: 1, ties: 0 } };
  const header = { set: "screen-v1", step: "router", base: "shared", level: 0.05, run: 100, commit: "a".repeat(40), date: "2026-11-13", core: "0.18.0", ...(verified ? { verified } : {}) };
  const lines = Object.entries(header).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`);
  return `{\n${lines.join("")}  "rows": [\n    ${JSON.stringify(row)}\n  ]\n}\n`;
}

describe("the stamps of the branch verdict-data (STAMP-PR)", () => {
  const FILE = "screen-v1-router.json";
  let root = "";
  const git = (...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const write = (file: string, text: string): void => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const lag = (): number | undefined =>
    siteKpiInput({ date: "2026-12-21", core: CORE }, CORE, () => true, { demoComplete: true, coverageCells: 1, ...verdictReadsOf(newestSnapshots(root).snapshots) })?.measures.find((m) => m.id === "results-lag")?.value;

  /** This function commits a snapshot in the root of a tree, as the branch has it, and puts the ref of the branch on that commit. */
  function land(text: string): void {
    write(FILE, text);
    write("README.md", "This file is not a snapshot.");
    git("add", "-A");
    git("-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "--no-verify", "-m", "verdicts");
    git("update-ref", VERDICT_REF, "HEAD");
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "verdict-branch-"));
    git("init", "-q");
    write(join(RESULT_FILES.verdicts, FILE), snapshot(-1, stamp(200, "0.19.0")));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("keeps the committed stamp in a checkout with no branch, and the line tells it", () => {
    expect(readLandedSnapshots(root)).toBeUndefined();
    expect(newestSnapshots(root).line).toContain("no branch verdict-data");
    expect(lag()).toBe(3);
  });

  it("counts a later stamp of the branch with no commit of it", () => {
    land(snapshot(-1, stamp(300, CORE)));
    expect(readLandedSnapshots(root)?.map((f) => f.name)).toEqual([FILE]);
    expect(newestSnapshots(root).line).toContain("1 of 1 verdict snapshots");
    expect(lag()).toBe(0);
  });

  it("does not count a stamp for a snapshot whose rows changed after the read", () => {
    land(snapshot(-2, stamp(300, CORE)));
    expect(newestSnapshots(root).snapshots.map((s) => s.status)).toEqual(["other rows"]);
    expect(lag()).toBe(3);
  });
});
