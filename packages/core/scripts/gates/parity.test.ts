import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { scaleRecords } from "./flip.ts";
import { firstMove, MOVED_SCHEMA, parityOf, parityReads, parityReason, parseMoved, routerDigest, type ParityRecord } from "./parity.ts";

const base = scaleRecords();
const of = (list: readonly ParityRecord[], router: string): ParityRecord[] => list.filter((r) => r.strategy === router);
const outcomes = (p: ReturnType<typeof parityOf>): string[] => p.routers.map((r) => `${r.router} ${r.outcome}`);

describe("the parity of Scale", () => {
  it("does not read the times, the computer and the commit", () => {
    const head = base.map((r) => ({ ...r, ms: 99, msRuns: [99], env: { cpu: "x" }, commit: "y" }));
    expect(parityOf(base, head, base)).toMatchObject({ records: 8, same: 8, added: 0, pass: true });
    expect(routerDigest(head)).toBe(routerDigest([...base].reverse()));
  });

  it("does not read a new field, a new measure or a new router as a move", () => {
    const wide = base.map((r) => ({ ...r, extra: 1, measures: { ...(r["measures"] as object), "new.measure": 2 } }));
    const head = [...wide, ...of(base, "shared").map((r) => ({ ...r, strategy: "new" }))];
    expect(parityOf(base, head, undefined)).toMatchObject({ same: 8, added: 4, pass: true });
    // A field that goes away is a move.
    expect(parityOf(wide, base, undefined).pass).toBe(false);
  });

  it("names the router and the first value that differs", () => {
    const head = base.map((r, i) => (i === 5 ? { ...r, measures: { "route.crossings": 100 } } : r));
    const p = parityOf(base, head, base);
    expect(outcomes(p)).toEqual(["shared same", "corners moved"]);
    expect(p.routers[1]!.moves).toEqual([{ key: "router|corners|{}|flip/a/s1", path: "measures.route.crossings" }]);
    expect(parityReads(p).map((r) => r.outcome)).toEqual(["pass", "beyond"]);
    expect(parityReason(p)).toContain("corners (1 of 4 records");
  });

  it("takes a stated change only with the digest of the new records", () => {
    const head = base.map((r, i) => (i === 0 ? { ...r, outputHash: "moved" } : r));
    const later = head.map((r, i) => (i === 1 ? { ...r, outputHash: "again" } : r));
    const moved = { shared: { digest: routerDigest(of(head, "shared")), why: "a test" } };
    expect(outcomes(parityOf(base, head, base, moved))).toEqual(["shared stated", "corners same"]);
    expect(outcomes(parityOf(base, later, base, moved))).toEqual(["shared moved", "corners same"]);
    // After the merge, the base has the new records, so the statement has no effect.
    expect(outcomes(parityOf(head, head, head, moved))).toEqual(["shared same", "corners same"]);
  });

  it("does not take a statement for a base that does not repeat, and does not pass with no record", () => {
    const aa = base.map((r, i) => (i === 0 ? { ...r, extra: 1 } : r));
    const p = parityOf(base, base, aa, { shared: { digest: routerDigest(of(base, "shared")), why: "a test" } });
    expect(outcomes(p)).toEqual(["shared no read", "corners same"]);
    expect(p.pass).toBe(false);
    expect(parityReason(p)).toBe("Two runs of the base differ for shared");
    expect(parityOf([], base, [])).toMatchObject({ pass: false, added: 8 });
    expect(parityReason(parityOf([], [], []))).toBe("The base has no records");
  });

  it("gives the path of a nested value", () => {
    expect(firstMove({ a: { b: [1, 2] } }, { a: { b: [1, 2], c: 3 } })).toBeUndefined();
    expect(firstMove({ a: { b: [1, 2] } }, { a: { b: [2, 1] } })).toBe("a.b");
    expect(firstMove({ a: null }, { a: {} })).toBe("a");
  });
});

describe("the file of the stated changes", () => {
  const text = (routers: unknown, schema = MOVED_SCHEMA): string => JSON.stringify({ schema, routers });

  it("reads the committed file", () => {
    expect(() => parseMoved(readFileSync(new URL("../data/scale/moved.json", import.meta.url), "utf8"))).not.toThrow();
  });

  it("refuses another schema, a digest that is not correct and an empty reason", () => {
    expect(() => parseMoved(text({}, "other"))).toThrow("schema");
    expect(() => parseMoved(text({ shared: { digest: "x", why: "y" } }))).toThrow("digest");
    expect(() => parseMoved(text({ shared: { digest: "0123456789abcdef", why: " " } }))).toThrow("reason");
    expect(parseMoved(text({ shared: { digest: "0123456789abcdef", why: "y" } }))).toEqual({ shared: { digest: "0123456789abcdef", why: "y" } });
  });
});
