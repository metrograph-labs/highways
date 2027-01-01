import { readdirSync, readFileSync } from "node:fs";
import { checkZoom, checkZoomMark, recordZoom, zoomFrame, zoomPlan, ZOOM_MARK_KINDS, type ZoomRules } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import type { LandFile, SubwayFile } from "./file.ts";
import { textRoom } from "./graph.ts";
import land from "./land.json";
import { subwayMap, SUBWAY_LADDER } from "./map.ts";
import { listOf, markOnPlane, markSchema, markToFile, splitMarks } from "./mark-file.ts";
import json from "./subway.json";

const map = subwayMap(json as unknown as SubwayFile, land as unknown as LandFile);
const { file, graph, plan, plane } = map;
const older = (rules: Partial<ZoomRules>) => zoomPlan(graph, SUBWAY_LADDER, textRoom, rules);
const stationsAt = (scale: number): string[] => plan.markers(plan.rungAt(scale)).filter((m) => m.kind === "station").map((m) => m.id);

describe("the true places of the map", () => {
  it("puts each station, each track point and each entrance back on its source place", () => {
    const back = (at: readonly [number, number]): void => {
      const [lon, lat] = plane.toEarth(plane.toPlane(at));
      // A difference of 1e-8 degrees is about one millimetre.
      expect(Math.max(Math.abs(lon - at[0]), Math.abs(lat - at[1]))).toBeLessThan(1e-8);
    };
    for (const s of file.stations) back(s.at);
    for (const e of file.entrances) back(e.at);
    for (const t of file.tracks) for (const p of t.path) back(p);
  });

  it("shows a marker for each of the 472 subway stations at the place of its source row", () => {
    const shown = new Set(stationsAt(0.3));
    const rows = file.stations.filter((s) => s.division !== "SIR");
    const ids = new Set(rows.map((s) => `station/${s.station}`));
    expect(ids.size).toBe(472);
    for (const id of ids) expect(shown.has(id), id).toBe(true);
    for (const m of plan.markers(plan.rungAt(0.3))) {
      const [lon, lat] = plane.toEarth(m);
      expect(file.stations.some((s) => `station/${s.station}` === m.id && Math.abs(s.at[0] - lon) < 1e-8 && Math.abs(s.at[1] - lat) < 1e-8), m.id).toBe(true);
    }
  });

  it("draws each line on all of its tracks", () => {
    const strokes = plan.strokes(plan.rungAt(0.6), 0.6);
    const laneOf = new Map(graph.lines.map((l) => [l.id, l.groups["line"]]));
    const length = (points: readonly { x: number; y: number }[]): number => points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0);
    for (const line of file.lines) {
      const own = graph.tracks.filter((t) => t.minor !== true && t.lines.some((l) => laneOf.get(l) === laneOf.get(line.id)));
      const want = own.reduce((s, t) => s + length(t.points), 0);
      const have = strokes.filter((s) => s.key === laneOf.get(line.id) && s.minor !== true).reduce((s, t) => s + length(t.points), 0);
      expect(want, line.id).toBeGreaterThan(0);
      // A lane is up to 20 metres from the middle of its track at this scale, so its length is a little different.
      expect(Math.abs(have / want - 1), line.id).toBeLessThan(0.03);
    }
  });

  it("gives each line its own lane, and only a variant shares the lane of its line", () => {
    const keys = new Set(plan.strokes(6, 0.6).map((s) => s.key));
    for (const line of file.lines) expect(keys.has(line.id), line.id).toBe(line.sign === line.base);
  });

  it("has land under the stations", () => {
    expect((land as unknown as LandFile).areas.filter((a) => a.borough !== undefined).map((a) => a.borough).sort()).toEqual(["Bk", "Bx", "M", "Q", "SI"]);
  });
});

