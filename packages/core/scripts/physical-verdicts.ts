// The verdict files of the seven physical operators from the records of their screens: `node scripts/physical-verdicts.ts <folder>`.
// The folder holds the artifacts of one run or more: `gh run download <run> -D <folder>/<run>`. The script finds each file `screen.jsonl`.
// For each file, it writes the verdict snapshots in `docs/research/verdicts/opt-in/` and their records in `docs/research/verdicts/records/`.
// The option `--local` reads the files `*.jsonl` of a screen on a computer that is not CI, and writes to `docs/research/verdicts/local/`. The option `--dry` writes no file.
// Then the script prints the reads of each keep rule. Two reads are not in a screen: `scripts/link-gaps.ts` gives the space between the links, and a paired run gives the time.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseLines, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { requireGrid } from "./gates/inputs.ts";
import { recordsText } from "./screen-verdict.ts";

/** One verdict file of a screen: the strategies that the file compares with one base. */
export interface PhysicalVerdict {
  readonly step: string;
  readonly base: string;
  readonly strategies: readonly string[];
  /** The word in the name of the file. It keeps two bases of one screen apart. */
  readonly part: string;
  /** The guards of the file, when they are not the guards of the step. */
  readonly guards?: string;
}

/** The verdict files of the screens. The step `group` has no read of a hub, so the router `sections-springs` gives the verdict of `hub-springs`. */
export const PHYSICAL_VERDICTS: readonly PhysicalVerdict[] = [
  { step: "router", base: "shared", strategies: ["multilevel", "skeleton"], part: "physical" },
  { step: "router", base: "sections", strategies: ["sections-springs"], part: "hubs" },
  { step: "group", base: "quadtree", strategies: ["hub-springs"], part: "physical" },
  { step: "plugs", base: "facing", strategies: ["divided"], part: "physical" },
  { step: "levels", base: "depths", strategies: ["repel", "nudge", "divided"], part: "physical", guards: "links" },
  { step: "whole", base: "pipeline", strategies: ["room-levels"], part: "physical", guards: "room" },
];

/** One read of a keep rule: the sum of a measure against the sum of the base, as a change in percent. */
export interface KeepRead {
  readonly idea: string;
  readonly step: string;
  readonly strategy: string;
  readonly base: string;
  readonly measure: string;
  /** The change must be this percent or less. */
  readonly most?: number;
  /** The change must be this percent or more. */
  readonly least?: number;
}

const read = (idea: string, step: string, strategy: string, base: string, limits: Readonly<Record<string, { readonly most?: number; readonly least?: number }>>): KeepRead[] =>
  Object.entries(limits).map(([measure, limit]) => ({ idea, step, strategy, base, measure, ...limit }));

const AGREEMENT = "route.level.link-agreement";
const THROUGH = "route.level.through";

/** The reads of the keep rules of the idea records RULE-056 to RULE-062 that a screen can give. */
export const KEEP_READS: readonly KeepRead[] = [
  ...read("RULE-056", "router", "sections-springs", "sections", { "route.detour.mean": { most: -3 }, "route.crossings": { most: 5 } }),
  ...read("RULE-057", "plugs", "divided", "facing", { "route.plug-spacing.q05": { least: 20 }, "route.crossings": { most: 5 } }),
  ...read("RULE-058", "router", "multilevel", "repel", { "route.crossings": { most: 5 }, "route.detour.q95": { most: 5 }, "route.clearance.tight": { most: 5 } }),
  ...read("RULE-059", "router", "skeleton", "shared", { "route.clearance.mean": { least: 20 }, "route.crossings": { most: 5 }, "route.length": { most: 3 } }),
  ...read("RULE-060", "levels", "repel", "depths", { [THROUGH]: { most: 0 }, [AGREEMENT]: { most: 3 } }),
  ...read("RULE-061", "levels", "nudge", "depths", { [THROUGH]: { most: 0 }, [AGREEMENT]: { most: 1 } }),
  ...read("RULE-062", "levels", "divided", "depths", { [THROUGH]: { most: 0 }, [AGREEMENT]: { most: 3 } }),
];

/** The value of a keep rule on one set. */
export interface KeepValue extends KeepRead {
  readonly set: string;
  readonly inputs: number;
  readonly from: number;
  readonly to: number;
  /** The change in percent. It is 0 when the two sums are equal, and infinite when only the sum of the base is 0. */
  readonly change: number;
  readonly holds: boolean;
}

/** The fields of a record that a keep rule reads. */
export type KeepRow = Pick<LayoutRecord, "step" | "strategy" | "input" | "measures"> & { readonly set?: string | undefined };

