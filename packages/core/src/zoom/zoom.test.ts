import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import type { Point } from "../geom.ts";
import { labelRanges, labelsAtScale, LABEL_GAP, type LabelInput, type PlacedZoomLabel } from "./labels.ts";
import { checkZoomMark, zoomMarkControl, ZOOM_MARK_KINDS, type ZoomMark } from "./mark.ts";
import { trunksOf } from "./merge.ts";
import { checkZoomLadder, ZOOM_LADDER_FORMAT, type ZoomGraph, type ZoomLadder, type ZoomNode, type ZoomRules, type ZoomTrack } from "./model.ts";
import { fromScreen, toScreen, zoomFrame } from "./frame.ts";
import { nearestPlace } from "./nearest.ts";
import { zoomPlan, type ZoomPlan } from "./plan.ts";
import { checkZoom, guideShare, recordZoom, strokeShare, zoomViews } from "./record.ts";
import { trailsOf } from "./trails.ts";

/** A small graph that is no subway: two long lines side by side, one line across them, and stops along each line. The stops of the first two lines are groups. */
function network(): ZoomGraph {
  const tracks: ZoomTrack[] = [];
  const nodes: ZoomNode[] = [];
  const stops = (line: string, at: (i: number) => Point): void => {
    for (let i = 0; i < 10; i++) {
      const p = at(i);
      nodes.push({ id: `${line}${i}`, kind: "stop", rank: i === 5 ? 9 : 1 + (i % 3), name: `Stop ${line}${i}`, tags: [line], ...(line === "c" ? {} : { group: `g${i}` }), ...p });
      const next = at(i + 1);
      if (i < 9) tracks.push({ id: `${line}:${i}`, points: [p, { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 }, next], lines: [line], area: i < 5 ? "west" : "east" });
    }
  };
  stops("a", (i) => ({ x: i * 1000, y: 0 }));
  stops("b", (i) => ({ x: i * 1000, y: 150 }));
  stops("c", (i) => ({ x: 4500, y: i * 1000 - 4500 }));
  // A dense place: one important stop with 24 other stops around it.
  for (let i = 0; i < 25; i++) nodes.push({ id: `d${i}`, kind: "stop", rank: i === 12 ? 8 : 1, name: `Dense ${i}`, x: 6500 + (i % 5) * 25, y: 3000 + Math.floor(i / 5) * 25 });
  nodes.push({ id: "all", kind: "area", rank: 1, name: "Everything", x: 4500, y: 0 });
  return { nodes, tracks, lines: ["a", "b", "c"].map((id) => ({ id, groups: { all: "all", line: id } })) };
}

const LADDER: ZoomLadder = {
  format: ZOOM_LADDER_FORMAT, itemAt: 120, blend: 0.1, scales: [0.005, 4],
  rungs: [
    { id: "one", title: "One shape", size: 9000, strokes: { rule: "area", one: true, width: 20, link: 4 }, nodes: [{ kind: "area", radius: 0, label: "name", text: 16 }] },
    { id: "merged", title: "Merged", size: 2400, strokes: { rule: "merge", tolerance: 300, width: 3, most: 8 }, nodes: [{ kind: "stop", leastRank: 5, radius: 4, label: "name", text: 12 }] },
    { id: "lanes", title: "Lanes", size: 600, strokes: { rule: "lanes", by: "line", width: 3, gap: 1 }, nodes: [{ kind: "stop", radius: 4, label: "full", text: 12 }] },
  ],
};
const width = (text: string, size: number): number => text.length * size * 0.6;
const graph = network();
const planOf = (rules?: Partial<ZoomRules>): ZoomPlan => zoomPlan(graph, LADDER, width, rules);
const plan = planOf();
const PATH = { x: 4500, y: 0, width: 390, height: 844, from: LADDER.scales[0], to: LADDER.scales[1], steps: 80 };

/** This function gives the box of a placed label on the screen. */
const boxAt = (l: PlacedZoomLabel, scale: number) => ({ x: l.x * scale + l.ox, y: l.y * scale + l.oy, w: l.w, h: l.h });
function touching(labels: readonly PlacedZoomLabel[], scale: number): string[] {
  const shown = labels.filter((l) => scale >= l.from && scale < l.to).map((l) => ({ id: l.id, ...boxAt(l, scale) }));
  return shown.flatMap((a, i) => shown.slice(i + 1).filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => `${a.id} and ${b.id}`));
}

