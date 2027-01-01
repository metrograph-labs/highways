// The dump of the near inputs of the geometric predicates (PREDICATE-CASES), for the exact predicates of the algebra role.
// The command line: `pnpm predicate:dump --set <set> --out <file.jsonl[.gz]> [--steps <a,b>] [--families <a,b>] [--max-lines <n>] [--no-opt-in] [--strategies <key,key> | --cell <i>/<n>] [--deadline-minutes <m>] [--grace-minutes <m>] [--strategy-minutes <m>] [--part-minutes <m>] [--summary <file.md>]`.
// A file name with `.gz` gets the lines with gzip. After `--deadline-minutes`, the script stops, also in the work of a board, and it exits with the code 1.
// The file keeps the lines of the stopped board up to the stop, and its total line has `"stopped": true`.
// A strategy that asks no predicate does not see the deadline. So a dump with a deadline runs in a child process, which ends at most `--grace-minutes` (default `GRACE_MINUTES`) later (`predicate-dump-limit.ts`).
// With named strategies on one board, each strategy also has the limit `--strategy-minutes` (default `STRATEGY_MINUTES`). A new process does the strategies after it.
// The file then has the lines and a total line of each process, as the files of two cells have. The exit code is 1.
// The child gets `--held <folder>` from the script. Do not give it by hand.
// During the work of a board, the script writes the lines that it has (DENSE-DUMP): after each `--part-minutes` (default `PART_MINUTES`), and before each named strategy.
// That part has `"stopped": true` too, and the full board replaces it. So a job that dies keeps the last part. With named strategies, `stoppedAt` gives the strategy in work.
// The file of `--summary` gets a Markdown table of the sums of the total lines. The workflow adds it to the summary of the job.
// With `--cell 2/8`, the script runs the strategies of the cell 2 of 8. Each strategy is in one cell, so the cells together have each near line of the full dump.
// The measures of a strategy read the routes of `corners` on the board, and each strategy makes them again. So the counts of the cells are larger than the counts of the full dump.
// `dumpCells` balances the cells with the times of `data/predicate-dump/costs.json`. A strategy with no time there gets `STOPPED_SECONDS`, so a new strategy needs no change.
// The option `--strategies` runs the named strategies, for example `router/corners,highway/keys`. With one of the two options, the log and the summary give the time of each strategy.
// The workflow `Predicate dump` (.github/workflows/predicate-dump.yml) starts it in CI, one job for each board set. Start only `exact-v1` on a local machine.
//
// The script sets a recorder as the predicate sink (`src/predicate-sink.ts`). Then it runs the screen of each step on each board of the set.
// Thus the recorder sees each test of the predicates with a hook, also the tests of candidate segments in the routers.
// The file has one JSON line for each near test, then one total line for each board. A far test adds only to the counts.
// - A crossing test is near when |orient| <= 1e-9 * scale^2 for one of its 4 triples. The scale is the largest |coordinate| of the 4 points.
//   Its line: `{"case","fn","via","a":[x,y],"b","c","d","floatAnswer","n"}`. A pair with a common end also gets `"sharedEnd": true`.
// - A box test is near when the segment comes within 1e-6 of the outline of the box, or when its clipped length is within 1e-6 of `eps`.
//   Its line: `{"case","fn","via","a","b","box":{x,y,w,h},"eps","floatAnswer","n"}`. The function `geom.segmentHitsRect` gives `"rect":[x0,y0,x1,y1]` in place of `box`.
// - A test of the nearest centre is near when the two nearest centres have distances within 1e-9 * scale of each other.
//   Its line: `{"case","fn","via","p","c1","c2","i1","i2","floatAnswer","n"}`.
// - A side test of the point `p` against the line through `a` and `b` is near when |orient(a, b, p)| <= 1e-9 * scale^2.
//   The scale is the largest |coordinate| of the 3 points. Its line: `{"case","fn","via","p","a","b","floatAnswer","n"}`.
//   The answer is the sign or the boolean that the code uses. A test with a second condition, for a dot product, gives only the side part.
// - The total line: `{"case","totalSegmentPairs","totalBoxTests","totalNearestTests","totalPointSideTests","nearSegmentPairs","nearSharedEnd",`
//   `"nearBoxTests","nearNearestTests","nearPointSideTests","lines","tests","near"}`. A board with a step that threw also gets `errors`.
//   The field `tests` gives the count of each `fn`, and `near` gives the near count of each `fn`.
// The script writes each near input one time for each board. The field `n` counts the repeats of the line on the board.
// The field `via` is the file and the line of the caller of the predicate, at the first test of the line.
// A line of a call site with a rule in `CALL_SITE_RULES` (`src/predicate-sink.ts`) gets the key of the rule as `rule`. The other lines have no `rule`.
// A side test in the body of a function gives the caller of that function as `via`.
// A board with more than `--max-lines` lines (default 200 000) gets no more new lines. Its counts continue, and its total line gets `"truncated": true`.
import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { caseProgress } from "@mark1russell7/rigor-bench/supervise";
import { CASES } from "../src/cases.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import type { Point } from "../src/geom.ts";
import type { Graph } from "../src/model.ts";
import { callSiteRuleOf, setPredicateSink, type PredicateSink } from "../src/predicate-sink.ts";
import { OPT_IN_STRATEGIES } from "../src/strategies/opt-in.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { listStrategies, type Strategy } from "../src/strategies/model.ts";
import { graphInput, screen, SCREEN_SETS, SCREEN_STEPS, type LayoutInput, type ScreenSet, type ScreenStep } from "../src/bench/screen/index.ts";
import { setInputs } from "./corpus-files.ts";
import { boardLine, DumpFile, writeWhole, type DumpLine } from "./predicate-dump-file.ts";
import { GRACE_MINUTES, holdDump, progressOf, readState, STRATEGY_MINUTES, writeState, type DumpState } from "./predicate-dump-limit.ts";

