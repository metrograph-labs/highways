/// <reference types="node" />
// The read of a folder of verdict snapshots. This module imports no package, so the landing job of `Screen` starts it with no install.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isSnapshotFile } from "./results-data.ts";

/** This function gives the snapshots of a folder: each JSON file, by name. */
export function snapshotsOf(dir: string): { readonly name: string; readonly text: string }[] {
  return readdirSync(dir)
    .filter(isSnapshotFile)
    .sort()
    .map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") }));
}