describe("the ranges of the labels", () => {
  const board = (seed: number): LabelInput[] => {
    const next = mulberry32(seed);
    return Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, anchors: [{ x: next() * 800, y: next() * 800 }], level: 0, radius: 3, w: 20 + next() * 80, h: 14, from: 0.1, to: 10 }));
  };

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("have no two labels one over the other at any scale (seed %i)", (seed) => {
    const labels = labelRanges(board(seed));
    expect(labels.length).toBeGreaterThan(30);
    for (let scale = 0.1; scale < 10; scale *= 1.07) expect(touching(labels, scale), `${scale}`).toEqual([]);
  });

  it("show a label from its first scale to its last scale, on one side of its node", () => {
    const labels = labelRanges(board(3));
    expect(new Set(labels.map((l) => l.id)).size).toBe(labels.length);
    for (const l of labels) expect(l.to).toBe(10);
  });

  it("give the place to the first label of the list", () => {
    const [a, b] = board(1).slice(0, 2).map((l, i) => ({ ...l, anchors: [{ x: i, y: 0 }] }));
    expect(labelRanges([a!, b!]).find((l) => l.id === a!.id)!.from).toBe(0.1);
    expect(labelRanges([b!, a!]).find((l) => l.id === b!.id)!.from).toBe(0.1);
  });

  it("keep a label away from the marker of another node, but not from a marker of a later kind", () => {
    const label: LabelInput = { id: "a", anchors: [{ x: 0, y: 0 }], level: 0, radius: 3, w: 40, h: 14, from: 1, to: 10 };
    const dot = { x: 20, y: 0, radius: 5, from: 1, to: 10 };
    expect(labelRanges([label])[0]!.ox).toBe(3);
    expect(labelRanges([label], [{ ...dot, level: 0 }])[0]!.ox).not.toBe(3);
    expect(labelRanges([label], [{ ...dot, level: 1 }])[0]!.ox).toBe(3);
  });

  it("are different from the older rule, which moves a label to another side during a zoom", () => {
    const sides = new Map<string, Set<string>>();
    for (let scale = 0.1; scale < 10; scale *= 1.2) for (const l of labelsAtScale(board(1), scale)) sides.set(l.id, (sides.get(l.id) ?? new Set()).add(`${l.ox} ${l.oy}`));
    expect([...sides.values()].some((s) => s.size > 1)).toBe(true);
    expect(LABEL_GAP).toBeGreaterThan(0);
  });
});

describe("the tracks", () => {
  it("make one trail of the tracks that go on from each other, in the two directions", () => {
    const p = (x: number, y = 0): Point => ({ x, y });
    const trails = trailsOf([[p(0), p(1)], [p(2), p(1)], [p(2), p(3)], [p(9, 9), p(8, 9)]]);
    expect(trails.map((t) => t.refs.length).sort()).toEqual([1, 3]);
    expect(trails.flatMap((t) => t.refs.map((r) => r.track)).sort()).toEqual([0, 1, 2, 3]);
  });

  it("merge to one trunk with all lines when they run side by side", () => {
    const line = (y: number): Point[] => [{ x: 0, y }, { x: 5000, y }];
    const merged = trunksOf([{ points: line(0), lines: ["a"] }, { points: line(100), lines: ["b"] }], 300);
    expect(merged.some((t) => t.lines.length === 2)).toBe(true);
    const far = trunksOf([{ points: line(0), lines: ["a"] }, { points: line(1000), lines: ["b"] }], 300);
    expect(far.every((t) => t.lines.length === 1)).toBe(true);
  });
});

