import { describe, expect, it } from "vitest";
import { droppedLine, droppedReads, timeLine, timeReads } from "./lines.ts";
import { TAIL_NOT_MEASURED, type TimeTest } from "./win-time.ts";

describe("the case reads of a verdict that leaves out a mixed pair (NO-READ-LINE)", () => {
  const r = (input: string, seed: number, v?: number) => ({ input, seed, measures: v === undefined ? {} : { m: v } });
  const before = [r("a", 1, 1), r("a", 1, 2), r("b", 1, 3), r("c", 2)];
  const after = [r("a", 1), r("a", 1, 2), r("b", 1, 3), r("c", 2)];

  it("gives one read for each input and seed with a value, and a no read when the filter removed a value", () => {
    expect(droppedReads(before, after, "m")).toEqual([
      { case: "a#1", outcome: "no read" },
      { case: "b#1", outcome: "pass" },
    ]);
    expect(droppedReads(before, before, "m").every((c) => c.outcome === "pass")).toBe(true);
    expect(() => droppedReads(before, after.slice(1), "m")).toThrow(RangeError);
  });

  it("gives a report-only line that names the count, the case and the reason", () => {
    const line = droppedLine(before, after, "m", "Screen verdict x on m")!;
    expect(line.level).toBe("warning");
    expect(line.noReads).toEqual({ count: 1, cases: ["a#1"] });
    expect(line.text).toContain("no read for 1 of 2 cases: a#1.");
    expect(line.text).toContain("The measure m pairs an estimate with a full count");
    expect(droppedLine(before, before, "m", "x")).toBeUndefined();
    expect(droppedLine([r("c", 2)], [r("c", 2)], "m", "x")).toBeUndefined();
  });
});

describe("the check line of a time test (NO-READ-LINE)", () => {
  const jobs = ["1", "2", "3", "4", "5"].map((job) => ({ job, cpu: "Test CPU", outcome: "same" as const }));
  const tail = { status: "pass", cases: [], notWithin: 0, beyond: 0, reason: "0 of 10 cases of the tail set are not within 2, and 0 are beyond it." } as const;
  const pass: TimeTest = { status: "pass", pass: true, outcome: "same", reason: "The interval is in the margin.", jobs: 5, policy: 5, inProcess: 0, jobVerdicts: jobs, opposed: [], trimmed: 0, noiseCap: 0.06, margin: 0.05, inputs: 10, tail, faster: false };

  it("gives no line for a test that passes each check", () => {
    expect(timeReads(pass)).toEqual([
      { case: "the pooled time over 10 inputs", outcome: "pass" },
      { case: "the tail over 10 inputs", outcome: "pass" },
    ]);
    expect(timeLine(pass, "x")).toBeUndefined();
  });

  it("names a tail with no read, and the jobs on each CPU model", () => {
    const line = timeLine({ ...pass, tail: { ...tail, status: "not measured", reason: TAIL_NOT_MEASURED } }, "Promotion x")!;
    expect(line.level).toBe("warning");
    expect(line.text).toBe("Promotion x: no read for 1 of 2 cases: the tail over 10 inputs. Tail: not measured, no input above timeFloorMs. Jobs on 1 CPU model: Test CPU (5 jobs). A no read is not a pass.");
  });

  it("blocks on a slower candidate and on a failed tail, with the reason of the home", () => {
    const slow = timeLine({ ...pass, status: "fail", pass: false, outcome: "slower", reason: "The whole interval is above 1." }, "x")!;
    expect([slow.outcome, slow.reason]).toEqual(["block", "The whole interval is above 1"]);
    const long = timeLine({ ...pass, status: "fail", pass: false, tail: { ...tail, status: "fail", reason: "2 cases are beyond it." } }, "x")!;
    expect([long.outcome, long.reason]).toEqual(["block", "2 cases are beyond it"]);
  });

  it("reads no check with fewer jobs than the policy, and gives no case for a void test", () => {
    const one = timeLine({ ...pass, status: "cannot decide", pass: false, reason: "1 job of 5", jobs: 1, jobVerdicts: jobs.slice(0, 1) }, "x")!;
    expect([one.noReads.count, one.reason]).toEqual([2, "1 job of 5, so the checks cannot decide"]);
    const { tail: _, ...none } = pass;
    const line = timeLine({ ...none, status: "void", pass: false, outcome: undefined, reason: "no paired time report", jobs: 0, jobVerdicts: [] }, "x")!;
    expect([line.total, line.cpu]).toEqual([0, undefined]);
  });
});
