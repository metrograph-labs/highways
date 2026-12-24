/**
 * This module makes the record `joint-win/1`: the routers that win on a set of measures taken together.
 * A control wins almost each measure of the routes alone, so a win on one measure tells nothing (`control-wins/1`).
 * A real router survives when no control dominates it and it beats a control on each measure of the set. The function `jointClaim` of rigor-bench gives the verdict.
 * A router that survives has a win only when no control ties it on each measure.
 *
 * The set, the arms, the seeds and the level have their choice before the read. The seeds 0 to 2 helped to choose the set, so they claim nothing and have their own read.
 */
import { checkMeasures, jointClaim } from "@mark1russell7/rigor-bench";
import { benchRun } from "../src/bench/run.ts";
import { MEASURES } from "../src/bench/screen/measures.ts";
import { routeMeasures } from "../src/bench/suite.ts";
import { highwaysRegistry } from "../src/families/index.ts";
import type { Router } from "../src/model.ts";
import { seamsRouter } from "../src/routers/index.ts";
import { CONTROLS, routerNamed } from "./control-wins-rows.ts";
import { DRAWS, NAMES, shiftRows } from "./route-pairs-rows.ts";

/** The command that writes the record again. */
export const REGENERATE = "node packages/core/scripts/joint-win.ts packages/core/scripts/data/joint-win/record.json";
/** The version of the record. */
export const SCHEMA = "joint-win/1";
/** The date of the check. The rules have no date limit, so the date changes no verdict. */
export const AS_OF = "2026-12-22";
/** The measures of the set. Each control buys some of them and loses another. */
export const JOINT_SET = ["route.through", "route.crossings.pairs", "route.detour.q95", "route.overlap.peak", "route.clearance.tight", "route.length"] as const;
/** The real routers. */
export const ARMS = [...NAMES, "seams"] as const;
/** The seeds that carry the claim, and the seeds that helped to choose the set. */
export const CLAIM_SEEDS = { from: 3, to: 23 } as const;
export const SEEN_SEEDS = { from: 0, to: 2 } as const;
/** The size of the shift of the vertices for the resolution of the pair count. It is the largest size of `route-pairs/2` that is not its control. */
export const SHIFT = 1e-7;
/** The 25 families of the claim. A family from after the choice of the set does not join it. */
export const FAMILIES: readonly string[] = [
  "tiny-uniform", "small-clustered", "dense-groups", "hub-chain", "many-groups", "packed-grid", "frame-rows", "pipeline", "fan-out", "two-hubs", "uneven-sizes", "thin-bars", "sparse-long",
  "local-mesh", "bipartite", "bottleneck", "parallel-edges", "maze", "channel", "comb", "spiral", "switchbox", "escape", "rings", "walled-level",
];
/** The families and the seeds of the part that the test routes again. */
export const SLICE = { families: ["tiny-uniform", "bottleneck"], seeds: { from: 3, to: 3 } } as const;

const MEASURE = new Map(MEASURES.map((m) => [m.name, m]));
const SEAMS: Router = seamsRouter({ name: "seams" });
const routerOf = (name: string): Router => (name === SEAMS.name ? SEAMS : routerNamed(name));

/** The values of one board: the measures of `JOINT_SET` for each arm and each control, in their order. */
export interface JointBoard {
  readonly family: string;
  readonly seed: number;
  /** The arms and the controls whose pair count comes from a sample. */
  readonly sampled: readonly string[];
  /** The largest change of the pair count of a real router when its vertices move by `SHIFT`. */
  readonly moves: number;
  readonly values: Readonly<Record<string, readonly number[]>>;
}

