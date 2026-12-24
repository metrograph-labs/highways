import { describe, expect, it } from "vitest";
import { parseSnapshot, type SnapshotRow, type VerifiedRead } from "./results-data.ts";
import { landFault, overlayStamps, type SnapshotFile } from "./verdict-land.ts";

const row = (pooled: number): SnapshotRow => ({ strategy: "a", guard: "R1", measure: "route.crossings", label: "worse", old: "worse", stratified: -1, pooled, p: 0.5, families: [{ family: "f", n: 1, mean: -1, sign: -1 }], breadth: { against: 1, of: 1, ties: 0 } });

const stamp = (run: number, date = "2026-12-21"): VerifiedRead => ({ core: "0.20.0", run, commit: "b".repeat(40), date });

/** This function gives a snapshot in the form of the committed files. */
function file(step: string, verified?: VerifiedRead, pooled = -1, base = "shared"): SnapshotFile {
  const header = { set: "screen-v1", step, base, level: 0.05, run: 100, commit: "a".repeat(40), date: "2026-11-13", core: "0.18.0", ...(verified ? { verified } : {}) };
  const lines = Object.entries(header).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`);
  return { name: `screen-v1-${step}.json`, text: `{\n${lines.join("")}  "rows": [\n    ${JSON.stringify(row(pooled))}\n  ]\n}\n` };
}

describe("landFault", () => {
  const read = [file("router", stamp(300)), file("whole", stamp(300))];

  it("accepts a full read on an empty branch, and a later read", () => {
    expect(landFault(read, 300, [])).toBeUndefined();
    expect(landFault(read, 300, [file("router", stamp(200))])).toBeUndefined();
  });

  it("refuses an empty artifact", () => {
    expect(landFault([], 300, [])).toMatch(/no snapshots/);
  });

  it("refuses a snapshot with no stamp of the run, because the read is then not complete", () => {
    expect(landFault([...read, file("plugs", stamp(200))], 300, [])).toMatch(/screen-v1-plugs.json has no stamp of run 300/);
    expect(landFault([...read, file("plugs")], 300, [])).toMatch(/screen-v1-plugs.json has no stamp of run 300/);
  });

  it("refuses an older run and the same run, so the page does not go back in time", () => {
    expect(landFault(read, 300, [file("router", stamp(301))])).toMatch(/holds run 301/);
    expect(landFault(read, 300, read)).toMatch(/holds run 300/);
  });
});

describe("overlayStamps", () => {
  it("writes a later stamp into the committed text, and changes nothing else", () => {
    const committed = file("router", stamp(200, "2026-12-07"));
    const [o] = overlayStamps([committed], [file("router", stamp(300))]);
    expect(o).toEqual({ ...file("router", stamp(300)), status: "stamped" });
    expect(parseSnapshot(o!.text)).toMatchObject({ run: 100, core: "0.18.0", verified: stamp(300) });
  });

  it("keeps a committed snapshot whose last read is the same or later", () => {
    const committed = file("router", stamp(300));
    expect(overlayStamps([committed], [file("router", stamp(300))])).toEqual([{ ...committed, status: "not later" }]);
    expect(overlayStamps([committed], [file("router", stamp(200))])).toEqual([{ ...committed, status: "not later" }]);
  });

  it("does not stamp a committed snapshot whose rows changed after the read", () => {
    const changed = file("router", stamp(200), -2);
    expect(overlayStamps([changed], [file("router", stamp(300))])).toEqual([{ ...changed, status: "other rows" }]);
    const rebased = file("router", stamp(200), -1, "corners");
    expect(overlayStamps([rebased], [file("router", stamp(300))])).toEqual([{ ...rebased, status: "other rows" }]);
  });

  it("keeps a snapshot that the branch does not have, or has with no stamp", () => {
    const committed = file("router", stamp(200));
    expect(overlayStamps([committed], [file("whole", stamp(300))])).toEqual([{ ...committed, status: "no read" }]);
    expect(overlayStamps([committed], [file("router")])).toEqual([{ ...committed, status: "no read" }]);
  });
});
