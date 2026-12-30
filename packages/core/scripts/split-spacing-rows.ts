/**
 * This module makes the rows of the record `split-spacing/1` (SPLIT-SPACING).
 * Each row reads the same samples with the two denominators of the spacing error, so the record shows the change of method on one run.
 * The record also holds the rows of `split-spacing-bisect.ts`, which read the older commits.
 * The rows `openings` read each board of the set `screen-v3`. They count the samples whose lanes are more than two gaps apart (LANE-OPENING).
 */
import { benchHighways, SPACING_METHOD, SPACING_WIDE, type SpacingSample } from "../src/bench/curves.ts";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_V3, screenInputs } from "../src/bench/screen/set.ts";
import { CASES } from "../src/cases.ts";
import { outerGraph } from "../src/model.ts";
import { byCollection, trunksRouter } from "../src/routers/trunks.ts";

export const SCHEMA = "split-spacing/1";
export const REGENERATE = "node packages/core/scripts/split-spacing.ts packages/core/scripts/data/split-spacing/record.json";

/** The method of the rows before LANE-ROOM. */
export const FIXED_METHOD = "fixed-spacing";

/** The name of each option of the leave of a lane. */
export const LEAVES = ["split", "part"] as const;

/** The cells of the table of the README file. */
const CELLS = [
  { router: "trunks", board: "case-dense-groups" },
  { router: "trunks-all", board: "case-dense-groups" },
  { router: "trunks-all", board: "case-many-groups" },
] as const;

/** The read of one denominator over the samples of one row. */
export interface MethodRead {
  readonly method: string;
  readonly worst: number;
  readonly mean: number;
  readonly overWide: number;
  readonly overWidePairs: number;
  /** The samples with an error over 100%: the lanes are more than two denominators apart. */
  readonly overDouble: number;
}

/** One row of the record. */
export interface SpacingRow {
  readonly router: string;
  readonly board: string;
  readonly leave: (typeof LEAVES)[number];
  readonly samples: number;
  /** The read against the gap of each pair of lanes. It is the read of the measure. */
  readonly pairGap: MethodRead;
  /** The read of the same samples against the fixed spacing. */
  readonly fixed: MethodRead;
  /** The sample with the largest error against the gap of its pair. */
  readonly worstSample: {
    readonly lanes: readonly [string, string];
    readonly at: readonly [number, number];
    readonly distance: number;
    readonly gap: number;
    readonly spacing: number;
    readonly lanesOfSegment: number;
    readonly segmentLength: number;
    readonly errorOnGap: number;
    readonly errorOnSpacing: number;
  } | null;
}

/** This function rounds a value, so the record reads the same on each machine. */
const round = (value: number): number => Math.round(value * 1e6) / 1e6;

/** This function reads the samples against one denominator. */
function read(samples: readonly SpacingSample[], method: string, denominator: (s: SpacingSample) => number): MethodRead {
  const errors = samples.map((s) => Math.abs(s.distance - denominator(s)) / denominator(s));
  const wide = samples.filter((_, i) => errors[i]! > SPACING_WIDE);
  return {
    method,
    worst: round(errors.reduce((a, b) => Math.max(a, b), 0)),
    mean: round(errors.reduce((a, b) => a + b, 0) / Math.max(samples.length, 1)),
    overWide: wide.length,
    overWidePairs: new Set(wide.map((s) => [...s.edges].sort().join("|"))).size,
    overDouble: errors.filter((e) => e > 1).length,
  };
}

/** This function gives the rows of the record. */
export function spacingRows(): SpacingRow[] {
  const rows: SpacingRow[] = [];
  for (const cell of CELLS) {
    const board = CASES.find((c) => c.name === cell.board)!;
    for (const leave of LEAVES) {
      const samples: SpacingSample[] = [];
      const rule = cell.router === "trunks" ? byCollection : () => "all" as const;
      const router = trunksRouter({ name: cell.router, rule, leave });
      benchHighways(router, board.name, board.make(), { onSample: (s) => samples.push(s) });
      const worst = samples.reduce<SpacingSample | null>((a, s) => (a && Math.abs(a.distance - a.gap) / a.gap >= Math.abs(s.distance - s.gap) / s.gap ? a : s), null);
      rows.push({
        router: cell.router,
        board: cell.board,
        leave,
        samples: samples.length,
        pairGap: read(samples, SPACING_METHOD, (s) => s.gap),
        fixed: read(samples, FIXED_METHOD, (s) => s.spacing),
        worstSample: worst && {
          lanes: worst.edges,
          at: [round(worst.at.x), round(worst.at.y)],
          distance: round(worst.distance),
          gap: round(worst.gap),
          spacing: round(worst.spacing),
          lanesOfSegment: worst.lanes,
          segmentLength: round(worst.length),
          errorOnGap: round(Math.abs(worst.distance - worst.gap) / worst.gap),
          errorOnSpacing: round(Math.abs(worst.distance - worst.spacing) / worst.spacing),
        },
      });
    }
  }
  return rows;
}

/** The openings of the lanes on the boards of one family, on `trunks-all`. */
export interface OpeningRow {
  readonly family: string;
  readonly leave: (typeof LEAVES)[number];
  readonly boards: number;
  readonly samples: number;
  /** The samples whose lanes are more than two times the gap of their pair apart. */
  readonly open: number;
  /** The pairs of lanes with such a sample, over the boards. */
  readonly openPairs: number;
  /** The boards with such a sample. */
  readonly openBoards: number;
  /** The largest distance of two lanes as a ratio to the gap of their pair. A family with no sample has `null`. */
  readonly worst: number | null;
}

/** This function gives the openings of `trunks-all` for each family of the set `screen-v3` and each leave. With `keep`, it reads only the families that `keep` takes. */
export function openingRows(keep: (family: string) => boolean = () => true): OpeningRow[] {
  const rows = new Map<string, { -readonly [K in keyof OpeningRow]: OpeningRow[K] }>();
  for (const input of screenInputs(SCREEN_V3)) {
    if (!keep(input.family)) continue;
    const graph = outerGraph(inputGraph(input));
    for (const leave of LEAVES) {
      const key = `${input.family}/${leave}`;
      const row = rows.get(key) ?? { family: input.family, leave, boards: 0, samples: 0, open: 0, openPairs: 0, openBoards: 0, worst: null };
      rows.set(key, row);
      const pairs = new Set<string>();
      benchHighways(trunksRouter({ name: "trunks-all", rule: () => "all", leave }), input.family, graph, {
        onSample: ({ distance, gap, edges }) => {
          row.samples++;
          row.worst = Math.max(row.worst ?? 0, round(distance / gap));
          if (distance <= 2 * gap) return;
          row.open++;
          pairs.add([...edges].sort().join("|"));
        },
      });
      row.boards++;
      row.openPairs += pairs.size;
      if (pairs.size > 0) row.openBoards++;
    }
  }
  return [...rows.values()];
}

/** One row of `split-spacing-bisect.ts`: `trunks-all` on `case-many-groups` at one commit. */
export interface BisectRow {
  readonly commit: string;
  readonly leave: (typeof LEAVES)[number];
  readonly method: string;
  readonly samples: number;
  readonly worst: number;
  readonly mean: number;
  readonly overWide: number;
  readonly worstSample: { readonly lanes: readonly string[]; readonly distance: number; readonly denominator: number };
}