describe("the nine steps of the zoom", () => {
  it("are data, from the full system to the street entrances", () => {
    expect(plan.spans.map((s) => s.rung.id)).toEqual(["system", "boroughs", "trunks", "colors", "hubs", "stations", "lines", "platforms", "entrances"]);
  });

  it("show the things that each step names", () => {
    const kinds = (rung: number): string[] => [...new Set(plan.markers(rung).map((m) => m.kind))];
    expect(plan.spans.map((_, i) => kinds(i))).toEqual([[], [], [], ["hub"], ["hub"], ["station"], ["station"], ["station", "platform"], ["station", "platform", "entrance"]]);
    expect(new Set(plan.strokes(0, 0.01).map((s) => s.key))).toEqual(new Set([""]));
    expect(new Set(plan.strokes(1, 0.03).map((s) => s.key))).toEqual(new Set(["Bx", "Bk", "M", "Q", "SI", "link"]));
    expect(new Set(plan.strokes(3, 0.07).map((s) => s.key)).size).toBe(new Set(file.lines.map((l) => l.color)).size);
    expect(plan.markers(3).length).toBeLessThan(plan.markers(4).length);
  });

  it("show each name from the start of the step of the lines", () => {
    const names = new Set(graph.nodes.filter((n) => n.kind === "station").map((n) => `${n.group} ${n.name}`));
    for (const scale of [0.5, 1, 2, 5, 10]) expect(plan.labels(scale).filter((l) => l.kind === "station").length, `${scale}`).toBe(names.size);
  });

  it("merge the side by side trunks to fewer strokes than the tracks", () => {
    expect(plan.strokes(2, 0.05).length).toBeLessThan(file.tracks.length / 2);
  });
});

/** The places of the recorded zooms: a dense hub, a river, a borough with few tracks and the end of a line. */
const PLACES = { "Times Sq-42 St": "station", "Fulton St": "station", "Roosevelt Island": "station", "St George": "station", "Far Rockaway-Mott Av": "station" } as const;

describe.each([[390, 844], [1280, 800]])("a recorded zoom at %i by %i pixels", (width, height) => {
  const at = (name: string) => graph.nodes.find((n) => n.kind === "station" && n.name === name)!;
  const path = (name: string) => ({ x: at(name).x, y: at(name).y, width, height, from: SUBWAY_LADDER.scales[0], to: SUBWAY_LADDER.scales[1], steps: 160 });

  it.each(Object.keys(PLACES))("has no empty step and no label over another label, in and back, at %s", (name) => {
    const frames = recordZoom(plan, path(name));
    expect(frames).toHaveLength(319);
    expect(new Set(frames.map((f) => f.rung)).size).toBe(9);
    expect(checkZoom(plan, frames)).toEqual([]);
  });

  it("has no empty step at a place between the lines, and it is empty there when the rule changes back", () => {
    const park = { ...path("Times Sq-42 St"), ...plane.toPlane([-73.9654, 40.7829]) };
    const frames = recordZoom(plan, park);
    expect(frames.some((f) => f.nearest !== undefined)).toBe(true);
    expect(checkZoom(plan, frames)).toEqual([]);
    const before = older({ beyond: "none" });
    expect(new Set(checkZoom(before, recordZoom(before, { ...park, steps: 60 })).map((f) => f.kind))).toEqual(new Set(["empty"]));
  });

  it("finds the faults of the older rules", () => {
    const kinds = (rules: Partial<ZoomRules>): Set<string> => {
      const p = older(rules);
      return new Set(checkZoom(p, recordZoom(p, { ...path("Times Sq-42 St"), steps: 60 })).map((f) => f.kind));
    };
    expect(kinds({ labels: "all" })).toEqual(new Set(["labels-overlap"]));
    expect(kinds({ blend: "gap" })).toEqual(new Set(["empty"]));
  });
});

