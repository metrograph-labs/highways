import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  freshJobs,
  orderOf,
  orderSlice,
  pairsOf,
  readPair,
  rotatedOrder,
  SCHEMA,
  SENTINELS,
  sentinelFault,
  type SentinelRead,
  sentinelReads,
  SENTINEL_THIN,
  sentinelVerdict,
  type OrderJob,
  type SentinelReference,
} from "./arm-order-rows.ts";

import { measureIsolated } from "./gates/paired.ts";
const record = JSON.parse(
  readFileSync(
    new URL("./data/arm-order/record.json", import.meta.url),
    "utf8",
  ),
);

/** This function makes a job where the arm `base` costs `penalty` more when it goes after `other`. */
function jobWith(penalty: number): OrderJob {
  const arms = ["a", "b", "c"];
  const rounds = Array.from({ length: 30 }, (_, round) => round);
  const ms = (arm: string, other: string) =>
    rounds.map((round) => {
      const order = rotatedOrder(arms, round);
      return order.indexOf(arm) > order.indexOf(other)
        ? 10 * Math.exp(penalty)
        : 10;
    });
  return {
    schema: "paired-time/1",
    mode: "fresh",
    arms,
    inputs: [
      {
        id: "one",
        group: "g",
        ms: { a: ms("a", "c"), b: ms("b", "a"), c: ms("c", "a") },
      },
    ],
  };
}

describe("the read of the arm order", () => {
  it("gives one arm of a pair the first place in 2 of 3 rounds", () => {
    const first = [0, 1, 2].map((round) =>
      rotatedOrder(["a", "b", "c"], round),
    );
    expect(first).toEqual([
      ["a", "b", "c"],
      ["b", "c", "a"],
      ["c", "a", "b"],
    ]);
    expect(
      first.filter((order) => order.indexOf("a") < order.indexOf("c")),
    ).toHaveLength(1);
  });

  it("finds an injected order effect, and reads 0 on a copy with no effect", () => {
    expect(readPair([jobWith(0)], "a", "c", 5).whole.difference).toBe(0);
    expect(readPair([jobWith(0.1)], "a", "c", 5).whole.difference).toBeCloseTo(
      0.2,
      10,
    );
  });

  it("takes the order of a job from its field, and the rotated order when the field is absent", () => {
    const job = jobWith(0);
    expect(orderOf(job, 1)).toEqual(["b", "c", "a"]);
    const stated: OrderJob = { ...job, order: "mirrored" };
    expect(orderOf(stated, 1)).toEqual(["c", "b", "a"]);
    const rounds = Array.from({ length: 10 }, (_, round) => orderOf(stated, round));
    expect(rounds.filter((order) => order.indexOf("a") < order.indexOf("c"))).toHaveLength(5);
  });

  it("adds the round offset of a job of many, as the run and the home verdict do", async () => {
    // The start of a child keeps the arms in the order of the run, so the test compares the read with the true order.
    const started: string[][] = [];
    const report = await measureIsolated<never>({
      arms: ["a", "b"].map((id) => ({ id, command: [id] })),
      inputs: [{ id: "x", group: "x" }],
      repeats: 5,
      warmup: 0,
      mode: "fresh",
      job: "2",
      roundOffset: 5,
      startChild: ([id]) => {
        if ((started.at(-1)?.length ?? 3) === 3) started.push([]);
        started.at(-1)!.push(id!);
        return Promise.resolve({ ms: 1 });
      },
    });
    const job = report as unknown as OrderJob;
    // The A/A arm has the command of the arm `a`, so the test reads its id as `a`.
    expect(started.map((_, round) => orderOf(job, round).map((id) => id.replace("~aa", "")))).toEqual(started);
    const { jobs: [slice] } = orderSlice([job]);
    expect(started.map((_, round) => orderOf(slice!, round))).toEqual(started.map((_, round) => orderOf(job, round)));
  });

  it("keeps only the jobs of mode fresh with the arms of the first job", () => {
    const job = jobWith(0);
    expect(
      freshJobs([
        job,
        { ...job, mode: "process" },
        { ...job, arms: ["a", "c"] },
      ]),
    ).toEqual([job]);
    expect(pairsOf(job.arms)).toEqual([
      ["a", "c"],
      ["a", "b"],
    ]);
  });

  it("repeats the read of the record on its slice", () => {
    expect(record.schema).toBe(SCHEMA);
    expect(orderSlice(record.slice.jobs)).toEqual(record.slice);
  });

  it("holds the figures of the page: no limit moves, and one group is over its shuffle", () => {
    const [copy] = record.pairs;
    expect(copy.other).toBe("old~aa");
    expect(Math.abs(copy.whole.bias)).toBeLessThan(0.001);
    for (const pair of record.pairs)
      expect(Math.abs(pair.largest.bias)).toBeLessThan(Math.log(1.05));
    const over = record.pairs.flatMap(
      (pair: {
        other: string;
        groups: {
          group: string;
          difference: number;
          shuffleDifference: { q95: number };
        }[];
      }) =>
        pair.groups
          .filter(
            (group) => Math.abs(group.difference) > group.shuffleDifference.q95,
          )
          .map((group) => `${pair.other} ${group.group}`),
    );
    expect(over).toEqual(["old~aa router n41-64"]);
  });
});

