// The tests of the kept records of the verdict snapshots: the small form of a record, and the rows of each committed snapshot from the kept records.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseLines, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { CENSUS } from "../src/census.test-util.ts";
import { checkRows, GUARDS, recordsText, screenVerdicts, snapshotRows, type StoredSnapshot } from "./screen-verdict.ts";
import { recordsName, verdictMeasures, verdictRecord } from "./verdict-records.ts";

const verdicts = fileURLToPath(new URL("../../../docs/research/verdicts/", import.meta.url));
const read = (file: string): StoredSnapshot => JSON.parse(readFileSync(verdicts + file, "utf8")) as StoredSnapshot;
const list = (folder: string): string[] => readdirSync(verdicts + folder).filter((f) => /^screen-v\d+-.*\.json$/.test(f)).map((f) => folder + f);
const records = (name: string): LayoutRecord[] => parseLines<LayoutRecord>(recordsText(`${verdicts}records/${name}`));

const record = (strategy: string): LayoutRecord => ({
  schema: "layout-record/1", stage: "route", step: "router", strategy, options: { a: 1 }, corpus: "screen-v1", input: "screen-v1/a/s0", inputHash: "0", set: "screen-v1", seed: 0, nodes: 1, edges: 1,
  measures: { "route.crossings": 3, "route.crossings.estimated": 1, "route.ink": 9, "route.overlap.share": 0.5, "route.overlap.peak": 2 }, hard: { "no-pass-through": 2, other: 1 }, deterministic: true, ms: 5,
});

describe("verdictRecord", () => {
  it("keeps the guards, the flag of an estimate and the count of the pass-throughs", () => {
    const names = verdictMeasures("router");
    expect(names).toContain("route.crossings.estimated");
    expect(verdictRecord(record("shared"), names)).toEqual({
      step: "router", strategy: "shared", set: "screen-v1", input: "screen-v1/a/s0", seed: 0,
      measures: { "route.crossings": 3, "route.crossings.estimated": 1 }, hard: { "no-pass-through": 2 },
    });
  });

  it("keeps the measures of the overlap for the routers of its limits", () => {
    for (const strategy of ["corners", "seams"]) expect(verdictRecord(record(strategy), []).measures).toEqual({ "route.overlap.share": 0.5, "route.overlap.peak": 2 });
  });

  it("keeps the reason of a skipped record", () => {
    expect(verdictRecord({ ...record("shared"), skipped: "too large" }, []).skipped).toBe("too large");
  });
});

describe("recordsName", () => {
  it("has the run, the set and the step, or the step of the guards", () => {
    expect(recordsName({ run: 7, set: "screen-v1", step: "router" })).toBe("7-screen-v1-router.jsonl.gz");
    expect(recordsName({ run: "local-2026-12-25", set: "screen-v1", step: "whole", guards: "room" })).toBe("local-2026-12-25-screen-v1-room.jsonl.gz");
    expect(recordsName({ run: "local-2026-12-25", set: "screen-v1", step: "router", part: "rules" })).toBe("local-2026-12-25-screen-v1-router-rules.jsonl.gz");
  });
});

describe("the kept records of the snapshots", () => {
  const files = [...list(""), ...list("opt-in/"), ...list("local/")];

  it("has the records of each snapshot", () => {
    expect(files.length).toBeGreaterThanOrEqual(27);
    expect(files.filter((f) => !existsSync(`${verdicts}records/${recordsName(read(f))}`))).toEqual([]);
  });

  // The weekly check reads each snapshot. The step `highway` has the largest records, so this test leaves it to that check.
  const checked = files.filter((f) => !f.includes("highway"));
  /** Two rows of a snapshot, or one row of a short list. The first place goes one on for each file, so the guards and the strategies take turns. */
  const inTurn = (rows: StoredSnapshot["rows"], file: string): StoredSnapshot["rows"] => {
    const step = Math.ceil(rows.length / 2);
    return rows.filter((_, i) => i % step === checked.indexOf(file) % step);
  };
  /** The first row of each guard and of each label that no turn reads, for each file. A new snapshot moves the turns, so the turns alone can miss a guard. */
  const leftOut = ((): Map<string, StoredSnapshot["rows"]> => {
    const all = checked.map((file) => ({ file, rows: read(file).rows }));
    const seen = new Set(all.flatMap(({ file, rows }) => inTurn(rows, file)).flatMap((r) => [r.guard, r.label]));
    return new Map(all.map(({ file, rows }) => [file, rows.filter((r) => {
      const fresh = !seen.has(r.guard) || !seen.has(r.label);
      seen.add(r.guard).add(r.label);
      return fresh;
    })]));
  })();
  /** The rows of a snapshot that the main check calculates again. */
  const picked = (snapshot: StoredSnapshot, file: string): StoredSnapshot["rows"] => [...inTurn(snapshot.rows, file), ...leftOut.get(file)!];

  // One row needs two bootstraps with 10,000 samples each and a permutation test, and the snapshots have about 1,300 rows.
  // So the main check reads two labels of each snapshot, and the place of each other row. The job `census` reads each label.
  it.each(checked)("gives the labels of %s", (file) => {
    const snapshot = read(file);
    const kept = records(recordsName(snapshot));
    if (CENSUS) {
      const { moved, missing } = checkRows(snapshot.rows, snapshotRows(kept, snapshot));
      expect([...moved, ...missing]).toEqual([]);
      return;
    }
    const guards = new Map(GUARDS[snapshot.guards ?? snapshot.step]!.map((g) => [g.id, g.name]));
    const strategies = new Set(kept.map((r) => r.strategy));
    expect(snapshot.rows.filter((r) => !guards.has(r.guard) || !strategies.has(r.strategy))).toEqual([]);
    for (const { strategy, guard, label } of picked(snapshot, file)) {
      expect(screenVerdicts(kept, snapshot.base, [strategy], [guards.get(guard)!]).map((v) => v.label), `${strategy} ${guard}`).toEqual([label]);
    }
  }, 30_000);

  it("reads each guard and each label with the rows of the main check", () => {
    const own = checked.flatMap((file) => picked(read(file), file));
    const ids = checked.flatMap((file) => read(file).rows.map((r) => r.guard));
    expect(new Set(own.map((r) => r.guard))).toEqual(new Set(ids));
    expect(new Set(own.map((r) => r.label))).toEqual(new Set(["better", "worse", "no verdict", "depends on the mix"]));
  });

  it("has the records of each strategy of the full rows, from one run or more", () => {
    const names = readdirSync(`${verdicts}records`);
    for (const file of list("all/")) {
      const snapshot = read(file);
      const kept = new Set(names.filter((n) => n.endsWith(`-${snapshot.set}-${snapshot.step}.jsonl.gz`)).flatMap((n) => records(n).map((r) => r.strategy)));
      expect([...new Set(snapshot.rows.map((r) => r.strategy))].filter((s) => !kept.has(s)), file).toEqual([]);
    }
  });
});