describe("a ladder", () => {
  it("is good, or tells each fault", () => {
    expect(checkZoomLadder(LADDER)).toEqual([]);
    const [one, two, three] = LADDER.rungs;
    expect(checkZoomLadder({ ...LADDER, rungs: [] })).toHaveLength(1);
    expect(checkZoomLadder({ ...LADDER, rungs: [two!, one!, three!] })).toHaveLength(1);
    expect(checkZoomLadder({ ...LADDER, rungs: [one!, { ...two!, id: "one" }] })).toHaveLength(1);
    expect(checkZoomLadder({ ...LADDER, rungs: [one!, { ...two!, size: 8900 }] })[0]).toMatch(/blend/);
    expect(checkZoomLadder({ ...LADDER, itemAt: 0, scales: [2, 1] })).toHaveLength(2);
    expect(checkZoomLadder({ ...LADDER, blend: 1 })[0]).toMatch(/value blend/);
    expect(checkZoomLadder({ ...LADDER, format: "zoom-ladder/2" as typeof ZOOM_LADDER_FORMAT })).toHaveLength(1);
  });

  it("stops the plan when it has a fault", () => {
    expect(() => zoomPlan(graph, { ...LADDER, rungs: [] }, width)).toThrow(/no rung/);
  });

  it("gives one rung at each scale, and the shares of a blend add to one", () => {
    expect(plan.rungAt(0.005)).toBe(0);
    expect(plan.rungAt(4)).toBe(2);
    let last = 0;
    for (let scale = 0.005; scale < 4; scale *= 1.01) {
      expect(plan.rungAt(scale)).toBeGreaterThanOrEqual(last);
      last = plan.rungAt(scale);
      expect(plan.layersAt(scale).reduce((s, l) => s + l.share, 0)).toBeCloseTo(1, 9);
    }
  });
});

describe("the strokes of a plan", () => {
  it("are one shape, then merged trunks, then one lane for each line", () => {
    const keys = (rung: number, scale: number) => new Set(plan.strokes(rung, scale).map((s) => s.key));
    expect(keys(0, 0.006).size).toBe(1);
    expect(plan.strokes(1, 0.03).length).toBeLessThan(graph.tracks.length);
    expect(keys(2, 1)).toEqual(new Set(["a", "b", "c"]));
  });
});

describe("a recorded zoom", () => {
  it("goes from the first scale to the last scale and back, in equal ratios", () => {
    const views = zoomViews({ ...PATH, steps: 5 });
    expect(views).toHaveLength(9);
    expect([views[0]!.scale, views[4]!.scale, views[8]!.scale]).toEqual([0.005, 4, 0.005]);
    const ratios = [1, 2, 3, 4].map((i) => views[i]!.scale / views[i - 1]!.scale);
    for (const r of ratios) expect(r).toBeCloseTo(ratios[0]!, 6);
  });

  it("has no fault with the rule, and has the fault of each older rule", () => {
    const kinds = (p: ZoomPlan) => [...new Set(checkZoom(p, recordZoom(p, PATH)).map((f) => f.kind))];
    expect(checkZoom(plan, recordZoom(plan, PATH))).toEqual([]);
    expect(kinds(planOf({ labels: "all" }))).toEqual(["labels-overlap"]);
    expect(kinds(planOf({ blend: "gap" }))).toEqual(["empty"]);
  });

  it("tells a rung that no frame shows, and a way back that is different", () => {
    const frames = recordZoom(plan, { ...PATH, x: 5000, from: 1, to: 2, steps: 3 });
    expect(checkZoom(plan, frames).map((f) => f.kind)).toEqual(["rung-missing", "rung-missing"]);
    const changed = [...frames.slice(0, -1), { ...frames.at(-1)!, labels: [] }];
    expect(checkZoom(plan, changed).map((f) => f.kind)).toContain("way-back");
  });

  it("puts a point of the plane on the screen and back", () => {
    const view = { x: 10, y: 20, scale: 0.5, width: 390, height: 844 };
    expect(toScreen(view, { x: 10, y: 20 })).toEqual({ x: 195, y: 422 });
    const back = fromScreen(view, toScreen(view, { x: 77, y: -3 }));
    expect(back.x).toBeCloseTo(77, 9);
    expect(back.y).toBeCloseTo(-3, 9);
    expect(strokeShare(zoomFrame(plan, { ...PATH, scale: 1 }))).toBe(1);
  });
});