/** This function reads the arms and the controls on the boards of the families. */
export function readJoint(families: readonly string[], seeds: { readonly from: number; readonly to: number }, log?: (line: string) => void): JointBoard[] {
  const registry = highwaysRegistry();
  const boards: JointBoard[] = [];
  const keys = JOINT_SET.map((name) => MEASURE.get(name)!.key);
  for (const family of families) {
    for (let seed = seeds.from; seed <= seeds.to; seed++) {
      const board = registry.generate(family, seed).graph;
      const values: Record<string, number[]> = {};
      const sampled: string[] = [];
      let moves = 0;
      for (const name of [...ARMS, ...CONTROLS]) {
        const { row, result } = benchRun(routerOf(name), family, board, 1);
        const all = routeMeasures(board, result, row);
        const own = keys.map((key) => all[key] ?? Number.NaN);
        if (own.some((v) => !Number.isFinite(v))) throw new Error(`The router ${name} has no value of a measure of the set on ${family}/${seed}.`);
        values[name] = own.map((v) => Number(v.toFixed(6)));
        if (all["R1.pairsEstimated"] === 1) sampled.push(name);
        else if ((ARMS as readonly string[]).includes(name))
          for (const s of shiftRows(result.routes, all["R1.pairs"]!, `joint-win/${family}/${seed}/${name}`, [SHIFT])) moves = Math.max(moves, ...[...s.one, ...s.each].map(Math.abs));
      }
      boards.push({ family, seed, sampled, moves, values });
    }
    log?.(family);
  }
  return boards;
}

/** The verdict of one real router on a set of measures. */
export interface JointRow {
  readonly router: string;
  readonly verdict: "survives" | "dominated" | "not-ahead" | "no-read";
  readonly dominatedBy: readonly string[];
  /** The controls that tie the router on each measure. A tie is no win. */
  readonly equalledBy: readonly string[];
  /** The measures where the router beats no control. */
  readonly notAhead: readonly string[];
}

/**
 * This function is true when a router has a joint win. The verdict `survives` alone is not enough: a copy of a control survives when it beats the other controls.
 * So a router that ties a control on each measure has no win, because it earned nothing over that control.
 */
export const hasWin = (row: JointRow): boolean => row.verdict === "survives" && row.equalledBy.length === 0;

/** One read: the boards, the measures and the verdict of each router. */
export interface JointRead {
  readonly boards: number;
  readonly measures: readonly string[];
  readonly rows: readonly JointRow[];
}

/** The set without `route.through`. The straight line pays only on that measure. */
export const WITHOUT_THROUGH: readonly string[] = JOINT_SET.filter((m) => m !== "route.through");

/** This function gives the smallest change of the pair count that counts: the largest move of the count under a shift of the vertices. */
export const pairsResolution = (boards: readonly JointBoard[]): number => boards.reduce((m, b) => Math.max(m, b.moves), 0);

/**
 * This function gives the read of a set of boards, whole or with one stratum for each family.
 * A sample does not compare with a full count. So a board where one router has a sampled pair count gives no value of that measure.
 */
export function jointReads(boards: readonly JointBoard[], byFamily: boolean, resolution: number): (family?: string) => { readonly with: JointRead; readonly without: JointRead } {
  const groups = [...ARMS, ...CONTROLS];
  const rows = boards.flatMap((b) =>
    groups.flatMap((group) =>
      JOINT_SET.flatMap((measure, i) =>
        measure === "route.crossings.pairs" && b.sampled.length > 0
          ? []
          : [{ measure, group, key: `${b.family}/${b.seed}`, value: b.values[group]![i]!, ...(byFamily ? { stratum: b.family } : {}) }],
      ),
    ),
  );
  const check = checkMeasures(rows, {
    controls: CONTROLS,
    asOf: AS_OF,
    rules: JOINT_SET.map((measure) => ({
      measure,
      sense: MEASURE.get(measure)!.better,
      controls: CONTROLS,
      partners: JOINT_SET.filter((m) => m !== measure),
      ...(measure === "route.crossings.pairs" ? { resolution } : {}),
    })),
  });
  return (family) => {
    const count = family === undefined ? boards.length : boards.filter((b) => b.family === family).length;
    const read = (measures: readonly string[]): JointRead => ({
      boards: count,
      measures,
      rows: ARMS.map((router) => {
        const c = jointClaim(check, measures, router, family);
        return { router, verdict: c.verdict, dominatedBy: c.dominatedBy, equalledBy: c.equalledBy, notAhead: c.notAhead };
      }),
    });
    return { with: read(JOINT_SET), without: read(WITHOUT_THROUGH) };
  };
}