describe("the marks", () => {
  const folder = new URL("./marks/", import.meta.url);
  const marks = readdirSync(folder).map((name) => ({ name, mark: markSchema.parse(JSON.parse(readFileSync(new URL(name, folder), "utf8"))) }));

  it("have a sample for each kind, and each sample tells that it is made up", () => {
    expect(new Set(marks.map((m) => m.mark.kind))).toEqual(new Set(ZOOM_MARK_KINDS));
    for (const { mark } of marks) if (mark.made === "sample") expect(mark.note).toMatch(/made-up sample/);
  });

  it.each(marks)("$name is good with the rule of the page, and it fails when the rule changes back", ({ name, mark }) => {
    expect(name).toBe(`${mark.id}.json`);
    expect(checkZoomMark(plan, markOnPlane(mark, plane))).toMatchObject({ good: true });
    expect(checkZoomMark(map.older(mark), markOnPlane(mark, plane))).toMatchObject({ good: false });
  });

  it("find a station that a person says belongs at another place", () => {
    const node = graph.nodes.find((n) => n.id === "station/411")!;
    const view = { x: node.x, y: node.y, scale: 0.5, width: 390, height: 844 };
    expect(checkZoomMark(plan, { kind: "wrong-place", view, at: { x: node.x + 60, y: node.y }, node: node.id })).toMatchObject({ good: false, text: expect.stringMatching(/30 pixels/) });
  });

  it("of a station that was at a wrong place fail when the station goes back, also for a station with one stop", () => {
    const alone = graph.nodes.filter((n) => n.kind === "station" && graph.nodes.filter((o) => o.kind === "station" && o.group === n.group).length === 1);
    expect(alone.length).toBeGreaterThan(300);
    for (const node of [alone[0]!, alone[150]!, alone.at(-1)!]) {
      const view = { x: node.x, y: node.y, scale: 0.5, width: 390, height: 844 };
      const file = markToFile({ kind: "wrong-place", view, at: node, node: node.id }, plane, { id: "a", made: "person", date: "2026-01-01", note: "" }, { x: node.x + 60, y: node.y });
      const mark = markOnPlane(markSchema.parse(file), plane);
      expect(checkZoomMark(plan, mark), node.name).toMatchObject({ good: true });
      expect(checkZoomMark(map.older(file), mark), node.name).toMatchObject({ good: false, text: expect.stringMatching(/30 pixels/) });
    }
  });

  it("use the older rule that the file gives", () => {
    const empty = marks.find((m) => m.mark.kind === "empty")!.mark;
    const mark = markSchema.parse({ ...empty, older: { labels: "all" } });
    expect(checkZoomMark(map.older(mark), markOnPlane(mark, plane))).toMatchObject({ good: true });
  });

  it("have no list in a bad text", () => {
    expect([listOf("[1]"), listOf("{}"), listOf("{bad")]).toEqual([[1], undefined, undefined]);
  });

  it("of another version stay in the list of the other records", () => {
    const later = { ...marks[0]!.mark, format: "zoom-mark/2" };
    expect(splitMarks([marks[0]!.mark, later, 7])).toEqual({ marks: [marks[0]!.mark], others: [later, 7] });
  });

  it("keep their place when they go to a file and back", () => {
    const node = graph.nodes.find((n) => n.id === "station/411")!;
    const mark = { kind: "wrong-place" as const, view: { x: node.x, y: node.y, scale: 0.5, width: 390, height: 844 }, at: { x: node.x + 10, y: node.y }, node: node.id };
    const again = markOnPlane(markSchema.parse(markToFile(mark, plane, { id: "a", made: "person", date: "2026-01-01", note: "" })), plane);
    expect(again.at.x - mark.at.x).toBeCloseTo(0, 0);
    expect(again).toMatchObject({ kind: "wrong-place", node: node.id });
  });
});

describe("a frame", () => {
  it("shows only the parts in the view", () => {
    const hub = graph.nodes.find((n) => n.kind === "station" && n.name === "Times Sq-42 St")!;
    const frame = zoomFrame(plan, { x: hub.x, y: hub.y, scale: 1, width: 390, height: 844 });
    expect(frame.layers[0]!.markers.length).toBeLessThan(30);
    expect(frame.labels.map((l) => l.label.text)).toContain("Times Sq-42 St");
  });
});