const SCRIPT = fileURLToPath(import.meta.url);
/** The dense board of ROUTE-SCALE: 1 000 boxes and 4 000 edges (`data/scale/README.md`). */
const DENSE_BOARD = resolve(SCRIPT, "../data/scale/route-scale-fixture.json.gz");

/** The relative tolerance of a near orientation: |orient| <= `ORIENT_NEAR` * scale^2. */
export const ORIENT_NEAR = 1e-9;
/** The distance of a near box test: the segment is within this distance of the outline of the box. */
export const BOX_NEAR = 1e-6;
/** The relative tolerance of a near tie of the nearest centre: the gap of the two distances is at most `TIE_NEAR` * scale. */
export const TIE_NEAR = 1e-9;
/** The default limit of the near lines of one board. */
export const MAX_LINES = 200_000;
/** The opt-in routers that are newer than the record of the dump. */
const LATER: ReadonlySet<string> = new Set(["rules", "seams", "shared-stretch", "energy", "xpbd"]);

/**
 * The opt-in routers of `src/routers`. The step `router` of the dump runs them with the built-in routers, because some of them have their own copy of a predicate.
 * The router `portfolio` is not in the list, because it runs the built-in routers again.
 * The list has no router of `LATER`, so the rows of a dump stay the same.
 */
export const OPT_IN_ROUTERS: readonly Strategy<"router">[] = OPT_IN_STRATEGIES.filter((s) => s.name !== "portfolio" && !LATER.has(s.name)) as readonly Strategy<"router">[];

const orient = (a: Point, b: Point, c: Point): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** This function tells if a crossing test of the segments `ab` and `cd` is near: one of its 4 orientations is near 0. */
export function crossIsNear(a: Point, b: Point, c: Point, d: Point): boolean {
  const s = Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(b.x), Math.abs(b.y), Math.abs(c.x), Math.abs(c.y), Math.abs(d.x), Math.abs(d.y));
  const tol = ORIENT_NEAR * s * s;
  return Math.abs(orient(c, d, a)) <= tol || Math.abs(orient(c, d, b)) <= tol || Math.abs(orient(a, b, c)) <= tol || Math.abs(orient(a, b, d)) <= tol;
}

/** This function tells if a side test of the point `p` against the line through `a` and `b` is near: its orientation is near 0. */
export function sideIsNear(p: Point, a: Point, b: Point): boolean {
  const s = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(a.x), Math.abs(a.y), Math.abs(b.x), Math.abs(b.y));
  return Math.abs(orient(a, b, p)) <= ORIENT_NEAR * s * s;
}

/**
 * This function gives the depth of the deepest point of the segment `ab` in the box from (`x0`, `y0`) to (`x1`, `y1`).
 * The depth of a point is the least of its 4 distances to the lines of the sides, with a minus sign outside the box.
 * Thus a negative depth is minus the distance of the segment to the box, in the max norm.
 */
export function segmentDepth(a: Point, b: Point, x0: number, y0: number, x1: number, y1: number): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // The 4 depths are linear in t: p[i] + q[i] t.
  const p = [a.x - x0, x1 - a.x, a.y - y0, y1 - a.y];
  const q = [dx, -dx, dy, -dy];
  const depth = (t: number): number => Math.min(p[0]! + q[0]! * t, p[1]! + q[1]! * t, p[2]! + q[2]! * t, p[3]! + q[3]! * t);
  // The least of linear functions is concave, so its largest value is at an end or where two of the lines meet.
  let best = Math.max(depth(0), depth(1));
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++) {
      if (q[i] === q[j]) continue;
      const t = (p[j]! - p[i]!) / (q[i]! - q[j]!);
      if (t > 0 && t < 1) best = Math.max(best, depth(t));
    }
  return best;
}

/** This function gives the length of the part of the segment `ab` in the box, with the clip of `segmentHitsRect`. A segment outside the box gives 0. */
export function clipLength(a: Point, b: Point, x0: number, y0: number, x1: number, y1: number): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q, lo, hi] of [
    [a.x, dx, x0, x1],
    [a.y, dy, y0, y1],
  ] as const) {
    if (q === 0) {
      if (p <= lo || p >= hi) return 0;
      continue;
    }
    const ta = (lo - p) / q;
    const tb = (hi - p) / q;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 > t1) return 0;
  }
  return (t1 - t0) * Math.sqrt(dx * dx + dy * dy);
}

/**
 * This function tells if a box test is near. A test is near when the segment comes within `BOX_NEAR` of the outline of the box.
 * A test is also near when the clipped length of the segment is within `BOX_NEAR` of `eps`.
 */
export function boxIsNear(a: Point, b: Point, x0: number, y0: number, x1: number, y1: number, eps: number): boolean {
  const depth = segmentDepth(a, b, x0, y0, x1, y1);
  if (Math.abs(depth) <= BOX_NEAR) return true;
  return depth > BOX_NEAR && Math.abs(clipLength(a, b, x0, y0, x1, y1) - eps) <= BOX_NEAR;
}

