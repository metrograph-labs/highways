import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gateRecord, readGateRecord, type GateRecordCase } from "@mark1russell7/rigor-bench";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WORK_WEIGHTS } from "../../src/work.ts";
import { cellCase } from "../bench-heap-rows.ts";
import { heapCases, judgeHeap, limitsOf, type HeapRead } from "../heap-rows.ts";
import { FIXED_LIMIT, GATE_ROUTER, GATE_SCHEMA, type GateRun } from "../sections-gate-verdict.ts";
import { FIT_FILE, scaleRecords, slowWindow } from "./flip.ts";
import { sectionsCases } from "./lines.ts";
import { parityCases, parityOf } from "./parity.ts";
import { fitCases, keptCases, WINDOW_LIMIT, workFit, type FitPoint } from "./work-fit.ts";

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const outcomeOf = (cases: readonly GateRecordCase[]): string => gateRecord({ gate: "test", at: new Date(0), cases }).outcome;
const FIT = readFileSync(here(`../${FIT_FILE}`), "utf8");
const fitOf = (text: string) => workFit(text.split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as FitPoint), WORK_WEIGHTS);

describe("the record cases of the heap gates", () => {
  const runs: HeapRead[] = [{ liveMb: 10, rssMb: 200, allocMb: 1000 }, { liveMb: 10.5, rssMb: 204, allocMb: 1002 }];
  const limits = limitsOf(runs);
  const cases = (read: HeapRead | undefined, error = ""): GateRecordCase[] => heapCases("corners", read, limits, judgeHeap(runs, read, error));

  it("keep the value and the limit of each measure, also for a pass", () => {
    expect(cases({ liveMb: 10.2, rssMb: 201, allocMb: 1001 })).toEqual([
      { case: "corners, peak live data", outcome: "pass", value: 10.2, limit: limits.liveMb, unit: "MB" },
      { case: "corners, allocated", outcome: "pass", value: 1001, limit: limits.allocMb, unit: "MB" },
      { case: "corners, peak RSS", outcome: "pass", value: 201, limit: limits.rssMb, unit: "MB" },
    ]);
  });

  it("have the outcome of the gate for each read", () => {
    const reads: [HeapRead | undefined, string][] = [
      [{ liveMb: limits.liveMb, rssMb: limits.rssMb!, allocMb: limits.allocMb }, ""],
      [{ liveMb: limits.liveMb + 0.1, rssMb: 200, allocMb: 1000 }, ""],
      [{ liveMb: 10, rssMb: limits.rssMb! + 1, allocMb: 1000 }, ""],
      [{ liveMb: 10, rssMb: 200, allocMb: limits.allocMb + 1 }, ""],
      [{ liveMb: 10, rssMb: 200, allocMb: 1000 }, "stopped (1)"],
      [undefined, "stopped (134)"],
    ];
    expect(reads.map(([read, error]) => outcomeOf(cases(read, error)))).toEqual(["pass", "block", "block", "block", "block", "no read"]);
  });

  it("have no peak where the peak has no limit, and no limit for a router with no run", () => {
    const wide = [{ liveMb: 10, rssMb: 200, allocMb: 1000 }, { liveMb: 10, rssMb: 300, allocMb: 1000 }];
    expect(heapCases("gaps", wide[1], limitsOf(wide), judgeHeap(wide, wide[1], "")).map((c) => c.case)).toEqual(["gaps, peak live data", "gaps, allocated"]);
    expect(heapCases("new", runs[0], undefined, judgeHeap(null, runs[0], ""))).toEqual([{ case: "new", outcome: "no read", value: 1000, unit: "MB" }]);
  });

  it("keep the cap of a cell of the bench", () => {
    expect(cellCase("plugs:run", { outcome: "beyond", why: "x" }, 90)).toEqual({ case: "plugs:run", outcome: "beyond", limit: 90, unit: "MB" });
  });
});