describe("the border of a view", () => {
  it("keeps a part while its width is in the view", () => {
    const scale = 0.05;
    const { rung } = plan.layersAt(scale)[0]!;
    const stroke = plan.strokes(rung, scale).reduce((a, b) => (Math.min(...a.points.map((p) => p.y)) <= Math.min(...b.points.map((p) => p.y)) ? a : b));
    const top = Math.min(...stroke.points.map((p) => p.y));
    const x = stroke.points.find((p) => p.y === top)!.x;
    // The view stops above the center of the stroke by a part of its width.
    const shown = (part: number): boolean => {
      const height = 400;
      return zoomFrame(plan, { x, y: top - (height / 2 + part * stroke.width) / scale, scale, width: 390, height }).layers.some((l) => l.strokes.includes(stroke));
    };
    expect([shown(-0.2), shown(0.4), shown(0.6)]).toEqual([true, true, false]);
  });

  it("keeps a marker while its radius is in the view", () => {
    const [scale, marker] = [0.05, 0.1, 0.2, 0.5, 1, 2].flatMap((s) => {
      const found = plan.markers(plan.rungAt(s)).find((m) => m.radius > 0);
      return found === undefined ? [] : [[s, found] as const];
    })[0]!;
    const shown = (part: number): boolean => zoomFrame(plan, { x: marker.x - (195 + part * marker.radius) / scale, y: marker.y, scale, width: 390, height: 400 }).layers.some((l) => l.markers.includes(marker));
    expect([shown(0.9), shown(1.1)]).toEqual([true, false]);
  });
});

describe("a view with no track", () => {
  // The nearest track is the line `c` at x = 4500. The line `a` at y = 0 is farther.
  const away = { x: 5700, y: 2000, scale: 1, width: 390, height: 844 };

  it("names the nearest track, its nearest point and its distance", () => {
    const frame = zoomFrame(plan, away);
    expect(strokeShare(frame)).toBe(0);
    expect(frame.nearest).toMatchObject({ way: { lines: ["c"] }, at: { x: 4500, y: 2000 }, distance: 1200 });
    expect(guideShare(frame)).toBe(1);
  });

  it("names no track when each rung of the frame has a stroke in the view", () => {
    expect(zoomFrame(plan, { ...away, x: 4500 }).nearest).toBeUndefined();
  });

  it("is not empty at any step of a zoom, and it is empty when the rule changes back", () => {
    const path = { ...PATH, x: away.x, y: away.y };
    expect(checkZoom(plan, recordZoom(plan, path))).toEqual([]);
    const older = planOf({ beyond: "none" });
    expect(new Set(checkZoom(older, recordZoom(older, path)).map((f) => f.kind))).toEqual(new Set(["empty"]));
    const mark: ZoomMark = { kind: "empty", view: away, at: away };
    expect(checkZoomMark(plan, mark)).toMatchObject({ good: true, text: expect.stringMatching(/nearest/) });
    expect(checkZoomMark(planOf(zoomMarkControl("empty")), mark).good).toBe(false);
  });

  it("does not hide the gap of the older blend", () => {
    const gap = planOf({ blend: "gap" });
    const kinds = checkZoom(gap, recordZoom(gap, { ...PATH, x: away.x, y: away.y })).map((f) => f.kind);
    expect(new Set(kinds)).toEqual(new Set(["empty"]));
  });

  it("is empty when a rung draws nothing, with a track in the view and with no track in the view", () => {
    // The plan draws the last rung with no stroke, as a rung with a fault does.
    const graphOf = (tracks: readonly ZoomTrack[]) => zoomPlan({ ...graph, tracks }, LADDER, width);
    const silent = graphOf(graph.tracks.map((t) => ({ ...t, minor: true })));
    for (const x of [4500, away.x]) {
      const frame = zoomFrame(silent, { ...away, x });
      expect(silent.strokes(frame.rung, 1)).toEqual([]);
      expect(frame.nearest).toBeUndefined();
      expect(guideShare(frame)).toBe(0);
      expect(checkZoomMark(silent, { kind: "empty", view: { ...away, x }, at: away }).good).toBe(false);
    }
  });

  it("counts a silent rung as a gap when it blends with a rung that names its nearest track", () => {
    const silent = zoomPlan({ ...graph, tracks: graph.tracks.map((t) => ({ ...t, minor: true })) }, LADDER, width);
    const frame = zoomFrame(silent, { ...away, y: 2500, scale: silent.spans[2]!.from });
    expect(frame.layers.map((l) => l.nearest !== undefined)).toEqual([true, false]);
    expect(frame.nearest).toBe(frame.layers[0]!.nearest);
    expect(guideShare(frame)).toBeCloseTo(frame.layers[0]!.share, 9);
  });

  it("points to the place of the stroke, and not to a track in the view that the rung draws at another place", () => {
    // The rung `merged` draws the lines `a` and `b` as one trunk, at a distance from each track.
    const scale = 0.1;
    const trunk = plan.strokes(1, scale).find((s) => s.count > 1)!;
    const drawn = trunk.points[Math.floor(trunk.points.length / 2)]!.y;
    const track = Math.abs(drawn) > Math.abs(drawn - 150) ? 0 : 150;
    expect(Math.abs(drawn - track)).toBeGreaterThan(20);
    // The track is 1 pixel inside the border, and the trunk is outside the view.
    const view = { x: 2200, scale, width: 20, height: 20, y: drawn > track ? track - 90 : track + 90 };
    const frame = zoomFrame(plan, view);
    expect(Math.abs(track - view.y) * scale).toBeLessThan(10);
    expect(frame.layers.map((l) => l.strokes.length)).toEqual([0]);
    expect(frame.nearest!.at.y).toBeCloseTo(drawn, 6);
    expect(Math.abs(toScreen(view, frame.nearest!.at).y - 10)).toBeGreaterThan(10);
  });

  it("names a track with no regular line only on a rung that draws it", () => {
    const quiet: ZoomTrack = { id: "quiet", points: [{ x: 6000, y: 1000 }, { x: 6000, y: 3000 }], lines: ["a"], minor: true };
    const named = (minor: boolean) => {
      const rungs = LADDER.rungs.map((r) => (minor && r.strokes.rule === "lanes" ? { ...r, strokes: { ...r.strokes, minor: true as const } } : r));
      return zoomPlan({ ...graph, tracks: [...graph.tracks, quiet] }, { ...LADDER, rungs }, width).nearestTrack(2, 1, away)?.way.id;
    };
    expect(named(true)).toBe("quiet");
    expect(named(false)).toMatch(/^c:/);
  });

  it("has no nearest place when there is no way, and the first of two equal ways wins", () => {
    expect(nearestPlace([], away)).toBeUndefined();
    expect(nearestPlace([{ points: [] }, { points: [{ x: 1, y: 1 }] }], away)).toBeUndefined();
    const ways = ["first", "second"].map((id) => ({ id, points: [{ x: 0, y: 0 }, { x: 0, y: 10 }] }));
    expect(nearestPlace(ways, { x: 3, y: 5 })).toEqual({ way: ways[0], at: { x: 0, y: 5 }, distance: 3 });
  });
});

