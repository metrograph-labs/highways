/**
 * This module makes the record `move-others/1`.
 * When one box moves by one unit, the record tells if the routes of the other boxes stay (`Z11b.others`). It also tells if the routes of the box follow it (`Z11b.own`).
 * Each router reads the same boards: the 15 families of `screen-v3`, in 5 sets of 10 members, as the screens of the physical routers.
 * For the physical routers and `shared`, the record also splits the crossings of R1. So it tells which part of the crossings each physical router adds.
 */
import { classifySegments } from "@mark1russell7/predicates";
import { mean, median, sd } from "@mark1russell7/rigor-statistics";
import { changeGraph, moveResponse } from "../src/bench/measures/stability.ts";
import { measureQuality, routePairCrossings } from "../src/bench/quality.ts";
import { SCREEN_V3 } from "../src/bench/screen/set.ts";
import { EPS_STEPS } from "../src/geom.ts";
import { Grid } from "../src/grid.ts";
import type { Graph, Result, Route, Router } from "../src/model.ts";
import { nudgeRouter, repelRouter, ROUTERS, springsRouter } from "../src/routers/index.ts";

export const REGENERATE = "node packages/core/scripts/move-others.ts packages/core/scripts/data/move-others/record.json";
/** The version of the record. */
export const SCHEMA = "move-others/1";
/** The member sets: 5 sets of 10 members of each family. The first set is the set of the files of `screen-v3`. */
export const MEMBER_SETS: readonly (readonly number[])[] = [0, 1, 2, 3, 4].map((s) => Array.from({ length: 10 }, (_, k) => 10 * s + k));
/** The seed of the move, as in the screen. */
const SEED = 1;

/** The physical routers, with the router that gives a route when their own route breaks a rule. */
const PHYSICAL: readonly { readonly router: Router; readonly backup: string }[] = [
  { router: repelRouter({ name: "repel" }), backup: "corners" },
  { router: springsRouter({ name: "springs" }), backup: "shared" },
  { router: nudgeRouter({ name: "nudge" }), backup: "shared" },
];
/** The routers of the record: each built-in router and the physical routers. */
export const RACE: readonly Router[] = [...ROUTERS, ...PHYSICAL.map((p) => p.router)];
/** The routers whose crossings the record splits. */
const SPLIT: readonly string[] = ["shared", ...PHYSICAL.map((p) => p.router.name)];

/** The families whose edges stay near their group. A route that moves there disturbs its neighbors. */
export const CLUSTERED: readonly string[] = SCREEN_V3.families.filter((f) => f.cell.edgeShape === "clustered").map((f) => f.name);

/** The parts of the crossings of a result. */
export interface CrossingParts {
  /** The crossings of the drawn ink, as `route.crossings` counts them. Two trunks that cross count one time. */
  readonly painted: number;
  /** The crossings of pairs of routes, as `route.crossings.pairs` counts them. */
  readonly pairs: number;
  /** The strict crossings of a pair of routes after its first one. Two routes that cross two times can always lose these crossings. */
  readonly repeats: number;
  /** The pair crossings with a route of the backup router. */
  readonly backup: number;
}

/** The read of one router on one board. */
export interface BoardRead {
  readonly others: number;
  /** There is no value when the moved box has no edge. */
  readonly own?: number;
  readonly spill: number;
  readonly gain: number;
  readonly crossings?: CrossingParts;
}

/** This function counts the strict crossings of each pair of routes after the first crossing of the pair. */
export function repeatedCrossings(routes: readonly Route[]): number {
  const grid = new Grid<number>(40);
  const legs: { readonly route: number; readonly at: readonly [number, number, number, number] }[] = [];
  routes.forEach((r, route) => {
    for (let i = 1; i < r.points.length; i++) {
      const [a, b] = [r.points[i - 1]!, r.points[i]!];
      const at = [a.x, a.y, b.x, b.y].map((v) => Math.round(v * EPS_STEPS)) as [number, number, number, number];
      if (at[0] === at[2] && at[1] === at[3]) continue;
      grid.addSegment(legs.length, a, b);
      legs.push({ route, at });
    }
  });
  const pairs = new Map<number, number>();
  legs.forEach((leg, i) => {
    const [ax, ay, bx, by] = leg.at;
    grid.querySegment({ x: ax / EPS_STEPS, y: ay / EPS_STEPS }, { x: bx / EPS_STEPS, y: by / EPS_STEPS }, 0, (j) => {
      const other = legs[j]!;
      if (j <= i || other.route === leg.route) return;
      if (classifySegments(ax, ay, bx, by, ...other.at).relation !== "cross") return;
      const key = Math.min(leg.route, other.route) * routes.length + Math.max(leg.route, other.route);
      pairs.set(key, (pairs.get(key) ?? 0) + 1);
    });
  });
  let repeats = 0;
  for (const n of pairs.values()) repeats += n - 1;
  return repeats;
}

const samePoints = (a: Route, b: Route): boolean => a.points.length === b.points.length && a.points.every((p, i) => p.x === b.points[i]!.x && p.y === b.points[i]!.y);

