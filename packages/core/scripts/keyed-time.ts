/**
 * This script times keyed strategies of two trees in turn, with a fresh process for each route and an A/A arm of the parent.
 * Usage: `node packages/core/scripts/keyed-time.ts --parent <core folder> --commit <core folder> --out <report.json> [--keys <a,b>] [--rounds <n>]`.
 * A core folder is the folder `packages/core` of a git worktree with its packages installed. The default keys are `NEAREST_KEYS`.
 * One timed run routes each fingerprint probe of the tree one time. The script exits with the code 1 when a strategy is slower or has no read.
 * Times of a shared machine have noise. The record of a decision comes from a CI job.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type * as Core from "../src/index.ts";
import { confirmPair } from "./gates/pair-confirm.ts";
import { runChild } from "./gates/paired.ts";
import { KEYED_ROUNDS, keyedText, keyedVerdict, NEAREST_KEYS } from "./keyed-time-rows.ts";

const { values } = parseArgs({
  options: {
    child: { type: "string" },
    input: { type: "string" },
    warmup: { type: "string" },
    parent: { type: "string" },
    commit: { type: "string" },
    out: { type: "string" },
    keys: { type: "string", default: NEAREST_KEYS.join(",") },
    rounds: { type: "string", default: String(KEYED_ROUNDS) },
  },
});

if (values.child !== undefined) {
  // A specifier in a variable loads the core of the tree of the arm, not the core of this script.
  const core = (await import(pathToFileURL(join(resolve(values.child), "src/index.ts")).href)) as typeof Core;
  const probes = core.fingerprintProbes();
  runChild(
    (key) => {
      const entry = core.routerEntries().find((e) => e.key === key);
      if (entry === undefined) throw new RangeError(`The core of ${values.child} has no strategy "${key}".`);
      return entry.router;
    },
    (router) => {
      for (const p of probes) router.run(p.graph);
    },
  );
} else {
  const { parent, commit, out } = values;
  if (parent === undefined || commit === undefined || out === undefined) throw new Error("The options --parent, --commit and --out are necessary.");
  const child = (tree: string): string[] => [process.execPath, fileURLToPath(import.meta.url), "--child", resolve(tree)];
  const report = await confirmPair({ parent: child(parent), commit: child(commit), inputs: values.keys.split(","), rounds: Number(values.rounds), warmup: 1 });
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
  console.log(keyedText(report).join("\n"));
  const v = keyedVerdict(report);
  process.exitCode = v.slower.length + v.noRead.length === 0 ? 0 : 1;
}
