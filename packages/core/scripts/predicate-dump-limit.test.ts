import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { describe, expect, it, onTestFinished } from "vitest";
import { boardLine, lastLine, type DumpLine } from "./predicate-dump-file.ts";
import { GRACE_MINUTES, holdDump } from "./predicate-dump-limit.ts";
import { readDumpRun } from "./predicate-dump-time.ts";

const url = (path: string): string => new URL(path, import.meta.url).href;
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "dump-limit-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
};

const TOTAL: DumpLine = { case: "test/dense", totalSegmentPairs: 7, nearSegmentPairs: 2, totalBoxTests: 5, nearBoxTests: 1, lines: 1, stopped: true, stoppedAt: "highway/silent" };

// A dump that writes a part with a named stop. Then it ends with the code of the mode, or it works with no predicate test and never ends.
const SOURCE = `
  const { DumpFile } = await import(${JSON.stringify(url("./predicate-dump-file.ts"))});
  const { caseProgress } = await import(${JSON.stringify(import.meta.resolve("@mark1russell7/rigor-bench/supervise"))});
  const [out, mode, , progress] = process.argv.slice(2);
  const file = new DumpFile(out);
  caseProgress(progress).start("test");
  if (mode !== "empty") file.part([{ case: "test/dense", n: 1 }, ${JSON.stringify(TOTAL)}]);
  if (/^\\d+$/.test(mode)) process.exit(Number(mode));
  if (mode === "signal") process.kill(process.pid, "SIGKILL");
  for (;;) {}
`;
const hold = async (mode: string, deadlineMinutes = 0.005) => {
  const dir = tempDir();
  const [script, out] = [join(dir, "dump.ts"), join(dir, "dump.jsonl.gz")];
  writeFileSync(script, SOURCE);
  const log: string[] = [];
  const code = await holdDump({ argv: [process.execPath, script, out, mode], id: "test", out, deadlineMinutes, graceMinutes: 0.005, log: (line) => log.push(line), pollMs: 50 });
  return { code, log, out };
};

describe("the hard end of a dump (DENSE-DUMP)", () => {
  it("ends a strategy that asks no predicate after its deadline, and the file keeps a named stop", async () => {
    const { code, log, out } = await hold("silent");
    expect(code).toBe(1);
    expect(lastLine(out)).toEqual(TOTAL);
    expect(log[0]).toBe("test/dense: 7 pairs (2 near), 5 box tests (1 near), 1 lines, 0.6 s, stopped");
    expect(log[1]).toContain("in the board test/dense, in highway/silent.");
  }, 20_000);

  it("gives a line that the record of the times reads as a stopped board", () => {
    const at = "2027-01-01T03:00:00.0000000Z";
    const log = [`${at} ##[group]Run # The script exits with the code 1 at its deadline`, `${at} 10 of 82 strategies: highway/silent`, `${at} ${boardLine(TOTAL, 19_500)}`].join("\n");
    expect(readDumpRun("1", [log]).atLeast).toEqual([["test/dense", 19_500]]);
  });

  it("tells it when the file has no part of the board in work", async () => {
    const { code, log } = await hold("empty");
    expect(code).toBe(1);
    expect(log).toHaveLength(1);
    expect(log[0]).toContain("in a board with no part in the file");
  }, 20_000);

  it.each([["0", 0], ["1", 1], ["3", 3], ["signal", 1]])("gives the end of a dump that ends by itself: %s", async (mode, code) => {
    const result = await hold(mode, 1);
    expect(result).toMatchObject({ code, log: [] });
  }, 20_000);

  it("ends the script on the dense board in the work of a strategy with no predicate test", () => {
    const dir = tempDir();
    const [out, summary] = [join(dir, "dump.jsonl.gz"), join(dir, "dump.md")];
    const script = fileURLToPath(new URL("./predicate-dump.ts", import.meta.url));
    // `highway/ridges` asks no predicate from second 3 to second 75 or later. The deadline at 9 s is in that time, so the sink cannot stop this dump.
    const run = spawnSync(process.execPath, [script, "--set", "dense-board", "--strategies", "highway/ridges", "--deadline-minutes", "0.15", "--grace-minutes", "0.02", "--out", out, "--summary", summary], { encoding: "utf8", timeout: 45_000, killSignal: "SIGKILL" });
    expect(run.status, run.stderr).toBe(1);
    expect(lastLine(out)).toMatchObject({ case: "dense-board/route-scale", stopped: true, stoppedAt: "highway/ridges" });
    expect(run.stderr).toContain("because its work asked no predicate");
    expect(run.stderr).toMatch(/^dense-board\/route-scale: \d+ pairs .* s, stopped$/mu);
    expect(readFileSync(summary, "utf8")).toContain("0 of 1 boards");
    expect(readdirSync(dir).sort()).toEqual(["dump.jsonl.gz", "dump.md"]);
  }, 60_000);

  it("leaves the workflow time for the installation and the upload after the grace", () => {
    const flow = readFileSync(new URL("../../../.github/workflows/predicate-dump.yml", import.meta.url), "utf8");
    const margin = Number(/--deadline-minutes "\$\(\(MINUTES - (\d+)\)\)"/u.exec(flow)![1]);
    expect(margin - GRACE_MINUTES).toBeGreaterThanOrEqual(15);
  });
});

describe("the last line of a dump file", () => {
  it("is absent in an empty file, and skips a half line or a half gzip member", () => {
    const dir = tempDir();
    const path = join(dir, "a.jsonl");
    writeFileSync(path, "");
    expect(lastLine(path)).toBeUndefined();
    writeFileSync(path, '{"case":"a"}\n{"case":"b"}\n{"ca');
    expect(lastLine(path)).toEqual({ case: "b" });
    const half = gzipSync('{"case":"c"}\n').subarray(0, 12);
    writeFileSync(`${path}.gz`, Buffer.concat([gzipSync('{"case":"a"}\n'), half]));
    expect(lastLine(`${path}.gz`)).toEqual({ case: "a" });
  });
});