/** This function splits the crossings of a result. `backup` is the result of the backup router on the same board, if the router has one. */
export function crossingParts(graph: Graph, result: Result, backup?: Result): CrossingParts {
  const pairs = routePairCrossings(result.routes).pairs;
  const given = new Map((backup?.routes ?? []).map((r) => [r.edge, r] as const));
  const own = backup === undefined ? result.routes : result.routes.filter((r) => !(given.has(r.edge) && samePoints(r, given.get(r.edge)!)));
  return { painted: measureQuality(graph, result).crossings, pairs, repeats: repeatedCrossings(result.routes), backup: pairs - routePairCrossings(own).pairs };
}

/** This function reads each router on one board. */
export function readBoard(graph: Graph, race: readonly Router[] = RACE): Record<string, BoardRead> | undefined {
  const change = changeGraph(graph, SEED, { edges: false });
  if (change.moved === undefined) return undefined;
  const results = new Map(race.map((r) => [r.name, r.route(graph)] as const));
  return Object.fromEntries(
    race.map((router): [string, BoardRead] => {
      const result = results.get(router.name)!;
      const z = moveResponse(graph, change, result, router.route(change.graph), { seed: SEED })!;
      const backup = PHYSICAL.find((p) => p.router.name === router.name)?.backup;
      const crossings = SPLIT.includes(router.name) ? crossingParts(graph, result, backup === undefined ? undefined : results.get(backup)) : undefined;
      return [router.name, { ...z, ...(crossings === undefined ? {} : { crossings }) }];
    }),
  );
}

/** The boards of one member set: the family of each board and its reads. */
export interface SetReads {
  readonly families: readonly string[];
  readonly reads: readonly Readonly<Record<string, BoardRead>>[];
}

/** This function reads the boards of the members `members` of each family. */
export function readSet(members: readonly number[], families: readonly string[] = SCREEN_V3.families.map((f) => f.name), log?: (line: string) => void): SetReads {
  const names: string[] = [];
  const reads: Record<string, BoardRead>[] = [];
  for (const family of SCREEN_V3.families) {
    if (!families.includes(family.name)) continue;
    for (const k of members) {
      const read = readBoard(family.make(k));
      if (read === undefined) continue;
      names.push(family.name);
      reads.push(read);
    }
    log?.(`${family.name} ${members[0]!}-${members[members.length - 1]!}`);
  }
  return { families: names, reads };
}

/** A mean and a standard deviation over the member sets. */
export interface Spread {
  readonly mean: number;
  readonly sd: number;
}

/** The row of one router: each value is the mean and the SD over the sets of the median of a set. */
export interface MoveRow {
  readonly router: string;
  readonly others: Spread;
  readonly othersClustered: Spread;
  readonly own: Spread;
  readonly spillClustered: Spread;
  readonly gain: Spread;
  /** The share of the boards where each other route stays (`others` is 0). */
  readonly still: number;
}

/** The sums of the parts of the crossings of a router over all the boards. */
export interface PartRow extends CrossingParts {
  readonly router: string;
}

/** This function rounds a value, so the record reads the same on each machine. */
const round = (value: number): number => Math.round(value * 1e6) / 1e6;

const spreadOf = (values: readonly number[]): Spread => ({ mean: round(mean(values)), sd: values.length > 1 ? round(sd(values)) : 0 });

/** This function gives the rows of the routers and the rows of the parts. */
export function moveRows(sets: readonly SetReads[]): { readonly rows: MoveRow[]; readonly parts: PartRow[] } {
  const names = Object.keys(sets[0]!.reads[0]!);
  const over = (name: string, value: (r: BoardRead) => number | undefined, families?: readonly string[]): Spread =>
    spreadOf(
      sets.map(({ families: of, reads }) =>
        median(
          reads.flatMap((r, i) => {
            const v = families === undefined || families.includes(of[i]!) ? value(r[name]!) : undefined;
            return v === undefined ? [] : [v];
          }),
        ),
      ),
    );
  const all = sets.flatMap((s) => s.reads);
  const rows = names.map(
    (router): MoveRow => ({
      router,
      others: over(router, (r) => r.others),
      othersClustered: over(router, (r) => r.others, CLUSTERED),
      own: over(router, (r) => r.own),
      spillClustered: over(router, (r) => r.spill, CLUSTERED),
      gain: over(router, (r) => r.gain),
      still: round(all.filter((r) => r[router]!.others === 0).length / all.length),
    }),
  );
  const parts = names.flatMap((router): PartRow[] => {
    const of = all.flatMap((r) => r[router]!.crossings ?? []);
    if (of.length === 0) return [];
    const sum = (key: keyof CrossingParts): number => of.reduce((s, c) => s + c[key], 0);
    return [{ router, painted: sum("painted"), pairs: sum("pairs"), repeats: sum("repeats"), backup: sum("backup") }];
  });
  return { rows, parts };
}

/** This function reads two small families of the first set. The record holds these rows, so a test compares them with a fresh read in seconds. */
export const sliceRows = (): ReturnType<typeof moveRows> => moveRows([readSet([0, 1], ["tiny-uniform", "small-clustered"])]);