/** This function gives the reads of the record from the values of its boards. */
export function jointSummary(claim: readonly JointBoard[], seen: readonly JointBoard[]) {
  const resolution = pairsResolution(claim);
  const families = [...new Set(claim.map((b) => b.family))];
  const strata = jointReads(claim, true, resolution);
  const perFamily = Object.fromEntries(families.map((f) => [f, strata(f)]));
  return {
    resolution,
    sampledBoards: claim.filter((b) => b.sampled.length > 0).length,
    whole: jointReads(claim, false, resolution)(),
    seen: jointReads(seen, false, pairsResolution(seen))(),
    /** The count of families where each router has a win, on the set with `route.through`. */
    familiesWon: Object.fromEntries(ARMS.map((router) => [router, families.filter((f) => perFamily[f]!.with.rows.some((r) => r.router === router && hasWin(r))).length])),
    /** The families where no real router has a win. */
    familiesWithNoWin: families.filter((f) => !perFamily[f]!.with.rows.some(hasWin)),
    /** The families where a router survives and a control ties it on each measure. That is no win. */
    familiesTied: Object.fromEntries(ARMS.map((router) => [router, families.filter((f) => perFamily[f]!.with.rows.some((r) => r.router === router && r.verdict === "survives" && !hasWin(r)))])),
    perFamily,
  };
}

/** The date of the forecasts. It is before the first read of the claim boards on 2026-12-22. */
export const FORECAST_DATE = "2026-11-05";
/** The date when the first record of the claim boards came. */
export const FIRST_READ_DATE = "2026-12-22";

type JointSummary = ReturnType<typeof jointSummary>;
const rowIn = (read: JointRead, router: string): JointRow => read.rows.find((r) => r.router === router)!;

/** The forecasts of the study. Each one has its test on the reads, so a new record gives a new answer. */
export const FORECASTS: readonly { readonly claim: string; readonly holds: (s: JointSummary) => boolean }[] = [
  { claim: "corners survives on the whole read", holds: (s) => rowIn(s.whole.with, "corners").verdict === "survives" },
  { claim: "shared-all survives on the whole read", holds: (s) => rowIn(s.whole.with, "shared-all").verdict === "survives" },
  { claim: "sections-site fails on the whole read, and route.crossings.pairs is a cause", holds: (s) => rowIn(s.whole.with, "sections-site").verdict !== "survives" && rowIn(s.whole.with, "sections-site").notAhead.includes("route.crossings.pairs") },
  { claim: "no control dominates a real router on the whole read", holds: (s) => s.whole.with.rows.every((r) => r.dominatedBy.length === 0) },
  { claim: "straight dominates a real router without route.through", holds: (s) => s.whole.without.rows.some((r) => r.dominatedBy.includes("straight")) },
  { claim: "one or more families have no joint win", holds: (s) => s.familiesWithNoWin.length > 0 },
  { claim: "corners has a joint win on less than half of the families", holds: (s) => s.familiesWon["corners"]! < Object.keys(s.perFamily).length / 2 },
];

/** This function gives the forecasts with their date and the answer of the reads. */
export const forecastAnswers = (summary: JointSummary) => ({ date: FORECAST_DATE, firstRead: FIRST_READ_DATE, answers: FORECASTS.map(({ claim, holds }) => ({ claim, holds: holds(summary) })) });

/** This function gives the record. */
export function jointRecord(claim: readonly JointBoard[], seen: readonly JointBoard[]) {
  const summary = jointSummary(claim, seen);
  return { schema: SCHEMA, regenerate: REGENERATE, set: JOINT_SET, arms: ARMS, controls: CONTROLS, seeds: { claim: CLAIM_SEEDS, seen: SEEN_SEEDS }, shift: SHIFT, draws: DRAWS, forecasts: forecastAnswers(summary), summary, claim, seen };
}

/** This function gives the text of the record: one board on each line. */
export function jointText(record: ReturnType<typeof jointRecord>): string {
  const { claim, seen, ...head } = record;
  const lines = (boards: readonly JointBoard[]): string => boards.map((b) => `  ${JSON.stringify(b)}`).join(",\n");
  return `${JSON.stringify(head, null, 1).slice(0, -2)},\n "claim": [\n${lines(claim)}\n ],\n "seen": [\n${lines(seen)}\n ]\n}\n`;
}