/** This function gives the indices of the two nearest centres of `p`, with their distances, or `undefined` for fewer than 2 centres. */
export function twoNearest(p: Point, centres: readonly Point[]): { i1: number; i2: number; d1: number; d2: number } | undefined {
  if (centres.length < 2) return undefined;
  let i1 = -1;
  let i2 = -1;
  let d1 = Infinity;
  let d2 = Infinity;
  centres.forEach((c, i) => {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < d1) [i2, d2, i1, d1] = [i1, d1, i, d];
    else if (d < d2) [i2, d2] = [i, d];
  });
  return { i1, i2, d1, d2 };
}

const xy = (p: Point): [number, number] => [p.x, p.y];

const same = (p: Point, q: Point): boolean => p.x === q.x && p.y === q.y;

/** This function tells if an end of the segment `ab` is an end of the segment `cd`. Then an orientation is exactly 0 in floats too. */
export function sharesEnd(a: Point, b: Point, c: Point, d: Point): boolean {
  return same(a, c) || same(a, d) || same(b, c) || same(b, d);
}

/** This function gives the caller of a predicate as `<file>:<line>`, from the stack. It skips the frames of the recorder and of the predicate. */
function callerOf(): string | undefined {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 12;
  const stack = new Error().stack ?? "";
  Error.stackTraceLimit = limit;
  const frames = stack
    .split("\n")
    .slice(1)
    .flatMap((line) => {
      const m = /\(?([^()\s]+?):(\d+):\d+\)?\s*$/.exec(line.trim());
      return m ? [{ file: m[1]!.replace(/\\/g, "/"), line: m[2]! }] : [];
    })
    .filter((f) => !f.file.endsWith("/predicate-dump.ts") && !f.file.endsWith("/predicate-sink.ts"));
  // The first frame is the predicate. The second frame is its caller.
  const f = frames[1];
  if (!f) return undefined;
  const at = f.file.lastIndexOf("/packages/core/");
  return `${at >= 0 ? f.file.slice(at + "/packages/core/".length) : f.file.slice(f.file.lastIndexOf("/") + 1)}:${f.line}`;
}

/** The counts of one board. */
interface BoardCounts {
  pairs: number;
  boxes: number;
  nearest: number;
  nearPairs: number;
  nearShared: number;
  nearBoxes: number;
  nearNearest: number;
  sides: number;
  nearSides: number;
  readonly tests: Map<string, number>;
  readonly near: Map<string, number>;
}

const add = (m: Map<string, number>, k: string): void => {
  m.set(k, (m.get(k) ?? 0) + 1);
};

/**
 * The recorder of the predicate tests of the boards. `begin` starts a board, and `end` gives the lines of the board.
 * It implements `PredicateSink`, so `setPredicateSink` can set it.
 */
export class PredicateRecorder implements PredicateSink {
  private board = "";
  private counts: BoardCounts = PredicateRecorder.empty();
  private lines = new Map<string, Record<string, unknown> & { n: number }>();
  private truncated = false;

  private readonly maxLines: number;

  /** This constructor sets the limit of the near lines of one board. */
  constructor(maxLines: number = MAX_LINES) {
    this.maxLines = maxLines;
  }

  private static empty(): BoardCounts {
    return { pairs: 0, boxes: 0, nearest: 0, nearPairs: 0, nearShared: 0, nearBoxes: 0, nearNearest: 0, sides: 0, nearSides: 0, tests: new Map(), near: new Map() };
  }

  /** This function starts the board `name`. It clears the counts and the lines of the board before it. */
  begin(name: string): void {
    this.board = name;
    this.counts = PredicateRecorder.empty();
    this.lines = new Map();
    this.truncated = false;
  }

  private keep(fn: string, key: string, make: () => Record<string, unknown>): void {
    const line = this.lines.get(key);
    if (line) {
      line.n++;
      return;
    }
    if (this.lines.size >= this.maxLines) {
      this.truncated = true;
      return;
    }
    const via = callerOf();
    const rule = callSiteRuleOf(fn);
    this.lines.set(key, { case: this.board, ...make(), ...(rule !== undefined ? { rule } : {}), ...(via !== undefined ? { via } : {}), n: 1 });
  }

  /** This function records one crossing test. */
  cross(fn: string, a: Point, b: Point, c: Point, d: Point, answer: boolean): void {
    this.counts.pairs++;
    add(this.counts.tests, fn);
    if (!crossIsNear(a, b, c, d)) return;
    this.counts.nearPairs++;
    add(this.counts.near, fn);
    const shared = sharesEnd(a, b, c, d);
    if (shared) this.counts.nearShared++;
    this.keep(fn, `${fn}|${a.x},${a.y},${b.x},${b.y},${c.x},${c.y},${d.x},${d.y}|${answer}`, () => ({ fn, a: xy(a), b: xy(b), c: xy(c), d: xy(d), floatAnswer: answer, ...(shared ? { sharedEnd: true } : {}) }));
  }

  /** This function records one box test. */
  box(fn: string, a: Point, b: Point, x0: number, y0: number, x1: number, y1: number, eps: number, answer: boolean, box?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): void {
    this.counts.boxes++;
    add(this.counts.tests, fn);
    if (!boxIsNear(a, b, x0, y0, x1, y1, eps)) return;
    this.counts.nearBoxes++;
    add(this.counts.near, fn);
    const shape = box ? `${box.x},${box.y},${box.w},${box.h}` : `${x0},${y0},${x1},${y1}`;
    this.keep(fn, `${fn}|${a.x},${a.y},${b.x},${b.y}|${shape}|${eps}|${answer}`, () => ({
      fn,
      a: xy(a),
      b: xy(b),
      ...(box ? { box: { x: box.x, y: box.y, w: box.w, h: box.h } } : { rect: [x0, y0, x1, y1] }),
      eps,
      floatAnswer: answer,
    }));
  }

