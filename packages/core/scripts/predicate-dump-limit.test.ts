import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it, onTestFinished } from "vitest";
import { boardLine, DumpFile, type DumpLine } from "./predicate-dump-file.ts";
import { GRACE_MINUTES, holdDump, type DumpState } from "./predicate-dump-limit.ts";
import { readDumpRun } from "./predicate-dump-time.ts";

const url = (path: string): string => JSON.stringify(new URL(path, import.meta.url).href);
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "dump-limit-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
};
const total = (strategy: string): DumpLine => ({ case: "test/dense", totalSegmentPairs: 7, nearSegmentPairs: 2, totalBoxTests: 5, nearBoxTests: 1, lines: 1, stopped: true, stoppedAt: strategy });

// A dump that gives the part of each strategy, as the script does. The strategy `silent` never ends, and no predicate test asks for a stop. The other names are ends of the process.
const SOURCE = `
  const { progressOf, readState, writeState } = await import(${url("./predicate-dump-limit.ts")});
  const { caseProgress } = await import(${JSON.stringify(import.meta.resolve("@mark1russell7/rigor-bench/supervise"))});
  const [folder, ids] = process.argv.slice(2);
  const progress = caseProgress(progressOf(folder));
  const state = readState(folder);
  const from = Date.now();
  for (const id of ids.split(",")) {
    const part = { ...${JSON.stringify(total(""))}, stoppedAt: id };
    writeState(folder, { ...state, from, since: Date.now(), totals: id === "board" ? state.totals : [...state.totals, part] });
    progress.start(id);
    if (id === "fail") process.exit(3);
    if (id === "signal") process.kill(process.pid, "SIGKILL");
    while (id === "silent" || id === "board") {}
    progress.end(id);
  }
`;
const hold = async (ids: readonly string[], limits: { readonly deadlineMinutes: number; readonly strategies: boolean }) => {
  const script = join(tempDir(), "dump.ts");
  writeFileSync(script, SOURCE);
  const log: string[] = [];
  const starts: string[] = [];
  const summaries: DumpState[] = [];
  const code = await holdDump({
    ids,
    command: (left, folder) => {
      starts.push(left.join(","));
      return [process.execPath, script, folder, left.join(",")];
    },
    ...limits,
    graceMinutes: 0.005,
    strategyMinutes: 0.005,
    summarize: (state) => summaries.push(state),
    log: (line) => log.push(line),
    pollMs: 50,
  });
  return { code, log, starts, summaries };
};

describe("the hard limits of a dump", () => {
  it("stops a strategy that asks no predicate at its limit, and a new process does the strategies after it", async () => {
    const { code, log, starts, summaries } = await hold(["first", "silent", "last"], { deadlineMinutes: 1, strategies: true });
    expect(code).toBe(1);
    expect(starts).toEqual(["first,silent,last", "last"]);
    expect(log[0]).toMatch(/^test\/dense: 7 pairs \(2 near\), 5 box tests \(1 near\), 1 lines, [\d.]+ s, stopped$/u);
    expect(log[1]).toContain("A strategy passed its limit of 0.005 min.");
    expect(log[1]).toContain("in the board test/dense, in silent.");
    // The summary after the stop has the strategy and its time.
    expect(summaries).toHaveLength(1);
    expect(summaries[0]!.times).toMatchObject([{ strategy: "silent", stopped: true }]);
    expect(summaries[0]!.times[0]!.seconds).toBeGreaterThanOrEqual(0.3);
  }, 20_000);

  it("ends the whole dump after its deadline and its grace, in a strategy and in a dump with no named strategies", async () => {
    const named = await hold(["silent", "last"], { deadlineMinutes: 0.005, strategies: false });
    expect([named.code, named.starts]).toEqual([1, ["silent,last"]]);
    expect(named.log[1]).toContain("because its work asked no predicate. The stop was in the board test/dense, in silent.");
    const board = await hold(["board"], { deadlineMinutes: 0.005, strategies: false });
    expect(board.code).toBe(1);
    expect(board.log).toEqual([expect.stringContaining("in a board with no part in the file")]);
    expect(board.summaries).toHaveLength(1);
  }, 20_000);

  it.each([["first", 0], ["fail", 3], ["signal", 1]])("gives the exit code of a dump that ends by itself: %s", async (id, code) => {
    expect(await hold([id], { deadlineMinutes: 1, strategies: true })).toMatchObject({ code, log: [] });
  }, 20_000);

  it("gives a line for each process, and the record of the times adds them as one stopped board", () => {
    const at = "2027-01-01T03:00:00.0000000Z";
    const { stopped: _stopped, ...whole } = total("x");
    const text = ["##[group]Run # The script exits with the code 1 at its deadline", "10 of 82 strategies: highway/silent", boardLine(total("x"), 3600), boardLine(whole, 400)].map((line) => `${at} ${line}`).join("\n");
    expect(readDumpRun("1", [text]).atLeast).toEqual([["test/dense", 4000]]);
  });

  it("keeps the lines of the process that was stopped, in the file of the next process", () => {
    const path = join(tempDir(), "dump.jsonl");
    new DumpFile(path).part([{ case: "a", stopped: true }]);
    const file = new DumpFile(path, true);
    file.part([{ case: "a", n: 1 }]);
    file.board([{ case: "a", n: 2 }]);
    expect(readFileSync(path, "utf8")).toBe('{"case":"a","stopped":true}\n{"case":"a","n":2}\n');
  });

  it("does the next strategy of the dense board after a stop, and ends at the deadline", () => {
    const dir = tempDir();
    const [out, summary] = [join(dir, "dump.jsonl.gz"), join(dir, "dump.md")];
    const script = fileURLToPath(new URL("./predicate-dump.ts", import.meta.url));
    // On this board, `highway/ridges` takes more than 75 s, and `router/plugs` takes more than the time to the deadline. A slower computer makes both longer.
    // The time-out sends SIGTERM, so the script also stops its child.
    const args = ["--set", "dense-board", "--strategies", "highway/ridges,router/plugs", "--strategy-minutes", "0.08", "--deadline-minutes", "0.2", "--grace-minutes", "0.1", "--out", out, "--summary", summary];
    const run = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 45_000 });
    expect(run.status, run.stderr).toBe(1);
    const lines = gunzipSync(readFileSync(out)).toString("utf8").trim().split("\n").map((l) => JSON.parse(l) as DumpLine);
    expect(lines.filter((l) => "totalSegmentPairs" in l).map((l) => [l["stopped"], l["stoppedAt"]])).toEqual([[true, "highway/ridges"], [true, "router/plugs"]]);
    const text = readFileSync(summary, "utf8");
    expect(text).toContain("0 of 1 boards");
    expect(text).toContain("2 of 2 strategies ran.");
    expect(text).toMatch(/\| highway\/ridges \| [\d.]+, stopped \|/u);
    expect(readdirSync(dir).sort()).toEqual(["dump.jsonl.gz", "dump.md"]);
  }, 60_000);

  it("leaves the workflow time for the installation and the upload after the grace", () => {
    const flow = readFileSync(new URL("../../../.github/workflows/predicate-dump.yml", import.meta.url), "utf8");
    const margin = Number(/--deadline-minutes "\$\(\(MINUTES - (\d+)\)\)"/u.exec(flow)![1]);
    expect(margin - GRACE_MINUTES).toBeGreaterThanOrEqual(15);
  });
});