/** The five jobs of run 42055478555. They are the first committed records with the mirrored order. */
const NARROW = new URL("./data/arm-order/narrow-42055478555/", import.meta.url);
const narrow = readdirSync(NARROW)
  .filter((name) => name.startsWith("paired-job"))
  .sort()
  .map((name) => JSON.parse(readFileSync(new URL(name, NARROW), "utf8")) as OrderJob);

describe("the read of the mirrored order", () => {
  const jobs = freshJobs(narrow);
  const reads = pairsOf(jobs[0]!.arms).map(([base, other]) => readPair(jobs, base, other));

  it("reads 5 jobs that state the mirrored order, with the 36 inputs of the group that was over its shuffle", () => {
    expect(jobs.map((job) => job.order)).toEqual(["mirrored", "mirrored", "mirrored", "mirrored", "mirrored"]);
    expect(reads[0]!.groups.find((g) => g.group === "router n41-64")!.inputs).toBe(36);
  });

  it("has each arm of a pair first in half of the rounds, so the order adds no bias", () => {
    for (const [base, other] of pairsOf(jobs[0]!.arms)) {
      const first = Array.from({ length: 10 }, (_, round) => orderOf(jobs[0]!, round)).filter((order) => order.indexOf(base) < order.indexOf(other));
      expect(first).toHaveLength(5);
    }
  });

  it("has no group over its shuffle, and `router n41-64` of the A/A pair is first", () => {
    const [copy] = reads;
    const group = copy!.groups.find((g) => g.group === "router n41-64")!;
    expect(copy!.other).toBe("old~aa");
    expect(Math.abs(group.difference)).toBeLessThan(group.shuffleDifference.q95 / 2);
    for (const pair of reads) for (const g of [pair.whole, ...pair.groups]) expect(Math.abs(g.difference), `${pair.other} ${g.group}`).toBeLessThan(g.shuffleDifference.q95);
  });
});