  /** This function records one test of the nearest centre. */
  nearest(fn: string, p: Point, centres: readonly Point[], answer: number): void {
    this.counts.nearest++;
    add(this.counts.tests, fn);
    const two = twoNearest(p, centres);
    if (!two) return;
    const c1 = centres[two.i1]!;
    const c2 = centres[two.i2]!;
    const s = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(c1.x), Math.abs(c1.y), Math.abs(c2.x), Math.abs(c2.y));
    if (Math.abs(two.d2 - two.d1) > TIE_NEAR * s) return;
    this.counts.nearNearest++;
    add(this.counts.near, fn);
    this.keep(fn, `${fn}|${p.x},${p.y},${c1.x},${c1.y},${c2.x},${c2.y}|${two.i1},${two.i2}|${answer}`, () => ({ fn, p: xy(p), c1: xy(c1), c2: xy(c2), i1: two.i1, i2: two.i2, floatAnswer: answer }));
  }

  /** This function records one side test of a point against a line. */
  side(fn: string, p: Point, a: Point, b: Point, answer: boolean | number): void {
    this.counts.sides++;
    add(this.counts.tests, fn);
    if (!sideIsNear(p, a, b)) return;
    this.counts.nearSides++;
    add(this.counts.near, fn);
    this.keep(fn, `${fn}|${p.x},${p.y},${a.x},${a.y},${b.x},${b.y}|${answer}`, () => ({ fn, p: xy(p), a: xy(a), b: xy(b), floatAnswer: answer }));
  }

  /** This function gives the near lines of the board, then its total line, as JSON objects. */
  end(): Record<string, unknown>[] {
    const c = this.counts;
    const total = {
      case: this.board,
      totalSegmentPairs: c.pairs,
      totalBoxTests: c.boxes,
      totalNearestTests: c.nearest,
      totalPointSideTests: c.sides,
      nearSegmentPairs: c.nearPairs,
      nearSharedEnd: c.nearShared,
      nearBoxTests: c.nearBoxes,
      nearNearestTests: c.nearNearest,
      nearPointSideTests: c.nearSides,
      lines: this.lines.size,
      tests: Object.fromEntries([...c.tests].sort(([x], [y]) => x.localeCompare(y))),
      near: Object.fromEntries([...c.near].sort(([x], [y]) => x.localeCompare(y))),
      ...(this.truncated ? { truncated: true } : {}),
    };
    return [...this.lines.values(), total];
  }
}

/** The key of a strategy in a dump: its step and its name, for example `router/corners`. */
export type StrategyKey = `${ScreenStep}/${string}`;

/** This function gives the keys of the strategies that a dump of `steps` runs. With `optIn`, the routers of `OPT_IN_ROUTERS` are in the list. */
export function strategyKeys(steps: readonly ScreenStep[], optIn = false): StrategyKey[] {
  return steps.flatMap((step) => [
    ...listStrategies(STRATEGIES, step).map((s): StrategyKey => `${step}/${s.name}`),
    ...(step === "router" && optIn ? OPT_IN_ROUTERS.map((s): StrategyKey => `router/${s.name}`) : []),
  ]);
}

/** The time that the plan of the cells gives to a strategy with no full run in the record: 30 minutes. The strategies that a probe stopped are in this group. */
export const STOPPED_SECONDS = 1800;

/** The recorded time of one strategy on the boards of a set. With `stopped`, the probe ended the run, so the full time is larger. */
export interface DumpCost {
  readonly strategy: StrategyKey;
  readonly seconds: number;
  readonly stopped: boolean;
}

/** This function gives the recorded times of a set, or an empty list for a set with no record. */
export function dumpCosts(set: string): readonly DumpCost[] {
  const file = JSON.parse(readFileSync(resolve(SCRIPT, "../data/predicate-dump/costs.json"), "utf8")) as { readonly sets: Readonly<Record<string, readonly DumpCost[]>> };
  return file.sets[set] ?? [];
}

/**
 * This function splits the strategies of a dump into `count` cells. Each strategy is in exactly one cell.
 * It takes the longest strategy first and puts it in the cell with the least time. An equal time goes to the first cell, so each machine gives the same plan.
 */
export function dumpCells(keys: readonly StrategyKey[], costs: readonly DumpCost[], count: number): StrategyKey[][] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError(`The count of the cells is an integer of 1 or more, not ${count}.`);
  const time = new Map(costs.map((c) => [c.strategy, c.stopped ? Math.max(c.seconds, STOPPED_SECONDS) : c.seconds]));
  const cells = Array.from({ length: count }, () => ({ seconds: 0, keys: [] as StrategyKey[] }));
  const jobs = keys.map((key) => ({ key, seconds: time.get(key) ?? STOPPED_SECONDS })).sort((a, b) => b.seconds - a.seconds);
  for (const job of jobs) {
    const cell = cells.reduce((least, c) => (c.seconds < least.seconds ? c : least));
    cell.seconds += job.seconds;
    cell.keys.push(job.key);
  }
  return cells.map((c) => c.keys);
}

/** This function reads the option `--cell`, for example `2/8`. It gives the index from 0 and the count. */
export function readCell(text: string): { readonly index: number; readonly count: number } {
  const m = /^(\d+)\/(\d+)$/u.exec(text);
  const [cell, count] = [Number(m?.[1] ?? 0), Number(m?.[2] ?? 0)];
  if (cell < 1 || cell > count) throw new RangeError(`--cell needs a cell and a count, for example 2/8, not "${text}".`);
  return { index: cell - 1, count };
}