/** This function gives the reads of the keep rules of one screen. It reads only the inputs on which the strategy and its base have a value. */
export function keepValues(records: readonly KeepRow[], reads: readonly KeepRead[] = KEEP_READS): KeepValue[] {
  return reads.flatMap((r) => {
    const of = (strategy: string): Map<string, number> => {
      const out = new Map<string, number>();
      for (const x of records) {
        const value = x.measures[r.measure];
        if (x.step === r.step && x.strategy === strategy && value !== undefined) out.set(x.input, value);
      }
      return out;
    };
    const [own, base] = [of(r.strategy), of(r.base)];
    const inputs = [...own.keys()].filter((i) => base.has(i));
    if (inputs.length === 0) return [];
    const sum = (m: ReadonlyMap<string, number>): number => inputs.reduce((n, i) => n + m.get(i)!, 0);
    const [from, to] = [sum(base), sum(own)];
    // The limits compare the sums and not the quotient, so a change of exactly the limit holds.
    const change = to === from ? 0 : from === 0 ? Infinity : 100 * (to / from - 1);
    return [{ ...r, set: records[0]!.set ?? "", inputs: inputs.length, from, to, change, holds: (r.most === undefined || 100 * to <= from * (100 + r.most)) && (r.least === undefined || 100 * to >= from * (100 + r.least)) }];
  });
}

/** This function gives the verdict files that a screen can fill: the step is the same, and the records have the base and each strategy. */
export function verdictsOf(records: readonly KeepRow[]): PhysicalVerdict[] {
  const has = new Set(records.map((r) => `${r.step}/${r.strategy}`));
  return PHYSICAL_VERDICTS.filter((v) => [v.base, ...v.strategies].every((s) => has.has(`${v.step}/${s}`)));
}

/** This function gives the name of a verdict file, as `screen-verdict.ts` gives it for a local screen. */
export const verdictName = (set: string, v: PhysicalVerdict): string => `${set}-${v.guards ?? v.step}-${v.part}.json`;

/** This function gives the arguments of `screen-verdict.ts` for one verdict file. */
export function verdictArgs(file: string, v: PhysicalVerdict, out: string, local: boolean): string[] {
  return [file, "--default", v.base, "--strategies", v.strategies.join(","), "--part", v.part, "--json", out, ...(v.guards === undefined ? [] : ["--guards", v.guards]), ...(local ? ["--local"] : [])];
}

/** This function gives the record files of a folder. A folder of CI has `screen.jsonl` in the folder of its artifact, and a local folder has one file for each screen. */
export function recordFiles(folder: string, local: boolean): string[] {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((f) => (local ? /\.jsonl(\.gz)?$/ : /(^|[\\/])screen\.jsonl(\.gz)?$/).test(f))
    .sort()
    .map((f) => join(folder, f));
}

function main(): void {
  const args = process.argv.slice(2);
  const folder = args.find((a) => !a.startsWith("--"));
  const [local, dry] = [args.includes("--local"), args.includes("--dry")];
  if (folder === undefined || !existsSync(folder)) {
    console.error("Usage: node scripts/physical-verdicts.ts <folder> [--local] [--dry]");
    process.exit(2);
  }
  const start = (name: string, own: readonly string[]): string => execFileSync(process.execPath, [fileURLToPath(new URL(name, import.meta.url)), ...own], { encoding: "utf8", maxBuffer: 1 << 28 });
  const target = fileURLToPath(new URL(`../../../docs/research/verdicts/${local ? "local" : "opt-in"}/`, import.meta.url));
  const reads: KeepValue[] = [];
  let written = 0;
  for (const file of recordFiles(folder, local)) {
    const records = parseLines<LayoutRecord>(recordsText(file));
    // FAIL-CLOSED: a file of a failed run has fewer records, and it gives no verdict.
    requireGrid(`physical-verdicts ${file}`, records);
    const plans = verdictsOf(records);
    if (plans.length === 0) console.log(`${file}: no physical operator with its base.`);
    for (const v of plans) {
      const out = join(target, verdictName(records[0]!.set ?? "", v));
      if (!dry) {
        start("screen-verdict.ts", verdictArgs(file, v, out, local));
        console.log(start("verdict-records.ts", [file, "--for", out]).trim());
      }
      console.log(`${dry ? "would write" : "wrote"} ${basename(out)}: ${v.strategies.join(", ")} against ${v.base}`);
      written++;
    }
    reads.push(...keepValues(records));
  }
  // FAIL-CLOSED: a folder with no verdict is the wrong folder.
  if (written === 0) throw new Error(`The folder ${folder} gives no verdict of a physical operator.`);
  console.log("\n| Idea | Set | Strategy | Base | Measure | Base sum | New sum | Change | Limit | Holds |\n|---|---|---|---|---|---:|---:|---:|---|---|");
  for (const r of reads.sort((a, b) => a.idea.localeCompare(b.idea) || a.set.localeCompare(b.set)))
    console.log(`| ${r.idea} | ${r.set} | ${r.strategy} | ${r.base} | ${r.measure} | ${r.from.toFixed(3)} | ${r.to.toFixed(3)} | ${r.change.toFixed(1)}% | ${r.most === undefined ? `${r.least}% or more` : `${r.most}% or less`} | ${r.holds ? "yes" : "no"} |`);
  console.log("\nThe space between the links (RULE-060, RULE-061) and the hidden links (RULE-062) come from `node scripts/link-gaps.ts`. The time of RULE-058 comes from a paired run in CI.");
  if (!local && !dry) console.log("Now change `local` to `snapshot` for these operators in `scripts/physical-fits.ts`, and start `node scripts/idea-verdicts.ts`.");
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
