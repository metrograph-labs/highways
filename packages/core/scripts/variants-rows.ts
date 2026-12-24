// The rows of the record `variant-gate/1`: the variants of each strategy through the distinctness gate of `strategy-space`.
// A variant counts only when its output differs from the output of each operator of its step on a board of screen-v1.
// The output of a step is what a reader sees: the routes, the groups or the zoom levels. The order of an internal list is not a difference.
import { distinctCount, distinctness, type DistinctRow, type OutputHashes } from "@mark1russell7/strategy-space";
import { REFUSED_PROBE } from "@mark1russell7/layout-contract";
import { stepRouterStrategy, type RoutedStep } from "../src/bench/compare.ts";
import { outputHash } from "../src/bench/screen/activation.ts";
import { RECORD_EPS } from "../src/bench/screen/hash.ts";
import type { Graph, Level, Result } from "../src/model.ts";
import type { Section } from "../src/sections.ts";
import type { AnyStrategy, Step, Strategy } from "../src/strategies/model.ts";
import { VARIANT_KINDS, variantsOf, type Variant, type VariantKind } from "../src/variants/index.ts";

export const SCHEMA = "variant-gate/1";

/** The command that writes the record again. */
export const REGENERATE = "node scripts/variants.ts scripts/data/variants/record.json";

/** The steps of the gate, in the order of the pipeline. The steps `curve` and `room` read no list of edges, so no transform takes them. */
export const GATE_STEPS: readonly Step[] = ["group", "plugs", "router", "highway", "levels", "whole"];

/** One board of the gate. */
export interface GateBoard {
  readonly id: string;
  readonly graph: Graph;
}

/** One variant in the record. `boards` counts the boards where its output differs from the output of its own operator. */
export interface VariantRow {
  readonly step: Step;
  readonly id: string;
  readonly operator: string;
  readonly kind: VariantKind;
  readonly verdict: DistinctRow["verdict"];
  readonly boards: number;
  /** The variant with the same output that counts instead of this one. */
  readonly canonical?: string;
  readonly missing?: readonly string[];
}

/** The counts of one step or of one kind. */
export interface VariantCount {
  readonly variants: number;
  readonly distinct: number;
  readonly duplicates: number;
  readonly same: number;
  readonly noRead: number;
}

const text = (value: unknown): string => JSON.stringify(value);

/** This function gives the groups of a tree with no cells and no digits, in the order of their first nodes. */
function groupsOf(section: Section): object {
  const first = (s: Section): number => s.nodes.reduce((a, b) => Math.min(a, b), Infinity);
  return { nodes: [...section.nodes].sort((a, b) => a - b), children: [...section.children].sort((a, b) => first(a) - first(b)).map(groupsOf) };
}