describe("the record cases of the parity", () => {
  it("count the records that moved", () => {
    const base = scaleRecords();
    const head = base.map((r, i) => (i === 5 ? { ...r, measures: { "route.crossings": 100 } } : r));
    expect(parityCases(parityOf(base, head, base))).toEqual([
      { case: "the records of shared", outcome: "pass", value: 0, limit: 0, unit: "records" },
      { case: "the records of corners", outcome: "beyond", value: 1, limit: 0, unit: "records" },
    ]);
    expect(parityCases(parityOf(base, base, head))[1]).toEqual({ case: "the records of corners", outcome: "no read" });
    expect(outcomeOf(parityCases(parityOf([], base, undefined)))).toBe("no read");
  });
});

describe("the record cases of the search work", () => {
  it("read the limit that decides, and not the limit of the warning", () => {
    const cases = fitCases(fitOf(FIT));
    expect(outcomeOf(cases)).toBe("pass");
    expect(cases.slice(1).map((c) => c.limit)).toEqual(cases.slice(1).map(() => WINDOW_LIMIT));
    for (const c of cases) expect(c.value! <= c.limit!, c.case).toBe(true);
    const slow = fitCases(fitOf(slowWindow(FIT, 250, 2.5)));
    expect(slow.filter((c) => c.outcome === "beyond").every((c) => c.value! > c.limit!)).toBe(true);
    expect(outcomeOf(slow)).toBe("block");
    expect(outcomeOf(fitCases(workFit([], WORK_WEIGHTS)))).toBe("no read");
  });

  it("count the searches with kept routes that differ", () => {
    expect([keptCases(0, 0), keptCases(8, 0), keptCases(8, 1)].map(outcomeOf)).toEqual(["no read", "pass", "block"]);
  });
});

describe("the record cases of the sections gate", () => {
  it("give a no read for a run that timed no arm, with the limit of the fixed base", () => {
    const run = { schema: GATE_SCHEMA, attempt: 1, fixture: "a board", router: GATE_ROUTER, rounds: 10, report: null, home: null, fixedCheck: null, skipped: null } as unknown as GateRun;
    const cases = sectionsCases(run);
    expect(cases.map((c) => [c.outcome, c.value, c.limit])).toEqual([["no read", undefined, undefined], ["no read", undefined, FIXED_LIMIT]]);
    expect(outcomeOf(cases)).toBe("no read");
  });
});

describe("the scripts of the gates", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "gate-records-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const run = (records: string, script: string, ...args: string[]): number | null =>
    spawnSync(process.execPath, [here(`../${script}`), ...args], { env: { ...process.env, GATE_RECORD_DIR: records, GITHUB_STEP_SUMMARY: "", GITHUB_ACTIONS: "" }, stdio: "ignore" }).status;
  const keptRecord = (records: string, gate: string) => readGateRecord(JSON.parse(readFileSync(join(records, `${gate}.json`), "utf8")));

  it("keep a record of a pass and of a break, and none without a folder", { timeout: 60_000 }, () => {
    const file = (name: string, rows: readonly unknown[]): string => {
      writeFileSync(join(dir, name), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
      return join(dir, name);
    };
    const rows = scaleRecords();
    const base = file("base.jsonl", rows);
    const head = file("head.jsonl", rows.map((r, i) => (i === 5 ? { ...r, measures: { "route.crossings": 100 } } : r)));
    const [passed, broken] = [join(dir, "passed"), join(dir, "broken")];
    expect(run(passed, "scale-screen.ts", base, "--", base, "--", base)).toBe(0);
    expect(keptRecord(passed, "scale-parity")).toMatchObject({ outcome: "pass", enforced: true });
    expect(run(broken, "scale-screen.ts", base, "--", head, "--", base)).toBe(1);
    expect(keptRecord(broken, "scale-parity")).toMatchObject({ outcome: "block", enforced: true });
    writeFileSync(join(dir, "slow.jsonl"), slowWindow(FIT, 250, 2.5));
    expect(run(passed, "search-work.ts", "--points", here(`../${FIT_FILE}`))).toBe(0);
    expect(keptRecord(passed, "search-work").outcome).toBe("pass");
    expect(run(broken, "search-work.ts", "--points", join(dir, "slow.jsonl"))).toBe(1);
    expect(keptRecord(broken, "search-work").outcome).toBe("block");
    expect(run("", "scale-screen.ts", base, "--", base, "--", base)).toBe(0);
    expect(existsSync("scale-parity.json")).toBe(false);
  });
});
