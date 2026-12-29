import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DENSE, dumpLaw, dumpTimes, hasDenseLaw, lawText, readDumpRun, timeTable, type DumpTimes } from "./predicate-dump-time.ts";

const record = dumpTimes();
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const START = "2026-12-01T05:00:00.0000000Z ##[group]Run # The script exits with the code 1 at its deadline. The summary gets the counts before the step fails.";
const board = (name: string, rest: string): string => `2026-12-01T05:10:00.0000000Z ${name}: 147740 pairs (24670 near), 5854568 box tests (30101 near), 5390 lines, ${rest}`;

describe("the time of a full dump as a law over the edges (DENSE-DUMP)", () => {
  it("reads the boards that ended, and the seconds to the cut of the job", () => {
    const log = [START, board("made/a", "2.2 s"), board("made/b", "9.9 s, stopped"), "2026-12-01T06:00:00.0000000Z ##[error]The operation was canceled."].join("\n");
    expect(readDumpRun("7", [log])).toEqual({ run: "7", date: "2026-12-01", boards: [["made/a", 2.2]], cutAfter: 3600, atLeast: [["made/b", 9.9]] });
    expect(() => readDumpRun("7", ["no dump"])).toThrow("run 7 has no step of the dump");
    expect(() => readDumpRun("7", [START])).toThrow("run 7 has no line of a board, and no cut");
  });

  it("adds the cells of one board, and gives only a low end when a cell stopped, threw or is missing", () => {
    const cell = (count: number, seconds: string, rest = ""): string => [START, `2026-12-01T05:00:01.0000000Z ${count} of 3 strategies: router/x`, board("made/a", `${seconds} s${rest}`)].join("\n");
    expect(readDumpRun("7", [cell(2, "10.5"), cell(1, "4.5")]).boards).toEqual([["made/a", 15]]);
    // The whole boards of the same run stay in the record.
    const whole = [START, board("made/b", "2.0 s")].join("\n");
    for (const rest of [", stopped", ", errors: router: made up"]) expect(readDumpRun("7", [whole, cell(2, "10.5"), cell(1, "4.5", rest)])).toMatchObject({ boards: [["made/b", 2]], atLeast: [["made/a", 15]] });
    expect(readDumpRun("7", [whole, cell(2, "10.5")])).toMatchObject({ boards: [["made/b", 2]], atLeast: [["made/a", 10.5]] });
    expect(() => readDumpRun("7", [whole, whole])).toThrow("run 7 has made/b two times");
  });

  it("finds the scale and the power of made-up times that follow a law", () => {
    const edges = [10, 100, 1000, 5000];
    const made: DumpTimes = {
      sizes: Object.fromEntries(edges.map((e) => [`fixtures/e${e}`, [1, e] as const])),
      runs: [{ run: "1", date: "2026-12-01", boards: edges.map((e) => [`fixtures/e${e}`, 0.5 * e ** 1.5] as const) }],
    };
    const law = dumpLaw(made);
    expect(law.scale).toBeCloseTo(0.5, 9);
    expect(law.power).toBeCloseTo(1.5, 9);
    expect(law.at(2000).seconds).toBeCloseTo(0.5 * 2000 ** 1.5, 3);
  });

  it("gives the law of the dense boards alone when the record has three of them", () => {
    const edges = [500, 1000, 2000];
    const made = (count: number): DumpTimes => ({
      sizes: { ...record.sizes, ...Object.fromEntries(edges.map((e) => [`dense-board-${e}/route-scale`, [1000, e] as const])) },
      runs: [...record.runs, { run: "1", date: "2026-12-30", boards: edges.slice(0, count).map((e) => [`dense-board-${e}/route-scale`, 0.001 * e ** 2] as const) }],
    });
    expect([record, made(2), made(3)].map(hasDenseLaw)).toEqual([false, false, true]);
    expect(lawText(made(3), true)).toContain("The law of the dense boards is `seconds = 0.0010 * edges ^ 2.00`. At 4000 edges it gives 16000 s");
    // The dense boards do not change the law of the fixtures.
    expect(lawText(made(3))).toBe(lawText(record));
  });

  it("does not hold for the dense board: each cut run took more than 3 times the law, with 2 of the 7 steps", () => {
    const cuts = record.runs.flatMap((r) => r.cutAfter ?? []);
    expect(cuts).toHaveLength(3);
    expect(record.runs.some((r) => r.boards.some(([name]) => name === DENSE))).toBe(false);
    const { seconds, high } = dumpLaw(record).at(record.sizes[DENSE]![1]);
    expect(Math.min(...cuts) / seconds).toBeGreaterThan(3);
    // The cuts are inside the interval, so the record cannot give the full time. It gives only a low end.
    expect(Math.max(...cuts)).toBeLessThan(high);
  });

  it("gives the cells of the workflow more time than the high end of the law", () => {
    const flow = read("../../../.github/workflows/predicate-dump.yml");
    const minutes = Number(/"dense-board": (\d+)/u.exec(flow)![1]);
    const cells = Number(/cells = \{[^}]*"dense-board": (\d+)/u.exec(flow)![1]);
    const { high } = dumpLaw(record).at(record.sizes[DENSE]![1]);
    expect(cells * (minutes - 25) * 60).toBeGreaterThan(high);
  });

  it("agrees with the note", () => {
    const note = read("../../../docs/research/SCALE.md");
    expect(note).toContain(timeTable(record));
    expect(note).toContain(lawText(record));
  });
});
