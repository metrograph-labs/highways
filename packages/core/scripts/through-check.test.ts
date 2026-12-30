import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { CENSUS } from "../src/census.test-util.ts";
import { HIGHWAYS_FAMILIES } from "../src/families/index.ts";
import { CONTROLS, INNER_BOARDS, REGENERATE, SCORED, throughRecord, type Row } from "./through-check-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/through-check/record.json", import.meta.url), "utf8")) as ReturnType<typeof throughRecord>;
const STALE = `The record through-check/8 is stale. Write it again with: ${REGENERATE}`;
/**
 * The classes of the flagged routes of the site settings. A change of a count fails until this list changes too.
 * The class `wall` had 41 routes. On each one, the step from a plug ended on the wall of a box exactly one margin away. That step is now shorter.
 * The one route left has an end that sees no corner with the clearance, so its leg goes along a wall.
 * The family `pinwheel` has 15 routes in the class `wall`. Its boxes are about 20 units apart, and the margin of the site settings is 20 units.
 * So a way that is one margin from a box can touch the box on the other side of the gap, at depth 0. The routers with the default margin have no such route.
 */
const SITE_ROUTES = { corner: 1, "plug-seam": 53, wall: 15 };
const SITE_LANES = { band: 1, corner: 1, "plug-seam": 53, wall: 15 };
/**
 * The painted crossings of the lanes of each router, at the time of LANE-ROOM: crossing points and pairs of the whole board, pairs added, pairs lost, and the two counts of the bundles.
 * The counts include the families of FAMILIES-WEEKLY.
 * A change of a count fails until this list changes too.
 * The gate `lane-chain.test.ts` tells which part of the rise comes from the steps of the width (`chainLanes`), and which part comes from the narrow lanes.
 * Since `@mark1russell7/layout-contract` 0.9.5, `segmentsCross` reads the exact signs of `orient2dSign`. Lanes that are almost collinear then
 * cross, and the points and the pairs went up by 0 to 5 for each router.
 * Since the containment test reads the pad of a box in the next bucket, `sections` with the site settings has 2 fewer routes on a wall.
 *
 * Since the open sides (`wayOfEnds`), 46 routes of `packed-grid` go around the board. The pairs went down by 99 to 199 for each router with the ladder.
 * At a join of two legs with the same lanes, the narrower leg gives the offset. So two lanes in opposite directions shift on the same leg. `shared-all` went down by 390 points and 63 pairs.
 * `sections` with the site settings now has no route on a wall: the last one went away with the first steps off the walls.
 * The families `nested`, `tree` and `geometric` then came to the list, so each count went up by 34 to 184 points.
 * The tie rule of the search (ROUTE-TIE) then moved the two routers that share ways in the search: `shared` by -28 points and -20 pairs, and `shared-all` by 234 points and 13 pairs.
 * The families `pinwheel`, `butterfly` and `swimlanes` then came to the list, so each count went up by 437 to 612 points.
 * The families `schema`, `bus` and `bricks` then came to the list. The crossing points of each router went up by 665 to 1458.
 * The 8 families of batch 9 then came to the list. The crossing points of each router went up by 724 to 1305.
 * The 3 families of batch 10 then came to the list. The crossing points went up by 493 for `sections` with the site settings, by 1865 with no steps, and by 3049 to 3056 for the others.
 */
const PAINTED: Record<string, readonly number[]> = {
  "corners": [38077, 35361, 0, 0, 0, 0],
  "trunks": [38800, 35856, 0, 0, 0, 1],
  "shared": [40608, 36594, 274, 42, 1, 496],
  "sections": [59470, 44843, 846, 507, 151, 2085],
  "sections-site": [87193, 49701, 121, 84, 443, 2399],
  "sections-site-no-ladder": [87801, 50399, 136, 148, 437, 2498],
  "shared-all": [48388, 40358, 1483, 471, 0, 12044],
};
const keyOf = (r: Row): string => `${r.router} | ${r.family} | ${r.view}`;

/** This function gives the keys of the rows that differ. A row in only one list differs. */
function changed(fresh: readonly Row[], saved: readonly Row[]): string[] {
  const text = (rows: readonly Row[]): Map<string, string> => new Map(rows.map((r) => [keyOf(r), JSON.stringify(r)]));
  const [a, b] = [text(fresh), text(saved)];
  return [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key) !== b.get(key));
}

