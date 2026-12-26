import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isLaterRecord, metaOfRun } from "./bench-land.ts";
import { BENCH_FILES, BENCH_READERS, recordFault } from "./bench-rows.ts";
import { benchRow } from "./bench-rows.test-util.ts";
import { RESULT_FILES } from "./results-files.ts";

const SHA = "a".repeat(40);
const run = (time: string) => metaOfRun({ run: 7, sha: SHA, time, core: "0.14.0", max: 100000 });

describe("metaOfRun", () => {
  it("takes the date from the time of the run", () => {
    expect(run("2026-11-05T03:56:34Z")).toEqual({ run: 7, sha: SHA, date: "2026-11-05", time: "2026-11-05T03:56:34Z", core: "0.14.0", max: 100000 });
  });
});

describe("isLaterRecord", () => {
  const night = run("2026-11-05T03:56:34Z");

  it("takes a later run", () => {
    expect(isLaterRecord(run("2026-11-06T03:56:34Z"), night)).toBe(true);
  });

  it("refuses an older run and the same run, so the page does not go back in time", () => {
    expect(isLaterRecord(run("2026-11-04T03:56:34Z"), night)).toBe(false);
    expect(isLaterRecord(night, night)).toBe(false);
  });

  it("takes a run when the branch is empty, or when the record of the branch has no time", () => {
    expect(isLaterRecord(night, undefined)).toBe(true);
    expect(isLaterRecord(night, { date: "2026-10-28" })).toBe(true);
  });

  it("refuses a record with no valid time", () => {
    expect(isLaterRecord({ date: "2026-11-09" }, night)).toBe(false);
    expect(isLaterRecord({ time: "soon" }, undefined)).toBe(false);
  });
});

describe("recordFault", () => {
  const meta = run("2026-11-05T03:56:34Z");
  const fault = (rows: unknown, facts: unknown = meta): string | undefined => recordFault(JSON.stringify(rows), JSON.stringify(facts));

  it("accepts a record with each field that the pages read, with and without the paired time", () => {
    expect(fault([benchRow(), benchRow({ paired: { ratio: 1.2 } }), benchRow({ more: "a new field" })])).toBeUndefined();
  });

  it("refuses a record with no rows", () => {
    expect(fault([])).toMatch(/bench\.json: the file .*a list with rows/);
    expect(fault({ rows: [] })).toMatch(/bench\.json: the file /);
    expect(recordFault("[", JSON.stringify(meta))).toMatch(/bench\.json: the file is not JSON/);
  });

  it.each(["router", "fixture", "nodes", "edges", "ms", "violations", "quality"])("refuses a row with no %s, and names the row and the field", (field) => {
    expect(fault([benchRow(), benchRow({ [field]: undefined })])).toContain(`bench.json: $[1].${field} is undefined`);
  });

  it.each(["ink", "crossings", "crossingsEstimated", "bends", "detour"])("refuses a row with a null in quality.%s", (field) => {
    const row = benchRow();
    expect(fault([{ ...row, quality: { ...row.quality, [field]: null } }])).toContain(`bench.json: $[0].quality.${field} is null`);
  });

  it("refuses a paired time with no number", () => {
    expect(fault([benchRow({ paired: { ratio: "1.2" } })])).toContain("$[0].paired.ratio is string, not number");
  });

  it.each([
    ["run", 0],
    ["sha", "abc"],
    ["date", "soon"],
    ["time", "soon"],
    ["core", "local"],
  ])("refuses a bad %s of the meta, and names it", (field, bad) => {
    expect(fault([benchRow()], { ...meta, [field]: bad })).toContain(`bench-meta.json: $.${field} is`);
    expect(fault([benchRow()], { ...meta, [field]: undefined })).toContain(`bench-meta.json: $.${field} is undefined`);
  });

  it("tells the order of the steps for a new field, so a change of the reader does not wait for a run that cannot start", () => {
    expect(fault([benchRow({ ms: null })])).toMatch(/the reader first accepts a file without the field/);
  });
});

describe("the committed record", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));

  it.each(BENCH_FILES)("has no fault in %s, so a build with no branch serves a file that the pages can read", (name) => {
    expect(BENCH_READERS[name](readFileSync(join(root, RESULT_FILES.bench, name), "utf8"))).toEqual([]);
  });
});

describe("the script of the job land", () => {
  const script = fileURLToPath(new URL("../scripts/bench-land.ts", import.meta.url));
  let tree = "";
  beforeAll(() => {
    tree = mkdtempSync(join(tmpdir(), "bench-land-"));
  });
  afterAll(() => rmSync(tree, { recursive: true, force: true }));

  /** This function starts the script on the rows, as the workflow `Bench` does. */
  function land(rows: unknown): { status: number | null; text: string } {
    const file = join(tree, "record.json");
    writeFileSync(file, JSON.stringify(rows));
    const child = spawnSync(process.execPath, [script, file, tree, "7", SHA, "2026-11-05T03:56:34Z", "0.14.0", "100000"], { encoding: "utf8" });
    return { status: child.status, text: `${child.stdout}${child.stderr}` };
  }

  it("refuses a record with a field that the page cannot read, names the field and writes no file", () => {
    const { status, text } = land([benchRow(), benchRow({ ms: null })]);
    expect(status).not.toBe(0);
    expect(text).toContain("bench.json: $[1].ms is null, not number");
    for (const name of BENCH_FILES) expect(existsSync(join(tree, name))).toBe(false);
  }, 30_000);

  it("lands a good record with its two files", () => {
    expect(land([benchRow()])).toMatchObject({ status: 0, text: expect.stringContaining("Run 7 lands on the core 0.14.0.") });
    expect(recordFault(readFileSync(join(tree, "bench.json"), "utf8"), readFileSync(join(tree, "bench-meta.json"), "utf8"))).toBeUndefined();
  }, 30_000);
});
