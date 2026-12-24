// The fixed runs of the win test of `scripts/promotion.ts`: a pair with a known win, and copies with a known loss (`flip.ts --check win`).
// The records and the times are made, so the answer of each run is known before the test reads it. A run of CI has no such answer.
// This module imports no package, because `flip.ts` imports it.
import type { PairedEnv } from "./paired.ts";
import { aaId } from "./paired.ts";
import { roundsReport } from "./time-gate.ts";

/** The names of the two strategies of the fixed run. */
export const WIN_PAIR = { base: "flip-base", candidate: "flip-candidate" } as const;
/** The families of the inputs. Each family has `WIN_SEEDS` inputs. */
export const WIN_FAMILIES: readonly string[] = ["a", "b", "c", "d", "e", "f"];
/** The count of the inputs of each family. */
export const WIN_SEEDS = 4;
/** The count of the jobs of the time test. It is `timeJobs` of `docs/PROMOTION.md`. */
export const WIN_JOBS = 5;

/** The known answers. Each arm but `win` changes one thing of the win, so one rule of the test must find it. */
export const WIN_ARMS = {
  win: null,
  swapped: "the candidate and the base change places, so the candidate has more crossings",
  equal: "the candidate gives the records of the base, so it has no gain",
  hard: "one route of the candidate breaks a hard rule",
  guard: "the detour of the candidate is 25% longer on 1 input in 4",
  slow: "the candidate takes 2 times the time of the base",
} as const;

/** One arm of the fixed run. */
export type WinArm = keyof typeof WIN_ARMS;

const INPUTS = WIN_FAMILIES.flatMap((family, i) => Array.from({ length: WIN_SEEDS }, (_, seed) => ({ id: `flip/${family}/s${seed}`, seed, size: i + seed })));

/** This function gives the records of the fixed run, one JSON record on each line. In the arm `win`, the candidate removes half of the crossings and changes no guard. */
export function winRecords(arm: WinArm): string {
  const fewer = arm === "swapped" ? WIN_PAIR.base : WIN_PAIR.candidate;
  const lines = INPUTS.flatMap(({ id, seed, size }, i) =>
    [WIN_PAIR.base, WIN_PAIR.candidate].map((strategy) => {
      const mine = strategy === WIN_PAIR.candidate;
      const gain = strategy === fewer && arm !== "equal";
      const crossings = 20 + 2 * size;
      const measures = {
        "route.crossings": gain ? crossings / 2 : crossings,
        "route.turn.mean": 1 + 0.1 * seed,
        "route.detour.q95": mine && arm === "guard" && i % 4 === 0 ? 1.5 : 1.2,
        "route.plug-spacing.min": 0.5,
        "route.bundle.ink-saved": 0.1,
        "route.stability.mean": 2,
      };
      const hard = { "pass-through": mine && arm === "hard" && i === 0 ? 1 : 0 };
      return JSON.stringify({ schema: "layout-record/1", stage: "route", step: "router", strategy, options: {}, input: id, seed, measures, hard, deterministic: true, ms: 10, moves: gain ? 1 : 0, outputHash: gain ? "f1" : "f0" });
    }),
  );
  return `${lines.join("\n")}\n`;
}

/** This function gives the paired time reports of the fixed run, one for each job. The A/A times move by 1% or less, so each check of the time test can decide. */
export function winTimes(arm: WinArm): string {
  const env: PairedEnv = { cpu: "made", cores: 1, os: "linux", arch: "x64", node: "v0.0.0" };
  const factor = arm === "slow" ? 2 : 1;
  const rounds = (scale: number, shift: number): { id: string; ms: number }[][] =>
    Array.from({ length: 4 }, (_, k) => INPUTS.map(({ id, size }, i) => ({ id, ms: (10 + size) * scale * (1 + 0.01 * (((i + k + shift) % 3) - 1)) })));
  // Each job has its own global rounds and the balanced order of the bench home, as the jobs of the workflow `Screen`.
  const reports = Array.from({ length: WIN_JOBS }, (_, job) => ({
    ...roundsReport(
      [
        { id: WIN_PAIR.base, rounds: rounds(1, job) },
        { id: WIN_PAIR.candidate, rounds: rounds(factor, job + 1) },
        { id: aaId(WIN_PAIR.base), rounds: rounds(1, job + 2) },
      ],
      (r) => r.id,
      (r) => r.ms,
      env,
      "flip",
    ),
    job: String(job + 1),
    roundOffset: 4 * job,
    order: "mirrored",
  }));
  return `${reports.map((r) => JSON.stringify(r)).join("\n")}\n`;
}
