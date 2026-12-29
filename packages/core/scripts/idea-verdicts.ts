// The verdict of each built idea on the three screen sets, and the table of the rules in `docs/research/RULES.md`: `node scripts/idea-verdicts.ts`.
// The script reads the lists of the strategies, the links to the ideas and the verdict snapshots. A person writes only the names in `OPTION_ROWS` and the reasons in `NO_VERDICT`.
// It writes the block between the two marks of `RULES.md`, and it stops with an error when a verdict is missing.
// The tests `src/bench/screen/queue.test.ts` and `scripts/idea-verdicts.test.ts` use the same functions. They fail when a verdict is missing or the block is old.
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BUILT_IN_STRATEGIES } from "../src/strategies/builtins.ts";
import { OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "../src/strategies/opt-in.ts";
import { loadIdeas, type Idea } from "./ideas.ts";
import { loadOptIn, loadSnapshots, type QueueSnapshot } from "./queue.ts";
import { strategyIdeas, type StrategyIdeas } from "./strategy-ideas.ts";

/** The screen sets that give each built idea its verdict. */
export const VERDICT_SETS: readonly string[] = ["screen-v1", "screen-v2", "screen-v3"];

/**
 * The key of the screened row of each idea whose own strategy has no row that tells about it.
 * An option of a strategy is such an idea: the row of the strategy has the default options. The modules `screens/rules.ts`, `screens/rule-solvers.ts` and `screens/image.ts` give these rows.
 * The grouping rule `hub-springs` is the other one: no guard of the step `group` reads a hub. The module `screens/physical-operators.ts` gives the row of the router that reads the hubs.
 */
export const OPTION_ROWS: Readonly<Record<string, string>> = {
  "RULE-001": "router/rules-elastic",
  "RULE-003": "router/rules-repulsion",
  "RULE-004": "router/rules-magnetic",
  "RULE-009": "router/xpbd-least",
  "RULE-011": "router/rules-moves",
  "RULE-019": "router/rules-energy",
  "RULE-026": "router/energy-spread",
  "RULE-029": "router/image-clutter",
  "RULE-031": "router/image-zoom",
  "RULE-049": "router/rules-torque",
  "RULE-056": "router/sections-springs",
};

const OLD_SETTING = "It is an option of `shared`, the base of the step. The screens of its settings are older than the snapshots, and its idea record has their numbers.";
const HUB_TREE = "Its one screen is on `screen-v2`, against `trunks`. The idea record and the section of the hub trees in `CATALOG.md` have the numbers.";

/** The built ideas with no verdict on the three sets, with the reason of each. A row leaves this list when the snapshots have its verdict, and a test fails until it leaves. */
export const NO_VERDICT: Readonly<Record<string, string>> = {
  "EDA-029": OLD_SETTING,
  "EDA-030": "It is an option of `trunks`, and its idea is `dropped`. The screens of its settings are older than the snapshots, and its idea record has their numbers.",
  "HWY-005": OLD_SETTING,
  "HWY-016": OLD_SETTING,
  "HWY-039": OLD_SETTING,
  "NAT-011": HUB_TREE,
  "NAT-012": HUB_TREE,
  "NAT-014": HUB_TREE,
  "NAT-015": HUB_TREE,
  "NAT-024": OLD_SETTING,
  "NAT-035": OLD_SETTING,
  "WILD-022": OLD_SETTING,
};

/** The labels of one strategy on one set, by the name of the guard. */
export type Labels = Readonly<Record<string, string>>;

/** The verdicts of the snapshots: the key of a strategy, then the set, then the labels. */
export type VerdictIndex = ReadonlyMap<string, ReadonlyMap<string, Labels>>;

/** This function gives the key of a row of a snapshot. A room operator runs in a screen as the whole strategy `room-<name>`, and its snapshot has the guards of the step `room`. */
export function rowKey(snapshot: Pick<QueueSnapshot, "step" | "guards">, strategy: string): string {
  return snapshot.guards === "room" ? `room/${strategy.replace(/^room-/, "")}` : `${snapshot.step}/${strategy}`;
}

/** This function gives the verdicts of the snapshots. The first snapshot with a row of a strategy and a set wins, so a snapshot of CI wins over a local screen. */
export function verdictIndex(snapshots: readonly QueueSnapshot[]): VerdictIndex {
  const out = new Map<string, Map<string, Record<string, string>>>();
  for (const s of snapshots) {
    const own = new Map<string, Record<string, string>>();
    for (const r of s.rows) {
      const key = rowKey(s, r.strategy);
      const labels = own.get(key) ?? {};
      labels[r.guard] = r.label;
      own.set(key, labels);
    }
    for (const [key, labels] of own) {
      const sets = out.get(key) ?? new Map<string, Record<string, string>>();
      if (!sets.has(s.set)) sets.set(s.set, labels);
      out.set(key, sets);
    }
  }
  return out;
}

/** One built idea with its verdicts. */
export interface IdeaVerdict {
  readonly id: string;
  /** The keys of the strategies that build the idea. An option has the form `<step>/<strategy>.<option>`. */
  readonly builders: readonly string[];
  /** The key of the row that gives the verdict, or `undefined` when no snapshot has a row. */
  readonly row?: string;
  /** The sets with no verdict. */
  readonly missing: readonly string[];
}

/** This function gives each idea that a strategy or an option builds, sorted by id, with the row of the snapshots that gives its verdict. */
export function ideaVerdicts(map: readonly StrategyIdeas[], index: VerdictIndex, optionRows: Readonly<Record<string, string>> = OPTION_ROWS): IdeaVerdict[] {
  const own = new Map<string, string[]>();
  const options = new Map<string, string[]>();
  const add = (to: Map<string, string[]>, id: string, key: string): void => void to.set(id, [...(to.get(id) ?? []), key]);
  for (const m of map) {
    for (const id of m.ideas) add(own, id, `${m.step}/${m.strategy}`);
    for (const [option, ids] of Object.entries(m.options ?? {})) for (const id of ids) add(options, id, `${m.step}/${m.strategy}.${option}`);
  }
  const missingOf = (key: string): string[] => VERDICT_SETS.filter((set) => !index.get(key)?.has(set));
  return [...new Set([...own.keys(), ...options.keys()])].sort().map((id) => {
    const keys = optionRows[id] === undefined ? (own.get(id) ?? []) : [optionRows[id]];
    // The builder with the most sets gives the verdict. The sort keeps the order of the registry for equal counts.
    const row = [...keys].sort((a, b) => missingOf(a).length - missingOf(b).length)[0];
    const missing = row === undefined ? [...VERDICT_SETS] : missingOf(row);
    // An option of a strategy that builds the idea itself adds nothing to the list of the builders.
    const builders = [...(own.get(id) ?? []), ...(options.get(id) ?? []).filter((o) => !(own.get(id) ?? []).some((key) => o.startsWith(`${key}.`)))];
    return { id, builders, ...(row === undefined || missing.length === VERDICT_SETS.length ? {} : { row }), missing };
  });
}

/** This function gives one line for each built idea with a missing verdict and no reason. It also gives one line for each reason that is not necessary. */
export function verdictFaults(verdicts: readonly IdeaVerdict[], reasons: Readonly<Record<string, string>> = NO_VERDICT): string[] {
  const byId = new Map(verdicts.map((v) => [v.id, v]));
  return [
    ...verdicts.filter((v) => v.missing.length > 0 && reasons[v.id] === undefined).map((v) => `${v.id} (${v.builders.join(", ")}) has no verdict on ${v.missing.join(", ")}.`),
    ...Object.keys(reasons).filter((id) => byId.get(id) === undefined).map((id) => `${id} has a reason in NO_VERDICT, and no strategy builds it.`),
    ...Object.keys(reasons).filter((id) => byId.get(id)?.missing.length === 0).map((id) => `${id} has its verdicts. Remove it from NO_VERDICT.`),
  ];
}

/** This function gives the map of each strategy that can build an idea: the built-in, the opt-in and the unscreened strategies. */
export function allStrategyIdeas(): StrategyIdeas[] {
  return strategyIdeas([...BUILT_IN_STRATEGIES, ...OPT_IN_STRATEGIES, ...UNSCREENED_STRATEGIES]);
}

/** This function gives the verdicts of the committed snapshots, those of CI first. */
export function committedVerdicts(): VerdictIndex {
  return verdictIndex([...loadSnapshots(), ...loadOptIn()].map((s) => s.snapshot));
}

/** The mark before the generated block of `RULES.md`. */
export const TABLE_START = "<!-- idea-verdicts start: `node scripts/idea-verdicts.ts` in packages/core writes this block -->";
/** The mark after the generated block. */
export const TABLE_END = "<!-- idea-verdicts end -->";
/** The URL of the note of the rules. */
export const RULES_URL = new URL("../../../docs/research/RULES.md", import.meta.url);

/** The labels that the table shows, with their short words. A guard with no verdict is not in a cell. */
const SHOWN: Readonly<Record<string, string>> = { better: "better", "depends on the mix": "mix", worse: "worse" };

/** This function gives the text of the labels of one set: each guard that is better, worse or a mix of the families. */
function cell(labels: Labels | undefined): string {
  if (labels === undefined) return "no screen";
  const said = Object.entries(SHOWN).flatMap(([label, word]) => {
    const guards = Object.entries(labels).filter(([, l]) => l === label).map(([guard]) => guard);
    return guards.length === 0 ? [] : [`${word}: ${guards.join(", ")}`];
  });
  return said.length === 0 ? "no verdict" : said.join(". ");
}

/** This function gives the table of the ideas of one family: one row for each idea, in the order of its records. */
export function ideaTable(ideas: readonly Idea[], verdicts: readonly IdeaVerdict[], index: VerdictIndex): string {
  const byId = new Map(verdicts.map((v) => [v.id, v]));
  const shown = new Set([...BUILT_IN_STRATEGIES, ...OPT_IN_STRATEGIES].map((s) => `${s.step}/${s.name}`));
  const rows = ideas.map(({ id }) => {
    const link = `[${id}](#${id.toLowerCase()})`;
    const v = byId.get(id);
    if (v === undefined) return `| ${link} | [none](#the-ideas-with-no-strategy) | | | | | |`;
    const labels = v.row === undefined ? undefined : index.get(v.row);
    // The cell names the strategy, because the row of the screen can be of another builder that is not on the pages.
    const pages = [...new Set(v.builders.map((b) => b.replace(/\..*$/, "")))].filter((key) => shown.has(key));
    const page = pages.length === 0 ? "none" : pages.map((key) => `\`${key}\``).join(", ");
    return `| ${link} | ${v.builders.map((b) => `\`${b}\``).join(", ")} | ${v.row === undefined ? "" : `\`${v.row}\``} | ${VERDICT_SETS.map((set) => cell(labels?.get(set))).join(" | ")} | ${page} |`;
  });
  return ["| Idea | Built by | Row of the screen | `screen-v1` | `screen-v2` | `screen-v3` | On the pages |", "|---|---|---|---|---|---|---|", ...rows].join("\n");
}

/** This function puts a new table between the two marks of a note. It stops with an error when a mark is missing. */
export function withTable(note: string, table: string): string {
  const [start, end] = [note.indexOf(TABLE_START), note.indexOf(TABLE_END)];
  if (start < 0 || end < start) throw new Error("The note has no block for the table: a mark is missing.");
  return `${note.slice(0, start + TABLE_START.length)}\n\n${table}\n\n${note.slice(end)}`;
}

/** This function gives the note of the rules with the table of the committed snapshots. */
export function rulesNote(note: string): string {
  const index = committedVerdicts();
  return withTable(note, ideaTable(loadIdeas().filter((r) => r.family === "rules"), ideaVerdicts(allStrategyIdeas(), index), index));
}

function main(): void {
  const faults = verdictFaults(ideaVerdicts(allStrategyIdeas(), committedVerdicts()));
  const old = readFileSync(RULES_URL, "utf8").replace(/\r\n/g, "\n");
  const text = rulesNote(old);
  writeFileSync(RULES_URL, text);
  for (const fault of faults) console.error(fault);
  if (faults.length > 0) process.exit(1);
  console.log("Each built idea has its verdicts or its reason, and the table of RULES.md is current.");
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