/** This function gives the zoom levels with their items and links in the order of their ids. */
function levelsOf(levels: readonly Level[]): object {
  const by = <T>(list: readonly T[], key: (item: T) => string): T[] => [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return levels.map((l) => ({ depth: l.depth, items: by(l.items, (x) => x.id), links: by(l.links, (x) => text([x.source, x.target, x.points])) }));
}

/** This function gives the hash of the visible output of a strategy on a board. */
export function visibleHash(strategy: AnyStrategy, graph: Graph): string {
  if (strategy.maxNodes !== undefined && graph.nodes.length > strategy.maxNodes) return REFUSED_PROBE;
  const hash = (value: object): string => outputHash(value, { grid: RECORD_EPS });
  if (strategy.step === "group") return hash(groupsOf(strategy.run(graph)));
  const router = (strategy.step === "router" ? strategy : stepRouterStrategy(strategy as Strategy<RoutedStep>)) as Strategy<"router">;
  const result: Result = router.run(graph);
  if (strategy.step === "levels") return hash({ levels: levelsOf(result.levels ?? []) });
  return hash({ routes: result.routes.map((r) => ({ edge: r.edge, points: r.points })).sort((a, b) => (a.edge < b.edge ? -1 : a.edge > b.edge ? 1 : 0)) });
}

/** This function gives the hashes of a strategy on the boards. A board where the strategy throws has no hash, so the gate gives `no-read`. */
export function hashesOf(strategy: AnyStrategy, boards: readonly GateBoard[], log?: (line: string) => void): OutputHashes {
  const outputs: Record<string, string> = {};
  for (const b of boards) {
    try {
      outputs[b.id] = visibleHash(strategy, b.graph);
    } catch (e) {
      log?.(`${strategy.step}/${strategy.name} on ${b.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { id: strategy.name, stage: strategy.step, outputs };
}

/** This function sends the variants of the strategies of one step through the gate. It gives one row for each variant, by id, and the count of the distinct ones. */
export function gateStep(
  step: Step,
  strategies: readonly AnyStrategy[],
  boards: readonly GateBoard[],
  log?: (line: string) => void,
): { readonly operators: number; readonly distinct: number; readonly rows: VariantRow[] } {
  const own = strategies.filter((s) => s.step === step);
  const operators = own.map((s) => hashesOf(s, boards, log));
  const variants = new Map<string, Variant>();
  for (const s of own) for (const v of variantsOf(s)) variants.set(v.strategy.name, v);
  const names = new Set(own.map((s) => s.name));
  for (const id of variants.keys()) if (names.has(id)) throw new Error(`The step ${step} has a strategy with the name ${id}, so the variant needs another suffix.`);
  const hashes = new Map([...variants.values()].map((v) => [v.strategy.name, hashesOf(v.strategy, boards, log)] as const));
  log?.(`${step}: ${own.length} operators, ${variants.size} variants`);
  const judged = distinctness(operators, [...hashes.values()], { inputs: boards.map((b) => b.id), refused: REFUSED_PROBE });
  const base = new Map(operators.map((o) => [o.id, o.outputs]));
  const rows = judged.map((row): VariantRow => {
    const v = variants.get(row.id)!;
    const before = base.get(v.operator)!;
    const after = hashes.get(row.id)!.outputs;
    return {
      step,
      id: row.id,
      operator: v.operator,
      kind: v.kind,
      verdict: row.verdict,
      boards: boards.filter((b) => after[b.id] !== undefined && before[b.id] !== undefined && after[b.id] !== before[b.id]).length,
      ...(row.canonical === row.id ? {} : { canonical: row.canonical }),
      ...(row.missing.length === 0 ? {} : { missing: row.missing }),
    };
  });
  return { operators: own.length, distinct: distinctCount(judged), rows };
}

/** This function counts the verdicts of some rows. A distinct variant with another canonical is a duplicate, so it does not count. */
export function countRows(rows: readonly VariantRow[]): VariantCount {
  const of = (verdict: VariantRow["verdict"]): VariantRow[] => rows.filter((r) => r.verdict === verdict);
  const distinct = of("distinct");
  return {
    variants: rows.length,
    distinct: distinct.filter((r) => r.canonical === undefined).length,
    duplicates: distinct.filter((r) => r.canonical !== undefined).length,
    same: of("same").length,
    noRead: of("no-read").length,
  };
}

/** This function makes the record: the counts of each step and of each kind, and the rows. */
export function gateRecord(strategies: readonly AnyStrategy[], boards: readonly GateBoard[], steps: readonly Step[] = GATE_STEPS, log?: (line: string) => void) {
  const parts = steps.map((step) => ({ step, ...gateStep(step, strategies, boards, log) }));
  const rows = parts.flatMap((p) => p.rows);
  return {
    schema: SCHEMA,
    boards: boards.map((b) => b.id),
    total: countRows(rows),
    steps: parts.map((p) => ({ step: p.step, operators: p.operators, ...countRows(p.rows) })),
    kinds: VARIANT_KINDS.map((kind) => ({ kind, ...countRows(rows.filter((r) => r.kind === kind)) })),
    rows,
  };
}
