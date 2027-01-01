import { dist, guideShare, toScreen, zoomFrame } from "@mark1russell7/highways";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { beyondText, beyondView, distanceText, wayTo } from "./beyond.ts";
import { checkSubway, ENTRANCE_WORDS, type LandFile, type LonLat, type SubwayFile } from "./file.ts";
import { entranceName } from "./graph.ts";
import land from "./land.json";
import { subwayMap } from "./map.ts";
import json from "./subway.json";

const map = subwayMap(json as unknown as SubwayFile, land as unknown as LandFile);
const { file, plan, plane } = map;
const signOf = (line: string): string => file.lines.find((l) => l.id === line)!.base;
const viewAt = (at: LonLat, scale: number) => ({ ...plane.toPlane(at), scale, width: 390, height: 844 });
const PARK: LonLat = [-73.9654, 40.7829];

describe("the way to a point", () => {
  it("has the direction of the compass, with the north at the top of the plane", () => {
    const from = { x: 0, y: 0 };
    const ways = [[0, -5], [5, -5], [5, 0], [5, 5], [0, 5], [-5, 5], [-5, 0], [-5, -5]].map(([x, y]) => wayTo(plane, from, { x: x!, y: y! }));
    expect(ways.map((w) => w.letters)).toEqual(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);
    expect(ways.map((w) => w.degrees)).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
    // A direction a little west of the north is the north, and not a ninth direction.
    expect(wayTo(plane, from, { x: -1, y: -100 }).word).toBe("north");
  });

  it("agrees with the Earth: a place with a larger latitude is to the north", () => {
    expect(wayTo(plane, plane.toPlane(PARK), plane.toPlane([PARK[0], PARK[1] + 0.01]))).toMatchObject({ word: "north" });
    expect(wayTo(plane, plane.toPlane(PARK), plane.toPlane([PARK[0] + 0.01, PARK[1]]))).toMatchObject({ word: "east" });
  });

  it("writes metres below one kilometre, and kilometres from there", () => {
    expect([0.2, 64.6, 999.4, 999.6, 1249].map(distanceText)).toEqual(["0 m", "65 m", "999 m", "1.0 km", "1.2 km"]);
  });
});

describe("a view with no line", () => {
  it("tells the lines of the nearest track and the nearest shore", () => {
    const view = viewAt(PARK, 5);
    const [line, coast, ...others] = beyondView(zoomFrame(plan, view), map, signOf);
    expect(others).toEqual([]);
    expect(line).toMatchObject({ what: "line" });
    expect(coast).toMatchObject({ what: "shore", name: "Sea coast" });
    // No track point of the file is nearer than the line.
    const least = Math.min(...file.tracks.flatMap((t) => t.path.map((p) => dist(view, plane.toPlane(p)))));
    expect(line!.metres).toBeLessThanOrEqual(least);
    expect(line!.metres).toBeGreaterThan(300);
    expect(beyondText(line!)).toMatch(/^Lines? [A-Z0-9 ]+: \d+ m [a-z-]+$/);
  });

  it("is never empty: at each place and each scale, each rung of a frame has a stroke, or the frame names the nearest track", () => {
    const number = (min: number, max: number) => fc.double({ min, max, noNaN: true });
    fc.assert(fc.property(number(-45_000, 45_000), number(-45_000, 45_000), number(0.005, 10), (x, y, scale) => {
      const frame = zoomFrame(plan, { x, y, scale, width: 390, height: 844 });
      expect(guideShare(frame)).toBeCloseTo(1, 9);
      expect(frame.nearest !== undefined).toBe(frame.layers.some((l) => l.strokes.length === 0));
      // The panel shows for each such frame, and the place that it names is outside the view.
      const [line] = beyondView(frame, map, signOf);
      expect(line !== undefined).toBe(frame.nearest !== undefined);
      if (line === undefined) return;
      const at = toScreen(frame.view, line.at);
      expect(at.x < 0 || at.y < 0 || at.x > 390 || at.y > 844).toBe(true);
    }), { numRuns: 200, seed: 20270101 });
  });

  it("has no panel when a line is in the view, and no way to a shore that is in the view", () => {
    const hub = file.stations.find((s) => s.name === "Times Sq-42 St")!;
    expect(beyondView(zoomFrame(plan, viewAt(hub.at, 5)), map, signOf)).toEqual([]);
    const far = land.shore.flat().map((p) => p as unknown as LonLat).find((p) => zoomFrame(plan, viewAt(p, 5)).nearest !== undefined)!;
    expect(beyondView(zoomFrame(plan, viewAt(far, 5)), map, signOf).map((b) => b.what)).toEqual(["line"]);
  });
});

describe("the shore", () => {
  it("is a part of the borders, and no border between two boroughs is in it", () => {
    const edges = (lines: readonly (readonly (readonly number[])[])[]): string[] => lines.flatMap((l) => l.slice(1).map((p, i) => [l[i]!.join(), p.join()].sort().join(" ")));
    const owners = new Map<string, Set<string>>();
    for (const a of land.areas) for (const e of edges(a.rings.flat())) (owners.get(e) ?? owners.set(e, new Set()).get(e)!).add(a.id);
    const coast = edges(land.shore);
    // The outline is coarse: the sea coast has 37 segments.
    expect(coast.length).toBe(37);
    for (const e of coast) expect(owners.get(e)?.size, e).toBe(1);
    // The Bronx and the county to its north share a border on the land.
    expect([...owners.values()].some((o) => o.size === 2 && o.has("36005") && o.has("36119"))).toBe(true);
  });
});

describe("the name of an entrance", () => {
  const entrances = map.graph.nodes.filter((n) => n.kind === "entrance");

  it("has plain words for its kind, and the distance and the direction from its station", () => {
    const at = { x: 30, y: -40 };
    const station = { x: 0, y: 0 };
    expect(entranceName({ type: "Easement - Street", entry: true }, plane, at, station)).toBe("Entrance on private land, 50 m NE");
    expect(entranceName({ type: "Stair", entry: false }, plane, at, station)).toBe("Stairs (exit only), 50 m NE");
    expect(entranceName({ type: "Elevator", entry: true }, plane, { x: 3, y: 3 }, station)).toBe("Elevator at the station");
  });

  it("shows no raw word of the source, for each of the 2120 entrances", () => {
    expect(entrances).toHaveLength(2120);
    for (const n of entrances) expect(n.name).toMatch(/^[A-Z][a-z, ]+( \(exit only\))?( at the station|, (\d+ m|\d\.\d km) [NESW]{1,2})$/);
  });

  it("stands near its station: no entrance is farther than one kilometre", () => {
    expect(entrances.filter((n) => n.name.includes(" km "))).toEqual([]);
  });

  it("gives the check a fault for a new type with no plain words", () => {
    const [first, ...rest] = file.entrances;
    expect(checkSubway({ ...file, entrances: [{ ...first!, type: "Chute" }, ...rest] })).toContain('The type of entrance "Chute" has no plain words.');
    expect(new Set(file.entrances.map((e) => e.type))).toEqual(new Set(Object.keys(ENTRANCE_WORDS)));
  });
});