/** The 22 families that the census job alone makes: they take about 87% of the time of the list. The families `comb`, `thin-bars` and `packed-grid` stay in the main check, because the tests below name them. */
const LARGE: readonly string[] = ["dense-groups", "uneven-sizes", "small-clustered", "many-groups", "parallel-edges", "bottleneck", "two-hubs", "fan-out", "hub-chain", "local-mesh", "escape", "sparse-long", "bricks", "bipartite", "spiral", "walled-level", "maze", "tile-ladder", "pinwheel", "bus", "arc-row", "rings"];

describe("the gate through-check/8", () => {
  let fresh: ReturnType<typeof throughRecord>;
  /** The rows that this run made. */
  let made: readonly Row[];
  const families = HIGHWAYS_FAMILIES.map((f) => f.name);

  // One pass makes the rows, so the tests below share it.
  // The main check makes each row but those of the large families, and it takes these from the record. The job `census` makes each row.
  // A change that only the large families show makes the record stale, and the census finds it.
  beforeAll(() => {
    const scope = [...families, ...INNER_BOARDS.map((b) => b.name)].filter((f) => CENSUS || !LARGE.includes(f));
    fresh = throughRecord(record.seeds, { families: scope });
    made = fresh.rows;
    const kept = new Set(scope);
    const rows = new Map(made.map((r) => [keyOf(r), r]));
    // The rows of the record give the order, and each fresh row replaces the row with its key.
    if (!CENSUS) fresh = { ...fresh, rows: record.rows.map((r) => (kept.has(r.family) ? (rows.get(keyOf(r)) ?? r) : r)) };
  }, 180_000);

  /** This function gives the rows of the routes of a router, over the families of the registry. */
  const scored = (router: string): readonly Row[] => fresh.rows.filter((r) => r.router === router && r.view === "routes" && families.includes(r.family));

  it("has a record with the counts of the code of today", () => {
    expect(LARGE.filter((f) => !families.includes(f))).toEqual([]);
    expect(changed(made, CENSUS ? record.rows : record.rows.filter((r) => !LARGE.includes(r.family))), STALE).toEqual([]);
    const { rows: _rows, ...settings } = fresh;
    const { rows: _savedRows, ...saved } = record;
    expect(JSON.parse(JSON.stringify(settings)), STALE).toEqual(saved);
  });

  it.each(SCORED)("holds each family of the registry for %s", (router) => {
    expect(scored(router).map((r) => r.family)).toEqual(families);
    for (const row of scored(router)) expect([row.family, row.routes > 0]).toEqual([row.family, true]);
  });

  it.each(SCORED)("lets %s touch a box with no through only by the plug seams of packed-grid", (router) => {
    const touching = scored(router).filter((r) => r.flagged > 0 || Object.keys(r.classes).length > 0);
    const table = Object.fromEntries(touching.map((r) => [r.family, { flagged: r.flagged, classes: Object.fromEntries(Object.entries(r.classes).map(([id, c]) => [id, c.routes])) }]));
    expect(table).toEqual({ "packed-grid": { flagged: 53, classes: { "plug-seam": 53 } } });
  });

  it.each(SCORED)("gives %s no name in through that the route does not meet", (router) => {
    const named = scored(router).filter((r) => r.falseThrough > 0 || r.partFalse > 0);
    expect(named.map(keyOf)).toEqual([]);
  });

  it("names no box of an inner route that the route does not meet, and each box that it goes through", () => {
    const inner = fresh.rows.filter((r) => r.inner > 0);
    expect(inner.map((r) => [r.router, r.family])).toEqual([
      ["corners", "nested"],
      ["corners", "swimlanes"],
      ["corners", "frame-rows+inner"],
      ["corners", "frame-rows+inner12"],
    ]);
    for (const r of inner) expect([r.family, r.innerFalse, r.innerUnnamed]).toEqual([r.family, 0, 0]);
  });

  it("has no inner route with the shape spike (INNER-SPIKE)", () => {
    const rows = fresh.rows.filter((r) => r.inner > 0);
    expect(rows.reduce((sum, r) => sum + r.inner, 0)).toBe(1378);
    expect(rows.filter((r) => r.innerSpikes > 0).map(keyOf)).toEqual([]);
  });

  it("has no inner route with a contact", () => {
    expect(fresh.rows.filter((r) => r.innerFlagged > 0).map(keyOf)).toEqual([]);
  });

  /**
   * The routes that only the site settings send through a box, by family. A lower count fails too, so a repair changes this list.
   * The gaps of `treemap` are 1 unit wide. The lowest step of a margin of 20 units is 1.25 units, so no way fits in the gaps.
   * The lowest step of the default margin is 0.3125 units, and it fits.
   */
  const SITE_ONLY: Record<string, number> = { treemap: 63 };

  it("sends no more routes through a box with the site settings than with the default ones, but on the gaps below its lowest step (SITE-LADDER-END)", () => {
    const marked = (router: string): Record<string, number> => Object.fromEntries(scored(router).map((r) => [r.family, r.marked]));
    const [site, base] = [marked(fresh.site), marked("sections")];
    expect(site).toEqual({ ...base, ...SITE_ONLY });
    for (const family of Object.keys(SITE_ONLY)) expect([family, base[family]]).toEqual([family, 0]);
    expect([site["thin-bars"], site["comb"]]).toEqual([0, 0]);
    // The same settings with no first steps off the walls send routes through a box on the two families.
    const plain = marked(fresh.siteNoLadder);
    expect([plain["thin-bars"]! > 0, plain["comb"]! > 0]).toEqual([true, true]);
  });

  it("leaves no lane in a box with no mark (LANE-ROOM)", () => {
    const lanes = fresh.rows.filter((r) => r.view === "lanes");
    expect(lanes.length).toBeGreaterThan(0);
    expect(lanes.filter((r) => r.silentLanes > 0 || r.deepUnmarked > 0).map(keyOf)).toEqual([]);
  });

  it("keeps the lanes of the default routers to the marked lanes and the seams of the closed routes", () => {
    for (const router of SCORED) {
      const rows = fresh.rows.filter((r) => r.router === router && r.view === "lanes");
      const added = rows.reduce((n, r) => n + r.flagged, 0) - scored(router).reduce((n, r) => n + r.flagged, 0);
      expect([router, added <= rows.reduce((n, r) => n + r.outOfRoom, 0)]).toEqual([router, true]);
    }
  });

  it("shows the painted crossings of the lanes, with their pairs, by family and seed", () => {
    const lanes = fresh.rows.filter((r) => r.view === "lanes");
    const sums: Record<string, number[]> = {};
    for (const row of lanes) {
      expect(row.bySeed.map((s) => s.seed)).toEqual([0, 1, 2]);
      expect(row.bySeed.reduce((n, s) => n + s.laneCrossings, 0)).toBe(row.laneCrossings);
      for (const s of row.bySeed) {
        expect(s.painted.pairs - s.painted.beforePairs).toBe(s.painted.added - s.painted.lost);
        expect(s.polyline.pairs - s.polyline.beforePairs).toBe(s.polyline.added - s.polyline.lost);
        const sum = (sums[row.router] ??= [0, 0, 0, 0, 0, 0]);
        [s.painted.points, s.painted.pairs, s.painted.added, s.painted.lost, s.bundleBody, s.bundleEnds].forEach((n, i) => (sum[i] = sum[i]! + n));
      }
    }
    expect(sums).toEqual(PAINTED);
  });

  // This test compares the rows of the site settings and makes no claim on them. Any change shows here (MARGIN-MEANING).
  it("shows the counts of the site settings", () => {
    const sum = (view: Row["view"]) => {
      const classes: Record<string, number> = {};
      for (const r of fresh.rows.filter((row) => row.router === fresh.site && row.view === view)) {
        for (const [id, c] of Object.entries(r.classes)) classes[id] = (classes[id] ?? 0) + c.routes;
      }
      return classes;
    };
    expect(sum("routes")).toEqual(SITE_ROUTES);
    expect(sum("lanes")).toEqual(SITE_LANES);
  });

  it("marks through on the routes of the controls straight and plugs, and names no box that a route does not meet (UNMARKED-THROUGH)", () => {
    expect(record.controls).toEqual(["straight", "plugs"]);
    for (const name of CONTROLS) {
      const rows = record.rows.filter((r) => r.router === name);
      expect(rows.map((r) => r.family)).toEqual(expect.arrayContaining(families));
      expect(rows.every((r) => r.view === "routes")).toBe(true);
      expect(rows.reduce((sum, r) => sum + r.marked, 0)).toBeGreaterThan(0);
      for (const r of rows) expect([r.family, r.routes > 0, r.falseThrough]).toEqual([r.family, true, 0]);
    }
  });
});
