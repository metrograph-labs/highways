import { fromScreen, toScreen, type ZoomView } from "@mark1russell7/highways";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { keepView, nodeNear, readHash, rungScale, towards, viewHash, zoomAt } from "./camera.ts";
import { lineColor, strokeColor, textOn } from "./draw.ts";
import type { SubwayFile } from "./file.ts";
import { subwayMap, SUBWAY_LADDER } from "./map.ts";
import json from "./subway.json";

const map = subwayMap(json as unknown as SubwayFile);
const { plan, plane, graph } = map;
const number = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const views = fc.record<ZoomView>({ x: number(-20_000, 20_000), y: number(-20_000, 20_000), scale: number(0.02, 5), width: number(300, 1400), height: number(300, 900) });

describe("the camera", () => {
  it("keeps the point below the pointer at its place while it zooms", () => {
    fc.assert(fc.property(views, number(0.5, 2), number(0, 1), number(0, 1), (view, factor, sx, sy) => {
      const at = { x: sx * view.width, y: sy * view.height };
      const after = toScreen(zoomAt(view, factor, at, SUBWAY_LADDER), fromScreen(view, at));
      expect(Math.abs(after.x - at.x) + Math.abs(after.y - at.y)).toBeLessThan(0.001);
    }), { seed: 1228 });
  });

  it("stays in the scales of the ladder and near the map", () => {
    const [least, most] = SUBWAY_LADDER.scales;
    const view = { x: 1e9, y: -1e9, scale: 1e9, width: 390, height: 844 };
    expect(keepView(view, SUBWAY_LADDER)).toMatchObject({ x: 45_000, y: -45_000, scale: most });
    expect(keepView({ ...view, scale: 0 }, SUBWAY_LADDER).scale).toBe(least);
  });

  it("comes to its target, in and out", () => {
    fc.assert(fc.property(views, views, (from, to) => {
      const target = { ...to, width: from.width, height: from.height };
      let view: ZoomView = from;
      for (let i = 0; i < 400 && view !== target; i++) view = towards(view, target, 0.18);
      expect(view).toBe(target);
    }), { seed: 1228 });
  });

  it("shows each step at the scale of its button", () => {
    plan.spans.forEach((_, i) => {
      const scale = rungScale(plan, i);
      expect(plan.rungAt(scale)).toBe(i);
      expect(plan.layersAt(scale)).toEqual([{ rung: i, share: 1 }]);
    });
  });

  it("writes a hash and reads the same camera, and reads no camera from a bad hash", () => {
    const view = { x: 1234, y: -567, scale: 0.6, width: 390, height: 844 };
    const back = readHash(viewHash(view, plane), plane)!;
    expect(Math.abs(back.x - view.x) + Math.abs(back.y - view.y)).toBeLessThan(3);
    expect(back.scale).toBe(0.6);
    for (const bad of ["", "#", "#at=1", "#at=x,y&scale=1", "#at=99,0&scale=1", "#at=40,-73&scale=0", "#mark"]) expect(readHash(bad, plane), bad).toBeUndefined();
  });

  it("finds the station near a place, and none when all are far", () => {
    const node = graph.nodes.find((n) => n.name === "Roosevelt Island" && n.kind === "station")!;
    const view = { x: node.x, y: node.y, scale: 0.6, width: 390, height: 844 };
    expect(nodeNear(plan, view, { x: 200, y: 425 }, 40)).toBe(node.id);
    expect(nodeNear(plan, view, { x: 20, y: 25 }, 10)).toBeUndefined();
  });
});

describe("the colors", () => {
  const scene = { colors: new Map(map.file.lines.map((l) => [l.id, l.color])) };
  const paint = { dark: false, route: "#35473f" };

  it("give a borough no line color, also when its letter is the letter of a line", () => {
    const { strokes } = plan.spans[1]!.rung;
    for (const key of ["M", "Q", "Bk", "link"]) expect(strokeColor(strokes, key, scene, paint)).toBe(paint.route);
  });

  it("give each lane the color of its line", () => {
    for (const rung of [3, 6]) for (const s of plan.strokes(rung, 0.6)) expect(strokeColor(plan.spans[rung]!.rung.strokes, s.key, scene, paint)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(strokeColor(plan.spans[6]!.rung.strokes, "M", scene, paint)).toBe(scene.colors.get("M"));
  });

  it("are lighter on a dark map, and a tag has a text that a person can read", () => {
    expect(lineColor("#000000", true)).toBe("rgb(64 64 64)");
    expect(lineColor("#0062cf", false)).toBe("#0062cf");
    expect([textOn("#0062cf"), textOn("#f6bc26")]).toEqual(["#ffffff", "#111111"]);
  });
});
