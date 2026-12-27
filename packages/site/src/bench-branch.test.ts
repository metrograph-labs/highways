import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BENCH_REF, newestRecord, readBranchRecord } from "./bench-branch.ts";
import type { BenchMeta } from "./bench-label.ts";
import { metaOfRun } from "./bench-land.ts";
import { benchRow } from "./bench-rows.test-util.ts";
import { siteKpiInput } from "./kpi.ts";

const SHA = "a".repeat(40);
const night = (day: string, core: string): BenchMeta => metaOfRun({ run: Number(day.slice(-2)), sha: SHA, time: `${day}T11:00:00Z`, core, max: 100000 });

/** This function gives the results lag of the site for a benchmark record, with one verdict that has a read on the core of the engine. */
const lagOf = (meta: BenchMeta, core: string): number | undefined =>
  siteKpiInput(meta, core, () => true, { demoComplete: true, coverageCells: 1, verdictReads: [core] })?.measures.find((m) => m.id === "results-lag")?.value;

describe("the record of the branch bench-data (LAG-BENCH-DATA)", () => {
  let root = "";
  const git = (...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

  /** This function commits a record and puts the ref of the branch on that commit. */
  function land(meta: BenchMeta, rows: unknown): void {
    writeFileSync(join(root, "bench-meta.json"), JSON.stringify(meta));
    writeFileSync(join(root, "bench.json"), JSON.stringify(rows));
    git("add", "-A");
    git("-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "--no-verify", "-m", "bench");
    git("update-ref", BENCH_REF, "HEAD");
  }

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "bench-branch-"));
    git("init", "-q");
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("gives nothing for a checkout with no branch, so the committed snapshot stays and the line tells it", () => {
    expect(readBranchRecord(root)).toBeUndefined();
    const committed = night("2026-12-01", "0.18.0");
    expect(newestRecord(committed, readBranchRecord(root))).toEqual({ meta: committed, source: "committed", line: expect.stringContaining("the committed snapshot stays") });
  });

  it("gives the lag from a record on the branch that is newer than the committed copy", () => {
    const committed = night("2026-12-01", "0.17.0");
    land(night("2026-12-21", "0.20.0"), [benchRow()]);
    const newest = newestRecord(committed, readBranchRecord(root));
    expect(newest.source).toBe("branch");
    expect(newest.line).toContain("run 21");
    // The committed copy is 3 minors behind the engine. The record of the branch is on its minor.
    expect(lagOf(committed, "0.20.0")).toBe(3);
    expect(lagOf(newest.meta, "0.20.0")).toBe(0);
  });

  it("keeps a committed copy that is later than the branch", () => {
    const committed = night("2026-12-22", "0.20.0");
    expect(newestRecord(committed, readBranchRecord(root))).toMatchObject({ meta: committed, source: "committed" });
  });

  it("refuses a bad record on the branch", () => {
    land(night("2026-12-23", "0.20.0"), [benchRow({ quality: {} })]);
    expect(() => newestRecord(night("2026-12-01", "0.20.0"), readBranchRecord(root))).toThrow(/holds a bad record[^]*\$\[0\]\.quality\.ink is undefined/);
  });

  it("keeps a committed copy that is later than a bad record, and the line names the field, so a new field of the reader does not stop the build", () => {
    land(night("2026-12-23", "0.20.0"), [benchRow({ ms: undefined })]);
    const committed = night("2026-12-24", "0.20.0");
    const newest = newestRecord(committed, readBranchRecord(root));
    expect(newest).toMatchObject({ meta: committed, source: "committed" });
    expect(newest.line).toContain("$[0].ms is undefined");
  });

  it("refuses a record with no valid time, because its age is not known", () => {
    land({ ...night("2026-12-23", "0.20.0"), time: "soon" }, [benchRow()]);
    expect(() => newestRecord(night("2026-12-24", "0.20.0"), readBranchRecord(root))).toThrow(/\$\.time is/);
  });
});
