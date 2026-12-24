/**
 * The record `gap-lanes/1`: the lanes of the links in the gaps of a board, with each lane rule of `gapLanes`.
 * It reads four ideas against the left-edge rule (EDA-004):
 *
 * - EDA-005: the dogleg rule.
 * - EDA-006: the greedy channel router.
 * - EDA-007: the switchbox of a junction.
 * - EDA-013: the lane order of all gaps together.
 *
 * Each value is a count or a length, so the record is the same on each machine.
 *
 * The predictions, from before the first run of the rules. They came in the same commit as the rules:
 *
 * - `dogleg`: the lanes fall by 5% or more on `grid-400`, and by less on the case boards. The bends of a link (R3) rise by 0.2 or less.
 * - `greedy`: the lanes equal the density, so they fall by 5% or more on two boards. R3 rises by more than 0.2.
 * - `passes`: the crossings fall by 5% to 15%, so they do not reach the 15% of the keep rule.
 * - The switchbox: only two lanes with corners on opposite sides can cross two times. Less than 5% of the crossings of a junction come from such a pair.
 *
 * The predictions for the two later options and for the bound. Their commit is before the commit of the first run:
 *
 * - `spareLanes` 1 with `jogCost` 2: on `grid-400` the lanes stay 10% or more below the left edge, and the crossings rise by 1.5% or less.
 *   On `case-many-groups` given, the lanes fall by less than 5%, so the keep rule fails there. The spare lanes with 2 give the crossings of the left edge within 1%.
 * - `minPart` 2 with `dogleg`: no part is shorter than two lanes. On `grid-400` the lanes rise by 1 point or less against `maxJogs` 1 alone.
 * - The bound of EDA-013: 90% or more of the crossings with 8 passes stay with each lane order. So no method reaches the 15% of the keep rule.
 */
import { laneBound, type LaneBound } from "../src/bench/lane-bound.ts";
import { benchTracks, farLinks, type TrackArm, type TrackBenchRow } from "../src/bench/room.ts";
import { CASES, nestedGridBoard, packedGridBoard } from "../src/cases.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import type { Graph } from "../src/model.ts";
import { makeRoom, roomLinks } from "../src/room/index.ts";
import { gapLanes } from "../src/room/lanes.ts";

/** The command that writes the record. */
export const REGENERATE = "node packages/core/scripts/gap-lanes.ts packages/core/scripts/data/gap-lanes/record.json";

/** The arms of the record. The first arm is the rule that the others compare with. */
export const ARMS: readonly TrackArm[] = [
  "left-edge",
  "stack",
  "free",
  { tracks: "dogleg", maxJogs: 1 },
  { tracks: "dogleg", maxJogs: 2 },
  { tracks: "greedy", jogCost: 1 },
  { tracks: "dogleg", maxJogs: 1, minPart: 2 },
  { tracks: "greedy", jogCost: 2 },
  { tracks: "greedy", jogCost: 2, spareLanes: 1 },
  { tracks: "greedy", jogCost: 2, spareLanes: 2 },
  { tracks: "greedy", jogCost: 1, minPart: 2 },
  { tracks: "left-edge", passes: 8 },
  { tracks: "stack", passes: 8 },
];

/** The boards of the record: the case boards, the two packed boards and the fixtures up to 400 nodes. */
export const BOARDS: readonly { readonly name: string; readonly make: () => Graph }[] = [
  ...CASES.map((c) => ({ name: c.name, make: c.make })),
  { name: "packed-grid", make: packedGridBoard },
  { name: "nested-grid", make: nestedGridBoard },
  ...FIXTURES.filter((f) => f.nodes <= 400).map((f) => ({ name: f.name, make: () => makeFixture(f) })),
];

/** The change of one arm on one board against the first arm. */
export interface LaneChange {
  readonly fixture: string;
  readonly board: string;
  readonly rule: string;
  /** The change of the lanes, as a share. */
  readonly lanes: number;
  /** The change of the crossings between two links, as a share. */
  readonly pairs: number;
  /** The change of the crossings inside the junctions, as a share. */
  readonly junctions: number;
  /** The change of the mean bends of a link (R3). */
  readonly bends: number;
}

/** The name of an arm in the record. */
const ruleOf = (r: TrackBenchRow): string => `${r.tracks} ${r.option}`.trim();

/** This function gives the share that `now` is above `base`, with four digits. */
const share = (now: number, base: number): number => (base === 0 ? 0 : Math.round(((now - base) / base) * 1e4) / 1e4);

/** This function reads the arms on the boards with the names `names`. A board without lanes gives no row. */
export function laneRows(names: readonly string[] = BOARDS.map((b) => b.name)): TrackBenchRow[] {
  return BOARDS.filter((b) => names.includes(b.name)).flatMap((b) => benchTracks(b.name, b.make(), 4, ARMS).filter((r) => r.lanes > 0));
}