describe("a mark", () => {
  const at = (id: string, scale: number, kind: ZoomMark["kind"]): ZoomMark => {
    const node = graph.nodes.find((n) => n.id === id)!;
    return { kind, view: { x: node.x, y: node.y, scale, width: 390, height: 844 }, at: { x: node.x, y: node.y }, node: id };
  };
  /** This function gives the first scale at which the older rule has the fault near a stop. */
  function find(kind: ZoomMark["kind"]): ZoomMark | undefined {
    const older = planOf(zoomMarkControl(kind));
    for (let scale = 0.006; scale < 4; scale *= 1.02) for (const n of graph.nodes) if (n.kind === "stop") {
      const mark = at(n.id, scale, kind);
      if (!checkZoomMark(older, mark).good && checkZoomMark(plan, mark).good) return mark;
    }
    return undefined;
  }

  it.each(ZOOM_MARK_KINDS)("of the kind %s is good with the rule, and it fails with the older rule", (kind) => {
    const mark = find(kind);
    expect(mark).toBeDefined();
    expect(checkZoomMark(plan, mark!).text).not.toBe(checkZoomMark(planOf(zoomMarkControl(kind)), mark!).text);
  });

  it("fails when its node is not in the graph", () => {
    expect(checkZoomMark(plan, { ...at("a1", 1, "name-missing"), node: "gone" }).good).toBe(false);
  });
});
