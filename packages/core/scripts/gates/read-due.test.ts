import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readDue } from "./read-due.ts";

const run = (...args: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL("./read-due.ts", import.meta.url)), ...args], { encoding: "utf8" });

describe("the read after a release", () => {
  it("starts no read for a patch in the same minor", () => {
    expect(readDue("0.17.0", "0.17.1").due).toBe(false);
    expect(readDue("0.17.9", "0.17.10").due).toBe(false);
    expect(readDue("0.17.0-rc.1", "0.17.0").due).toBe(false);
  });

  it("starts a read for a new minor and for a new major", () => {
    expect(readDue("0.16.2", "0.17.0").due).toBe(true);
    // The minor 1 is not a prefix match of the minor 17.
    expect(readDue("0.1.7", "0.17.0").due).toBe(true);
    expect(readDue("0.17.1", "1.17.1").due).toBe(true);
  });

  it("starts no read with no change of the version", () => {
    expect(readDue("0.17.1", "0.17.1").due).toBe(false);
  });

  it("starts a read when a version is not known", () => {
    expect(readDue("", "0.17.1").due).toBe(true);
    expect(readDue("0.17.1", "null").due).toBe(true);
  });

  it("writes only the line of the output file to standard output", () => {
    expect(run("--before", "0.17.0", "--now", "0.17.1")).toMatchObject({ status: 0, stdout: "due=false\n" });
    expect(run("--before", "0.17.1", "--now", "0.18.0")).toMatchObject({ status: 0, stdout: "due=true\n" });
    // The parent commit can have no package file. The workflow then gives an empty text.
    expect(run("--before", "", "--now", "0.18.0")).toMatchObject({ status: 0, stdout: "due=true\n" });
    expect(run("--now", "0.18.0").status).not.toBe(0);
  });
});