/** The crossings that no lane order removes, on one board: the bound of EDA-013. */
export interface BoundRow extends LaneBound {
  readonly fixture: string;
  readonly board: string;
  /** The largest fall of the crossings that a better lane order can give, as a share of the crossings with 8 passes. */
  readonly room: number;
}

/** This function reads the bound on the boards with the names `names`, against the left-edge rule with 8 passes. A board without lanes gives no row. */
export function boundRows(names: readonly string[] = BOARDS.map((b) => b.name)): BoundRow[] {
  return BOARDS.filter((b) => names.includes(b.name)).flatMap((b) => {
    const { nodes, edges } = b.make();
    const open = makeRoom(nodes, roomLinks({ nodes, edges }), { gutter: 8, spacing: 4, method: "routes" }).items;
    return [["given", nodes] as const, ["open", open] as const].flatMap(([board, items]) => {
      const level = farLinks({ nodes: items, edges });
      const bound = laneBound(items, level, gapLanes(items, level, { spacing: 4, tracks: "left-edge", passes: 8 }));
      return bound.crossings === 0 ? [] : [{ fixture: b.name, board, ...bound, room: Math.round((1 - bound.least / bound.crossings) * 1e4) / 1e4 }];
    });
  });
}

/** This function gives the change of each arm against the first arm, on each board. */
export function laneChanges(rows: readonly TrackBenchRow[]): LaneChange[] {
  const out: LaneChange[] = [];
  let base = rows[0]!;
  for (const r of rows) {
    if (r.fixture !== base.fixture || r.board !== base.board) base = r;
    if (r === base) continue;
    out.push({ fixture: r.fixture, board: r.board, rule: ruleOf(r), lanes: share(r.lanes, base.lanes), pairs: share(r.pairs, base.pairs), junctions: share(r.junctions, base.junctions), bends: Math.round((r.bends - base.bends) * 1e4) / 1e4 });
  }
  return out;
}

/** One line of the answers: the boards where an arm meets the keep rule of its idea. */
export interface KeepRead {
  readonly idea: string;
  readonly rule: string;
  readonly keep: string;
  readonly meets: readonly string[];
  readonly misses: readonly string[];
}

/** The boards of the keep rules. */
const KEEP_BOARDS = ["case-many-groups", "grid-400"];

/** This function reads the keep rule of each idea on the boards that the rule names. */
export function keepReads(changes: readonly LaneChange[]): KeepRead[] {
  const read = (idea: string, rule: string, keep: string, test: (c: LaneChange) => boolean): KeepRead => {
    const own = changes.filter((c) => c.rule === rule && KEEP_BOARDS.includes(c.fixture));
    const name = (c: LaneChange): string => `${c.fixture} ${c.board}`;
    return { idea, rule, keep, meets: own.filter(test).map(name), misses: own.filter((c) => !test(c)).map(name) };
  };
  const fewer = (c: LaneChange): boolean => c.lanes <= -0.05 && c.bends <= 0.2;
  const lanes = "lanes -5%, R3 +0.2 at most";
  return [
    read("EDA-005", "dogleg maxJogs 1", lanes, fewer),
    read("EDA-005", "dogleg maxJogs 2", lanes, fewer),
    read("EDA-006", "greedy jogCost 1", lanes, fewer),
    read("EDA-005", "dogleg maxJogs 1, minPart 2", lanes, fewer),
    read("EDA-006", "greedy jogCost 2", lanes, fewer),
    read("EDA-006", "greedy jogCost 2, spareLanes 1", lanes, fewer),
    read("EDA-006", "greedy jogCost 2, spareLanes 2", lanes, fewer),
    read("EDA-006", "greedy jogCost 1, minPart 2", lanes, fewer),
    read("EDA-007", "left-edge passes 8", "junction crossings -20%, R3 +0.1 at most", (c) => c.junctions <= -0.2 && c.bends <= 0.1),
    read("EDA-013", "left-edge passes 8", "crossings -15%, lanes +5% at most", (c) => c.pairs <= -0.15 && c.lanes <= 0.05),
  ];
}

/** The record. */
export interface GapLanesRecord {
  readonly format: "gap-lanes/1";
  readonly regenerate: string;
  readonly rows: readonly TrackBenchRow[];
  readonly changes: readonly LaneChange[];
  readonly keep: readonly KeepRead[];
  readonly bounds: readonly BoundRow[];
}

/** This function gives the record of the rows and the bounds. */
export function laneRecord(rows: readonly TrackBenchRow[], bounds: readonly BoundRow[]): GapLanesRecord {
  const changes = laneChanges(rows);
  return { format: "gap-lanes/1", regenerate: REGENERATE, rows, changes, keep: keepReads(changes), bounds };
}
