import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DumpFile, type DumpLine } from "./predicate-dump-file.ts";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "dump-file-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** This function reads the lines of a file with gzip members, as the census does. */
const linesOf = (file: string): DumpLine[] => {
  const bytes = readFileSync(file);
  const text = file.endsWith(".gz") && bytes.length > 0 ? gunzipSync(bytes).toString("utf8") : bytes.toString("utf8");
  return text.split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as DumpLine);
};

describe("the file of a dump (DENSE-DUMP)", () => {
  it.each(["dump.jsonl", "dump.jsonl.gz"])("has the full boards and the last part at each time, in %s", (name) => {
    const path = join(folder, "new", name);
    const file = new DumpFile(path);
    expect(linesOf(path)).toEqual([]);
    file.board([{ case: "a" }]);
    file.part([{ case: "b", n: 1, stopped: true }]);
    expect(linesOf(path)).toEqual([{ case: "a" }, { case: "b", n: 1, stopped: true }]);
    file.part([{ case: "b", n: 2 }, { case: "b", stopped: true }]);
    expect(linesOf(path)).toEqual([{ case: "a" }, { case: "b", n: 2 }, { case: "b", stopped: true }]);
    // The full board replaces its part, and a board with no part goes after it.
    file.board([{ case: "b", n: 3 }]);
    file.board([{ case: "c" }]);
    file.part([{ case: "d", stopped: true }]);
    expect(linesOf(path)).toEqual([{ case: "a" }, { case: "b", n: 3 }, { case: "c" }, { case: "d", stopped: true }]);
    expect(readdirSync(join(folder, "new"))).toEqual([name]);
  });

  it("names the strategy in work after a kill of the script on the dense board", async () => {
    const [out, summary] = [join(folder, "dump.jsonl.gz"), join(folder, "dump.md")];
    const script = fileURLToPath(new URL("./predicate-dump.ts", import.meta.url));
    // The strategy takes minutes on this board, so the kill comes in its work.
    const child = spawn(process.execPath, [script, "--set", "dense-board", "--strategies", "highway/meet", "--part-minutes", "0.002", "--out", out, "--summary", summary], { stdio: "ignore" });
    const exit = once(child, "exit");
    try {
      // The first part comes before the strategy and has no test. A later part has the tests up to its time.
      await expect.poll(() => readdirSync(folder).includes("dump.md") && Number(linesOf(out).at(-1)?.["totalBoxTests"] ?? 0) > 0, { timeout: 45_000, interval: 50 }).toBe(true);
    } finally {
      child.kill("SIGKILL");
      await exit;
    }
    expect(linesOf(out).length).toBeGreaterThan(1);
    expect(linesOf(out).at(-1)).toMatchObject({ case: "dense-board/route-scale", stopped: true, stoppedAt: "highway/meet" });
    expect(readFileSync(summary, "utf8")).toContain("0 of 1 boards");
  }, 60_000);
});