/** The time of one strategy in a dump of named strategies. */
export interface StrategyTime {
  readonly strategy: StrategyKey;
  readonly seconds: number;
  /** The value is `true` for the strategy that the deadline stopped. */
  readonly stopped: boolean;
}

/** A board set of the dump: its boards as screen inputs, and the steps of the screen on each board. */
export interface DumpSet {
  readonly id: string;
  readonly inputs: () => LayoutInput[];
  readonly steps: readonly ScreenStep[];
  /** With `true`, the step `router` also runs `OPT_IN_ROUTERS`. */
  readonly optIn: boolean;
}

/** The counts of the edges of the smaller dense boards. Each one is a share of the 4 000 edges of the dense board. */
export const DENSE_EDGES = [500, 1000, 2000] as const;

/** This function gives the dense board. With `edges`, it takes that count of its edges at equal steps through the list, so each part of the board loses the same share. */
function denseGraph(edges?: number): Graph {
  const { graph } = JSON.parse(gunzipSync(readFileSync(DENSE_BOARD)).toString("utf8")) as { graph: Graph };
  if (edges === undefined) return graph;
  const step = graph.edges.length / edges;
  return { ...graph, edges: graph.edges.filter((_, i) => i % step === 0) };
}

/** This function gives a screen input of a board that is in no screen set. */
function boardInput(set: string, name: string, graph: Graph): LayoutInput {
  return graphInput(graph, { id: `${set}/${name}`, set, family: name, seed: 0, generator: null });
}

/**
 * The board sets of the dump. The screen sets run each step of the screen, on the files of each set in `corpus/<set>/`.
 * The set `fixtures` has the fixtures of the benchmark up to 1 000 nodes (seed 0) and its 3 case boards.
 * The set `fixtures-large` has the fixture of 10 000 nodes, with the steps `router` and `group`, as the large parts of the workflow `Bench`. The screen set `counts-10k-v1` has the same steps.
 * The set `dense-board` has the dense board of ROUTE-SCALE, with the steps `router` and `highway`.
 * The sets of `DENSE_EDGES` have the same boxes with fewer edges, for the time of the dump as a law over the edges (DENSE-DUMP).
 * The step `router` of each set except `fixtures-large`, `counts-10k-v1` and the dense boards also runs `OPT_IN_ROUTERS`.
 */
export const DUMP_SETS: Readonly<Record<string, DumpSet>> = Object.fromEntries(
  ([
    ...Object.keys(SCREEN_SETS).map((id): DumpSet => ({ id, inputs: () => setInputs(SCREEN_SETS[id]!), ...(id === "counts-10k-v1" ? { steps: ["router", "group"], optIn: false } : { steps: SCREEN_STEPS, optIn: true }) })),
    {
      id: "fixtures",
      inputs: () => [
        ...FIXTURES.filter((f) => f.nodes <= 1000).map((f) => boardInput("fixtures", f.name, makeFixture(f))),
        ...CASES.map((c) => boardInput("fixtures", c.name, c.make())),
      ],
      steps: SCREEN_STEPS,
      optIn: true,
    },
    { id: "fixtures-large", inputs: () => FIXTURES.filter((f) => f.nodes === 10_000).map((f) => boardInput("fixtures-large", f.name, makeFixture(f))), steps: ["router", "group"], optIn: false },
    { id: "dense-board", inputs: () => [boardInput("dense-board", "route-scale", denseGraph())], steps: ["router", "highway"], optIn: false },
    ...DENSE_EDGES.map((edges): DumpSet => ({ id: `dense-board-${edges}`, inputs: () => [boardInput(`dense-board-${edges}`, "route-scale", denseGraph(edges))], steps: ["router", "highway"], optIn: false })),
  ] satisfies DumpSet[]).map((s) => [s.id, s] as const),
);

/** The error that ends the work of a board when `stop` of `dumpBoards` gives `true`. */
export class DumpStopped extends Error {
  /** This constructor names the board that the stop ended. */
  constructor(board: string) {
    super(`The stop ended the board ${board}.`);
    this.name = "DumpStopped";
  }
}

/** The count of the predicate tests between two questions to `stop` in the work of a board. */
export const STOP_EVERY = 100_000;

/** The minutes between two parts of a board in work. A part of the largest board has `MAX_LINES` lines, so its write takes little of that time. */
export const PART_MINUTES = 5;

