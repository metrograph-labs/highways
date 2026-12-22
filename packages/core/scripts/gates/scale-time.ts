// The claim "the head is not slower than the base" on the times of the router screen, report only (SCALE-TIME-VERDICT).
// `notSlowerVerdict` of `@mark1russell7/rigor-bench` answers the claim for each router, with the A/A arm of the same rounds.
// The verdict decides no check at this time. The count of its false blocks comes first.
import { notSlowerVerdict, type NotSlowerVerdict, type PairedTime } from "@mark1russell7/rigor-bench";
import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { roundTimes } from "./home-verdict.ts";
import { aaId, type PairedReport } from "./paired.ts";

/** The margin of the claim: a router can be 5% slower. The verdict takes it on a log scale. */
export const SCALE_MARGIN = Math.log(1.05);

/**
 * This function gives the records of a list in turn: one with the arm `a` first, then one with the arm `b` first.
 * The arms of the screen rotate, so one order has 2 of 3 rounds. The verdict takes the first records of a list and pairs equal orders.
 * Without this step, the first records never have the same orders as those of the A/A arm, and no count of rounds gives a read.
 */
export function inTurn(records: readonly PairedTime[]): PairedTime[] {
  const [a, b] = [records.filter((r) => r.first === "a"), records.filter((r) => r.first !== "a")];
  return Array.from({ length: Math.min(a.length, b.length) }, (_, i) => [a[i]!, b[i]!]).flat();
}

const verdictOf = (candidate: readonly PairedTime[], aa: readonly PairedTime[]): NotSlowerVerdict =>
  // The screen is one job, so the verdict asks for one. A shared cause of the job is thus not in the level.
  notSlowerVerdict([{ job: "screen", candidate, aa }], { margin: SCALE_MARGIN, jobs: 1 });

const inputsOf = (report: PairedReport): string[] => report.inputs.map((i) => i.id);

/** This function gives the verdict of the arm `arm` of a report against its base, one case for each router. */
export function scaleTime(report: PairedReport, arm: string): NotSlowerVerdict {
  const of = (id: string): PairedTime[] => inputsOf(report).flatMap((input) => inTurn(roundTimes(report, input, report.base, id)));
  return verdictOf(of(arm), of(aaId(report.base)));
}

/**
 * This function gives the verdict of the A/A arm against itself: the odd pairs of each order against the even pairs.
 * The two sides run the same code, so each read "slower" is a false block.
 */
export function scaleTimeAA(report: PairedReport): NotSlowerVerdict {
  const rows = inputsOf(report).map((input) => inTurn(roundTimes(report, input, report.base, aaId(report.base))));
  const half = (side: number): PairedTime[] => rows.flatMap((list) => list.filter((_, i) => Math.floor(i / 2) % 2 === side));
  return verdictOf(half(0), half(1));
}

/** One clean run of CI: the ratio of the median time of the head over that of the base, for each router. */
export interface CleanRun {
  readonly run: string;
  readonly aa: { readonly p10: number; readonly p90: number };
  readonly ratio: Readonly<Record<string, number>>;
}

/** The false blocks of the two rules on clean runs. */
export interface FalseBlocks {
  /** The reads of the table: a router of a run whose ratio is over the A/A band of that run. */
  readonly band: { readonly reads: number; readonly slower: number; readonly runs: number; readonly runsWithSlower: number };
  /** The reads of the verdict on random halves of the runs. Each half has the same code on both sides. */
  readonly verdict: { readonly splits: number; readonly reads: number; readonly slower: number; readonly notSlower: number; readonly noRead: number; readonly splitsWithSlower: number };
}

/**
 * This function counts the false blocks of the table and of the verdict on clean runs, in which no code or no route changed.
 * For the verdict, each run is one pair. A seeded split puts the runs in two halves, the candidate and the A/A arm.
 * The splits use the same runs again, so their count is not a count of independent tests.
 */
export function falseBlocks(rows: readonly CleanRun[], splits = 200): FalseBlocks {
  const over = rows.map((r) => Object.values(r.ratio).filter((x) => x > r.aa.p90).length);
  const random = mulberry32(seedOf("scale-time/splits"));
  const count = { slower: 0, "not slower": 0, "no read": 0 };
  let withSlower = 0;
  for (let s = 0; s < splits; s++) {
    const order = rows.map((row) => ({ row, at: random() })).sort((x, y) => x.at - y.at).map((x) => x.row);
    const half = Math.floor(order.length / 2);
    const side = (part: readonly CleanRun[]): PairedTime[] =>
      part.flatMap((r, i) => Object.entries(r.ratio).map(([router, ratio]) => ({ case: router, round: i, first: i % 2 === 0 ? "a" as const : "b" as const, a: 1, b: ratio })));
    const v = verdictOf(side(order.slice(0, half)), side(order.slice(half, 2 * half)));
    for (const c of v.cases) count[c.read]++;
    if (v.blocks.length > 0) withSlower++;
  }
  return {
    band: { reads: rows.reduce((n, r) => n + Object.keys(r.ratio).length, 0), slower: over.reduce((x, y) => x + y, 0), runs: rows.length, runsWithSlower: over.filter((n) => n > 0).length },
    verdict: { splits, reads: count.slower + count["not slower"] + count["no read"], slower: count.slower, notSlower: count["not slower"], noRead: count["no read"], splitsWithSlower: withSlower },
  };
}

/** This function gives the Markdown lines of the verdict of a report and of the false blocks of its A/A arm. */
export function scaleTimeText(report: PairedReport, arm: string): string[] {
  const [v, aa] = [scaleTime(report, arm), scaleTimeAA(report)];
  const pairs = (c: NotSlowerVerdict["cases"][number]): number => c.jobs[0]?.rounds ?? 0;
  const count = (read: string, of: NotSlowerVerdict): number => of.cases.filter((c) => c.read === read).length;
  return [
    `The claim "not slower by more than 5%", report only: ${count("not slower", v)} not slower, ${count("slower", v)} slower, ${count("no read", v)} no read.`,
    `The first look needs ${v.looks[0]} pairs, and this run gives ${Math.min(...v.cases.map(pairs))}. A no read is not a pass.`,
    `The A/A arm against itself: ${count("slower", aa)} false blocks and ${count("no read", aa)} no read of ${aa.cases.length} routers.`,
  ];
}
