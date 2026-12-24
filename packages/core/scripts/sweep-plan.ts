// The command line of the plan of the drawn sweeps (SPACE-INPUTS). Start it from `packages/core`.
// `node scripts/sweep-plan.ts` prints `matrix=<json>`, one cell for each drawn record that `docs/research/sweeps` does not have.
// The workflow `Sweep` writes that line to `GITHUB_OUTPUT`, so one dispatch makes each record and no pending run replaces another.
// `node scripts/sweep-plan.ts --land <folder> [--run <id>]` copies the records of the folder to `docs/research/sweeps`.
// The landing examines each record against its cell first. One bad record stops the landing before a file changes.
// The landing also prints the rows for the table of `docs/research/sweeps/README.md`.
import { copyFileSync, existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { drawnFaults, drawnRow, missingDrawn } from "./sweep-plan-rows.ts";

const SWEEP_FOLDER = fileURLToPath(new URL("../../../docs/research/sweeps/", import.meta.url));

/** This function gives each committed record of the sweeps by its file name. */
export function committedSweeps(folder: string = SWEEP_FOLDER): Map<string, unknown> {
  const names = readdirSync(folder).filter((name) => name.endsWith(".json"));
  return new Map(names.map((name) => [name, JSON.parse(readFileSync(join(folder, name), "utf8")) as unknown]));
}

/** This function lands the drawn records of a folder and gives their table rows. It writes no file when a record has a fault. */
export function landSweeps(from: string, to: string = SWEEP_FOLDER, run?: string): string[] {
  const cells = missingDrawn(committedSweeps(to)).filter((cell) => existsSync(join(from, cell.record)));
  if (cells.length === 0) throw new Error(`The folder ${from} has no record of the plan.`);
  const records = cells.map((cell) => ({ cell, record: JSON.parse(readFileSync(join(from, cell.record), "utf8")) as unknown }));
  const faults = records.flatMap(({ cell, record }) => drawnFaults(cell, record));
  if (faults.length > 0) throw new Error(faults.join("\n"));
  // The copy keeps the bytes of the artifact, so a reader can compare the two files.
  for (const cell of cells) copyFileSync(join(from, cell.record), join(to, cell.record));
  return records.map(({ cell, record }) => drawnRow(cell, record, run));
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const from = opt("--land");
  if (args.includes("--land") && from === undefined) throw new Error("Give the folder of the records with --land.");
  if (from === undefined) process.stdout.write(`matrix=${JSON.stringify(missingDrawn(committedSweeps()))}\n`);
  else process.stdout.write(`${landSweeps(from, SWEEP_FOLDER, opt("--run")).join("\n")}\n`);
}