/** The error of a part that the disk did not take. The sink throws it in the work of a router, and it is not an error of the router. */
export class PartFailed extends Error {
  /** This constructor keeps the error of the write as the cause. */
  constructor(board: string, cause: unknown) {
    super(`The dump cannot write a part of the board ${board}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "PartFailed";
  }
}

/** The writer of the parts of a board in work. */
export interface DumpParts {
  /** This function tells if the time of the next part is here. The sink asks it after each `stopEvery` tests. */
  readonly due: () => boolean;
  /** This function gets the lines that the board has at this time. Its total line has `"stopped": true`. */
  readonly write: (lines: readonly DumpLine[]) => void;
}

/** This function gives parts with `every` milliseconds between two writes. A write before a strategy also starts the time again. */
export function timedParts(every: number, write: DumpParts["write"], now: () => number = Date.now): DumpParts {
  let last = now();
  return {
    due: () => now() - last >= every,
    write: (lines) => {
      write(lines);
      last = now();
    },
  };
}

/**
 * This function gives a sink that sends each test to `recorder` and asks `stop` after each `every` tests.
 * When `stop` gives `true`, the sink throws `DumpStopped`. If not, it calls `pulse`, which writes a part when one is due.
 * Thus a board that runs for hours stops at the deadline: the set dense-board has 1 board (run 46730410439 of 12-01 hit the job limit of 4 h).
 */
function stoppingSink(recorder: PredicateRecorder, board: string, stop: () => boolean, every: number, pulse: () => void): PredicateSink {
  let left = every;
  const tick = (): void => {
    if (--left > 0) return;
    left = every;
    if (stop()) throw new DumpStopped(board);
    pulse();
  };
  return {
    cross: (...a) => { recorder.cross(...a); tick(); },
    box: (...a) => { recorder.box(...a); tick(); },
    nearest: (...a) => { recorder.nearest(...a); tick(); },
    side: (...a) => { recorder.side(...a); tick(); },
  };
}

/**
 * This function runs the screen of each step on one board. It gives the errors of the steps that threw. The recorder sees the tests.
 * With `optIn`, the step `router` also runs `OPT_IN_ROUTERS`.
 * With `only`, each step runs only the strategies of the list, and a step with no strategy in the list does not run.
 */
export function screenBoard(input: LayoutInput, steps: readonly ScreenStep[], optIn = false, only?: readonly StrategyKey[]): string[] {
  const set: ScreenSet = { id: input.set, families: [] };
  const errors: string[] = [];
  for (const step of steps) {
    const names = only?.filter((k) => k.startsWith(`${step}/`)).map((k) => k.slice(step.length + 1));
    if (names?.length === 0) continue;
    try {
      const extra = step === "router" && optIn ? OPT_IN_ROUTERS : [];
      const chosen = names === undefined ? extra : names.map((name) => extra.find((s) => s.name === name) ?? name);
      // The step `highway` runs without its base routers, because the step `router` runs them.
      screen(step, chosen, { set, inputs: [input], baseline: names === undefined, ...(step === "highway" ? { baseRouters: [] } : {}) });
    } catch (e) {
      // The stop of the deadline ends the board, and a failed write ends the dump. They are not errors of the step.
      if (e instanceof DumpStopped || e instanceof PartFailed) throw e;
      errors.push(`${step}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return errors;
}

/**
 * This function runs `screenBoard` for each strategy of `only`, one after the other, and gives the time of each one to `note`.
 * Each strategy makes the routes of `corners` again for its measures, so the counts of the tests are larger than those of one call. The near lines are the same.
 * A stop ends the list. The strategy of the stop gets `stopped`, so the log names the strategy that needs more time.
 * Before each strategy, the function calls `begin`. The time of a strategy does not have the time of that call.
 */
export function screenEach(input: LayoutInput, steps: readonly ScreenStep[], optIn: boolean, only: readonly StrategyKey[], note: (time: StrategyTime) => void, begin: (strategy: StrategyKey) => void = () => {}): string[] {
  return only.flatMap((strategy) => {
    begin(strategy);
    const start = performance.now();
    let stopped = true;
    try {
      const errors = screenBoard(input, steps, optIn, [strategy]);
      stopped = false;
      return errors;
    } catch (e) {
      stopped = e instanceof DumpStopped;
      throw e;
    } finally {
      note({ strategy, seconds: (performance.now() - start) / 1000, stopped });
    }
  });
}

/** This function gives the Markdown table of the times, longest first. A strategy on more than one board has the sum of its times. */
export function timesText(times: readonly StrategyTime[], planned: number): string {
  const sums = new Map<StrategyKey, { seconds: number; stopped: boolean }>();
  for (const t of times) {
    const row = sums.get(t.strategy) ?? { seconds: 0, stopped: false };
    sums.set(t.strategy, { seconds: row.seconds + t.seconds, stopped: row.stopped || t.stopped });
  }
  const rows = [...sums].sort(([, a], [, b]) => b.seconds - a.seconds).map(([key, t]) => `| ${key} | ${t.seconds.toFixed(1)}${t.stopped ? ", stopped" : ""} |`);
  return [`${sums.size} of ${planned} strategies ran.`, "", "| strategy | seconds |", "|---|---:|", ...rows, ""].join("\n");
}

/**
 * This function dumps the boards: for each input, it starts the board in the recorder and runs `run` with the sink set.
 * It gives the lines of each board to `write`, and one summary line of each board to `log`. The sink is `null` again at the end.
 * Before each board, and after each `stopEvery` tests (`STOP_EVERY`) in a board, it asks `stop`. When `stop` gives `true`, the function starts no more boards.
 * A board that the stop ended gives its lines up to the stop, and its total line gets `"stopped": true`.
 * With `parts`, the function also gives the lines of the board in work when `due` tells it, and each time that `run` calls `begin`.
 * The key of the last `begin` is `stoppedAt` in the total line of a part and of a stop.
 * The function gives the count of the boards that it dumped in full.
 */
export function dumpBoards(
  inputs: readonly LayoutInput[],
  run: (input: LayoutInput, begin: (strategy: StrategyKey) => void) => readonly string[],
  write: (lines: readonly DumpLine[]) => void,
  options: { readonly maxLines?: number; readonly log?: (line: string) => void; readonly stop?: () => boolean; readonly stopEvery?: number; readonly parts?: DumpParts } = {},
): number {
  const recorder = new PredicateRecorder(options.maxLines ?? MAX_LINES);
  let done = 0;
  for (const input of inputs) {
    if (options.stop?.() === true) break;
    recorder.begin(input.id);
    const start = Date.now();
    let errors: readonly string[] = [];
    let stopped = false;
    let at: StrategyKey | undefined;
    const mark = (total: DumpLine): void => {
      total["stopped"] = true;
      if (at !== undefined) total["stoppedAt"] = at;
    };
    const part = (): void => {
      const lines = recorder.end();
      mark(lines[lines.length - 1]!);
      try {
        options.parts?.write(lines);
      } catch (e) {
        throw new PartFailed(input.id, e);
      }
    };
    const pulse = (): void => {
      if (options.parts?.due() === true) part();
    };
    setPredicateSink(options.stop || options.parts ? stoppingSink(recorder, input.id, options.stop ?? (() => false), options.stopEvery ?? STOP_EVERY, pulse) : recorder);
    try {
      errors = run(input, (strategy) => {
        at = strategy;
        part();
      });
    } catch (e) {
      if (!(e instanceof DumpStopped)) throw e;
      stopped = true;
    } finally {
      setPredicateSink(null);
    }
    const lines = recorder.end();
    const total = lines[lines.length - 1]!;
    if (errors.length > 0) total["errors"] = errors;
    if (stopped) mark(total);
    write(lines);
    options.log?.(boardLine(total, (Date.now() - start) / 1000, errors));
    if (stopped) break;
    done++;
  }
  return done;
}

/**
 * This function gives the Markdown summary of the total lines of a dump. The summary has the sums of the counts, and the tests of each `fn`.
 * It names the boards with `truncated` and the boards with `errors`.
 */
export function summaryText(set: string, totals: readonly Record<string, unknown>[], boards: number, seconds: number): string {
  const sum = (key: string): number => totals.reduce((s, t) => s + Number(t[key] ?? 0), 0);
  const byFn = new Map<string, { tests: number; near: number }>();
  for (const t of totals)
    for (const [kind, counts] of [
      ["tests", t["tests"]],
      ["near", t["near"]],
    ] as const)
      for (const [fn, n] of Object.entries((counts ?? {}) as Record<string, number>)) {
        const row = byFn.get(fn) ?? { tests: 0, near: 0 };
        row[kind] += n;
        byFn.set(fn, row);
      }
  const truncated = totals.filter((t) => t["truncated"] === true).map((t) => String(t["case"]));
  const failed = totals.filter((t) => t["errors"] !== undefined).map((t) => String(t["case"]));
  const cut = totals.filter((t) => t["stopped"] === true);
  // A board with a stopped strategy also has the total line of the process after it, and it is not a full board.
  const full = totals.filter((t) => !cut.some((c) => c["case"] === t["case"]));
  const at = cut.map((t) => `${String(t["case"])}${t["stoppedAt"] === undefined ? "" : ` in ${String(t["stoppedAt"])}`}`);
  const names = (list: readonly string[]): string => (list.length === 0 ? "none" : list.slice(0, 10).join(", ") + (list.length > 10 ? `, and ${list.length - 10} more` : ""));
  return [
    `## Predicate dump of ${set}`,
    "",
    `${full.length} of ${boards} boards in ${seconds.toFixed(0)} s.${cut.length > 0 ? ` The counts also have the part of ${at.join(", ")}, up to its stop.` : ""}`,
    "",
    "| count | tests | near | near with a common end |",
    "|---|---:|---:|---:|",
    `| segment pairs | ${sum("totalSegmentPairs")} | ${sum("nearSegmentPairs")} | ${sum("nearSharedEnd")} |`,
    `| box tests | ${sum("totalBoxTests")} | ${sum("nearBoxTests")} | |`,
    `| nearest centre | ${sum("totalNearestTests")} | ${sum("nearNearestTests")} | |`,
    `| point-side tests | ${sum("totalPointSideTests")} | ${sum("nearPointSideTests")} | |`,
    `| lines | | ${sum("lines")} | |`,
    "",
    "| fn | tests | near |",
    "|---|---:|---:|",
    ...[...byFn].sort(([x], [y]) => x.localeCompare(y)).map(([fn, r]) => `| ${fn} | ${r.tests} | ${r.near} |`),
    "",
    `Boards with truncated lines: ${names(truncated)}.`,
    "",
    `Boards with a step that threw: ${names(failed)}.`,
    "",
  ].join("\n");
}

const main = (() => {
  try {
    return realpathSync(process.argv[1] ?? "") === realpathSync(SCRIPT);
  } catch {
    return false;
  }
})();
if (main) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const list = (name: string): string[] | undefined => opt(name)?.split(",").map((x) => x.trim()).filter((x) => x.length > 0);
  const id = opt("--set");
  const set = id === undefined ? undefined : DUMP_SETS[id];
  if (!set) throw new Error(`--set needs one of ${Object.keys(DUMP_SETS).join(", ")}, not "${id ?? ""}".`);
  const out = opt("--out");
  if (out === undefined) throw new Error("--out needs the file of the lines.");
  const steps = (list("--steps") ?? set.steps) as ScreenStep[];
  for (const step of steps) if (!SCREEN_STEPS.includes(step)) throw new Error(`There is no step "${step}". The steps are ${SCREEN_STEPS.join(", ")}.`);
  const optIn = set.optIn && !args.includes("--no-opt-in");
  const cell = opt("--cell") === undefined ? undefined : readCell(opt("--cell")!);
  const named = list("--strategies") as StrategyKey[] | undefined;
  if (cell !== undefined && named !== undefined) throw new Error("--cell and --strategies are two ways to name the strategies. Give one of them.");
  const known = strategyKeys(steps, optIn);
  const only = cell === undefined ? named : dumpCells(known, dumpCosts(set.id), cell.count)[cell.index]!;
  for (const key of only ?? []) if (!known.includes(key)) throw new Error(`There is no strategy "${key}" in the steps ${steps.join(", ")}. The strategies are ${known.join(", ")}.`);
  const families = list("--families");
  const maxLines = Number(opt("--max-lines") ?? MAX_LINES);
  if (!Number.isInteger(maxLines) || maxLines < 0) throw new Error(`--max-lines needs an integer of 0 or more, not "${opt("--max-lines")}".`);
  const deadline = Number(opt("--deadline-minutes") ?? Infinity);
  if (!(deadline > 0)) throw new Error(`--deadline-minutes needs a number above 0, not "${opt("--deadline-minutes")}".`);
  const partMinutes = Number(opt("--part-minutes") ?? PART_MINUTES);
  if (!(partMinutes > 0)) throw new Error(`--part-minutes needs a number above 0, not "${opt("--part-minutes")}".`);
  const inputs = set.inputs().filter((i) => families?.includes(i.family) ?? true);
  const grace = Number(opt("--grace-minutes") ?? GRACE_MINUTES);
  if (!(grace > 0)) throw new Error(`--grace-minutes needs a number above 0, not "${opt("--grace-minutes")}".`);
  const strategyMinutes = Number(opt("--strategy-minutes") ?? STRATEGY_MINUTES);
  if (!(strategyMinutes > 0)) throw new Error(`--strategy-minutes needs a number above 0, not "${opt("--strategy-minutes")}".`);
  const summary = opt("--summary");
  const writeSummary = (state: DumpState): void => {
    if (summary !== undefined) writeWhole(resolve(summary), summaryText(set.id, state.totals, inputs.length, (Date.now() - state.began) / 1000) + (only === undefined ? "" : `\n${timesText(state.times as readonly StrategyTime[], state.planned)}`));
  };
  const held = opt("--held");
  // A strategy of a set with more than one board starts again on each board, so it has no limit of its own.
  const strategies = only !== undefined && only.length > 0 && inputs.length === 1;
  if (Number.isFinite(deadline) && held === undefined) {
    const rest = args.filter((_, i) => !strategies || ![args[i], args[i - 1]].some((a) => a === "--cell" || a === "--strategies"));
    new DumpFile(out);
    process.exit(
      await holdDump({
        ids: strategies ? only : [set.id],
        strategies,
        command: (left, folder) => [process.execPath, ...process.execArgv, SCRIPT, ...rest, ...(strategies ? ["--strategies", left.join(",")] : []), "--held", folder],
        deadlineMinutes: deadline,
        graceMinutes: grace,
        strategyMinutes,
        summarize: writeSummary,
        log: (line) => void process.stderr.write(`${line}\n`),
      }),
    );
  }
  const file = new DumpFile(out, held !== undefined);
  const from = Date.now();
  const earlier = held === undefined ? undefined : readState(held);
  const start = earlier?.began ?? from;
  const totals: DumpLine[] = [...(earlier?.totals ?? [])];
  const times: StrategyTime[] = [...((earlier?.times ?? []) as readonly StrategyTime[])];
  const progress = held === undefined ? undefined : caseProgress(progressOf(held));
  let since = from;
  let running: string | undefined;
  /** This function gives the state to the process that holds the dump, and writes the summary. */
  const report = (lines: readonly DumpLine[]): void => {
    const state: DumpState = { began: start, from, since, planned: earlier?.planned ?? only?.length ?? 0, totals: lines, times };
    if (held !== undefined) writeState(held, state);
    writeSummary(state);
  };
  /** This function starts the next case of the progress file. The results of the case before it are on the disk. */
  const next = (id?: string): void => {
    if (running !== undefined) progress?.end(running);
    if (id !== undefined) progress?.start(id);
    running = id;
  };
  if (!strategies) next(set.id);
  const note = (time: StrategyTime): void => {
    times.push(time);
    process.stderr.write(`${time.strategy}: ${time.seconds.toFixed(1)} s${time.stopped ? ", stopped" : ""}\n`);
  };
  if (only !== undefined) process.stderr.write(`${only.length} of ${known.length} strategies: ${only.join(", ")}\n`);
  const done = dumpBoards(
    inputs,
    (input, begin) => {
      if (only === undefined) return screenBoard(input, steps, optIn);
      return screenEach(input, steps, optIn, only, note, (strategy) => {
        since = Date.now();
        begin(strategy);
        if (strategies) next(strategy);
      });
    },
    (lines) => {
      totals.push(lines[lines.length - 1]!);
      file.board(lines);
      report(totals);
    },
    {
      maxLines,
      log: (line) => process.stderr.write(line + "\n"),
      stop: () => Date.now() - start > deadline * 60_000,
      parts: timedParts(partMinutes * 60_000, (lines) => {
        file.part(lines);
        report([...totals, lines[lines.length - 1]!]);
      }),
    },
  );
  console.log(`${done} of ${inputs.length} boards of ${set.id}, steps ${steps.join(", ")}, in ${((Date.now() - start) / 1000).toFixed(1)} s: ${file.path}`);
  report(totals);
  // A dump that stopped at its deadline is not complete, so the script fails. Its file keeps the boards that it dumped.
  if (done < inputs.length) {
    const partial = totals.length > done ? ` The file has the lines of ${inputs[done]!.id} up to the stop, with "stopped": true in its total line.` : "";
    console.log(`The deadline of ${deadline} min stopped the dump in the board ${inputs[done]!.id}.${partial} The boards after it are not in the file.`);
    process.exitCode = 1;
  } else next();
}
