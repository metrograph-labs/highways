// The facts of `kpi.json` from the committed files. Only a build reads this module, because it reads files.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BUILT_IN_STRATEGIES, HIGHWAYS_FAMILIES, OPT_IN_STRATEGIES, SCREEN_SETS, UNSCREENED_STRATEGIES, type AnyOption } from "@mark1russell7/highways";
import { demoComplete, pageCoverage } from "./demo-data.ts";
import { SWEEP_DIR, type KpiFacts, type SweepFile } from "./kpi.ts";
import { coverageView } from "./results-data.ts";
import { RESULT_FILES, snapshotFiles } from "./results-files.ts";
import { distinctVariantsOf, fullCorpusSets, GRAMMAR_SCREEN_FILE, grammarScreenOf, operatorsByStep, PHYSICAL_FITS_FILE, physicalOperatorsOf, screenedStrategies, SPACE_SIZE_FILE, spaceSizeOf, VARIANTS_FILE, type SpaceFacts } from "./space-kpi.ts";

/** This function gives the core and the date of the last read of each verdict snapshot. A stamp is a read. */
export function verdictReadsOf(snapshots: readonly { readonly text: string }[]): Required<Pick<KpiFacts, "verdictReads" | "verdictReadDates">> {
  type Verdict = { readonly core?: string; readonly date?: string; readonly verified?: { readonly core?: string; readonly date?: string } };
  const verdicts = snapshots.map((file) => JSON.parse(file.text) as Verdict);
  return { verdictReads: verdicts.map((s) => s.verified?.core ?? s.core), verdictReadDates: verdicts.map((s) => s.verified?.date ?? s.date) };
}

/**
 * This function reads the facts of the measures from the repository.
 *
 * @param root - The folder of the repository.
 * @param snapshots - The verdict snapshots that give the reads. The default is the committed files.
 * @param sweeps - The sweep records. The default is the read of all committed records. A caller that needs no sweep measure gives an empty list, and the function then reads no record.
 */
export function kpiFacts(root: string, snapshots: readonly { readonly text: string }[] = snapshotFiles(root), sweeps: readonly SweepFile[] = sweepRecords(root)): KpiFacts {
  const text = (file: string): string => readFileSync(join(root, file), "utf8");
  return {
    demoComplete: demoComplete(pageCoverage()),
    coverageCells: coverageView(text(RESULT_FILES.coverage), text(RESULT_FILES.coverageTrend)).cells,
    ...verdictReadsOf(snapshots),
    sweeps,
    cardStrategies: cardStrategies(),
    space: spaceFacts(root),
    ...commitDateOf(root),
  };
}

/** The folders of the verdict snapshots with rows of strategies: the snapshots of the page, the rows of each strategy and the opt-in verdicts. */
export const SCREENED_DIRS = ["", "all", "opt-in"] as const;

/**
 * This function gives the facts of the layout space measures (SPACE-KPI): the registry of the core and the committed verdict snapshots.
 *
 * @param root - The folder of the repository.
 */
export function spaceFacts(root: string): SpaceFacts {
  const snapshots = SCREENED_DIRS.flatMap((sub) => {
    const dir = join(root, RESULT_FILES.verdicts, sub);
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as unknown);
  });
  const full = fullCorpusSets(Object.values(SCREEN_SETS), HIGHWAYS_FAMILIES);
  const json = (file: string): unknown => (existsSync(join(root, file)) ? JSON.parse(readFileSync(join(root, file), "utf8")) : undefined);
  const grammar = spaceSizeOf(json(SPACE_SIZE_FILE));
  const variants = distinctVariantsOf(json(VARIANTS_FILE));
  const grammarScreen = grammarScreenOf(json(GRAMMAR_SCREEN_FILE));
  const physical = physicalOperatorsOf(json(PHYSICAL_FITS_FILE));
  // The value of the record of the coverage is the fitted cells divided by the cells.
  const coverage = JSON.parse(readFileSync(join(root, RESULT_FILES.coverage), "utf8")) as { readonly value?: number };
  return {
    operators: operatorsByStep(BUILT_IN_STRATEGIES),
    // The baselines and the controls are not operators, so the list does not have them.
    keyed: operatorsByStep([...OPT_IN_STRATEGIES, ...UNSCREENED_STRATEGIES]),
    ...(physical === undefined ? {} : { physical }),
    ...(grammar === undefined ? {} : { grammar }),
    ...(variants === undefined ? {} : { variants }),
    ...(grammarScreen === undefined ? {} : { grammarScreen }),
    screened: screenedStrategies(snapshots).length,
    measuredFull: screenedStrategies(snapshots, full).length,
    inputFamilies: HIGHWAYS_FAMILIES.length,
    fittedShare: Math.round((coverage.value ?? 0) * 1000) / 10,
  };
}

/**
 * This function gives the card of each built-in strategy with a number option, in the form `step/name`.
 * A number option has the type `number` or `integer`, as in the sweep of `packages/core/scripts/sweep.ts`.
 */
export function cardStrategies(): string[] {
  return BUILT_IN_STRATEGIES.filter((s) => Object.values((s.schema ?? {}) as Record<string, AnyOption>).some((d) => d.type === "number" || d.type === "integer")).map((s) => `${s.step}/${s.name}`);
}

/** This function gives the card of each built-in strategy with no number option, in the form `step/name`. */
export function strategiesWithoutNumberOption(): string[] {
  const cards = new Set(cardStrategies());
  return BUILT_IN_STRATEGIES.map((s) => `${s.step}/${s.name}`).filter((c) => !cards.has(c));
}

/**
 * This function reads each JSON file of the folder of the sweep records, with the date of its last commit.
 * A missing folder gives no record.
 */
export function sweepRecords(root: string): SweepFile[] {
  const dir = join(root, SWEEP_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ record: JSON.parse(readFileSync(join(dir, f), "utf8")) as unknown, ...commitDateOf(root, `${SWEEP_DIR}/${f}`) }))
    .map(({ commitDate, ...rest }) => (commitDate === undefined ? rest : { ...rest, date: commitDate }));
}

/** This function gives the date of the last commit of the build or of one file, or no field outside a git checkout. */
function commitDateOf(root: string, file?: string): { commitDate?: string } {
  try {
    const args = ["log", "-1", "--format=%cs", ...(file === undefined ? [] : ["--", file])];
    const date = execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? { commitDate: date } : {};
  } catch {
    return {};
  }
}