describe("the sentinel check", () => {
  const CPU = "a model";
  const one: SentinelReference = { cpu: CPU, medians: Object.fromEntries(SENTINELS.map((id, at) => [id, 100 + 10 * at])) };
  const reference: readonly SentinelReference[] = [one, one];
  /** This function makes a job on a model, with a factor on the old arm of each sentinel. */
  const job = (factor: (id: string) => number, cpu = CPU, aa = 1): OrderJob => ({
    schema: "paired-time/1",
    mode: "fresh",
    arms: ["old", "workspace", "old~aa"],
    env: { cpu },
    inputs: SENTINELS.map((id) => {
      const ms = Array.from({ length: 5 }, () => reference[0]!.medians[id]! * factor(id));
      return { id, group: "sentinel", ms: { old: ms, workspace: ms, "old~aa": ms.map((m) => m * aa) } };
    }),
  });
  const holds = (j: OrderJob): boolean | null => sentinelReads(reference, [j])[0]!.holds;

  it("passes a job with no fault", () => {
    const read = sentinelReads(reference, [job(() => 1)])[0]!;
    expect(read).toMatchObject({ holds: true, aa: 0 });
    expect(read.level).toBeCloseTo(0, 12);
    expect(read.shape).toBeCloseTo(0, 12);
  });

  it("passes an even factor of 1.28 on all the sentinels, and prints its level", () => {
    const read = sentinelReads(reference, [job(() => 1.28)])[0]!;
    expect(read.holds).toBe(true);
    expect(read.level).toBeCloseTo(Math.log(1.28), 12);
  });

  it("fails a factor of 1.2 on one sentinel, and passes 1.1 on the same sentinel", () => {
    expect(holds(job((id) => (id === SENTINELS[2] ? 1.2 : 1)))).toBe(false);
    expect(holds(job((id) => (id === SENTINELS[2] ? 1.1 : 1)))).toBe(true);
  });

  it("fails an A/A pair over its limit", () => {
    expect(holds(job(() => 1, CPU, 1.2))).toBe(false);
    expect(holds(job(() => 1, CPU, 1.1))).toBe(true);
  });

  it("does not count a job on a model outside the reference, and reads no-read under 3 jobs", () => {
    const outside = job(() => 1, "another model");
    expect(holds(outside)).toBeNull();
    expect(sentinelReads(reference, [outside])[0]).toMatchObject({ note: "no read", referenceJobs: 0 });
    const fine = job(() => 1);
    const verdict = (...jobs: OrderJob[]) => sentinelVerdict(sentinelReads(reference, jobs));
    expect(verdict(fine, fine, fine, outside, outside)).toMatchObject({ verdict: "holds", noRead: 2 });
    const thin = verdict(fine, fine, outside, outside, outside);
    expect(thin).toMatchObject({ verdict: "fails", noRead: 3 });
    expect(thin.reason).toBe("3 of 5 jobs have no read, because the reference has one job or no job on their model.");
    expect(verdict(fine, fine, fine, job(() => 1, CPU, 1.2)).verdict).toBe("fails");
  });

  it("does not judge a job on a reference of one job, prints its shape, and counts it as a no read", () => {
    const clean = sentinelReads(reference, [job(() => 1)])[0]!;
    expect(clean.referenceJobs).toBe(2);
    expect(clean.note).toBeUndefined();
    const fine = job(() => 1);
    const faulted = sentinelReads([one], [job((id) => (id === SENTINELS[0] ? 1.2 : 1))])[0]!;
    expect(faulted).toMatchObject({ note: "thin: not judged", referenceJobs: 1, holds: null });
    expect(faulted.shape).toBeCloseTo(Math.log(1.2), 12);
    const mixed = (thin: number): readonly SentinelRead[] => {
      const known = sentinelReads(reference, [fine, fine, fine, fine, fine].slice(thin));
      const reads = sentinelReads([one], [fine, fine, fine, fine, fine].slice(0, thin));
      return [...known, ...reads];
    };
    expect(sentinelVerdict(mixed(2))).toMatchObject({ verdict: "holds", oneJobReference: 2, noRead: 2 });
    const over = sentinelVerdict(mixed(3));
    expect(over).toMatchObject({ verdict: "fails", oneJobReference: 3, noRead: 3 });
    expect(over.reason).toBe("3 of 5 jobs have no read, because the reference has one job or no job on their model.");
    expect(over.thin).toBe(SENTINEL_THIN);
  });

  it("states what the check gives up", () => {
    expect(sentinelVerdict(sentinelReads(reference, [job(() => 1.28)])).limit).toBe("An even slowdown passes, so no compare of ms across runs rests on this check.");
  });

  it("does not count the level of a reference job", () => {
    const faster: SentinelReference = { cpu: CPU, medians: Object.fromEntries(Object.entries(reference[0]!.medians).map(([id, ms]) => [id, ms / 1.28])) };
    const read = sentinelReads([...reference, faster], [job((id) => (id === SENTINELS[0] ? 1.2 : 1))])[0]!;
    expect(read.shape).toBeCloseTo(Math.log(1.2), 12);
    expect(read.referenceJobs).toBe(3);
    expect(sentinelReads([...reference, faster], [job(() => 1)])[0]!.shape).toBeCloseTo(0, 12);
  });

  it("puts the factor of the fault on each arm of one sentinel", () => {
    const plain = job(() => 1);
    const faulted = sentinelFault(plain, SENTINELS[1], 1.5);
    expect(faulted.inputs[1]!.ms["old~aa"]![0]).toBeCloseTo(plain.inputs[1]!.ms["old~aa"]![0]! * 1.5, 9);
    expect(faulted.inputs[0]).toEqual(plain.inputs[0]);
    expect(sentinelReads(reference, [faulted])[0]!.aa).toBe(0);
  });

  it("names each sentinel in the committed reference, for each job of the two runs", () => {
    const committed = JSON.parse(readFileSync(new URL("./data/arm-order/sentinel-reference.json", import.meta.url), "utf8")) as { readonly jobs: readonly SentinelReference[] };
    expect(committed.jobs).toHaveLength(10);
    for (const r of committed.jobs) expect(Object.keys(r.medians).sort()).toEqual([...SENTINELS].sort());
  });
});
