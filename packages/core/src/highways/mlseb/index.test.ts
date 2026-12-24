import { describe, expect, it, vi } from "vitest";
import { dist, type Point } from "../../geom.ts";
import { WayFinder } from "../../ways.ts";
import { clustered, commonTests, flows, parallel } from "../fixtures.test-util.ts";
import { checkPlan } from "../model.ts";
import { boardUnit } from "../../bench/measures/routes.ts";
import { outOfBoxes } from "../trace.ts";
import { MLSEB_DEFAULTS, mlsebLines, mlsebPlan, mlsPoint } from "./index.ts";

describe("the highway strategy mlseb (HWY-008)", () => {
  it("moves a point to the line of the samples, with the fit line and the fit parabola", () => {
    const near = [0, 10, 20, 30, 40].map((x) => ({ p: { x, y: 5 }, tx: 1, ty: 0 }));
    for (const fit of ["line", "parabola"] as const) {
      const q = mlsPoint({ x: 20, y: 9 }, { tx: 1, ty: 0 }, near, 30, 1, fit);
      expect(q.x).toBeCloseTo(20, 6);
      expect(q.y).toBeCloseTo(5, 6);
    }
    expect(mlsPoint({ x: 1, y: 2 }, { tx: 1, ty: 0 }, [], 10, 1, "line")).toEqual({ x: 1, y: 2 });
  });

  it("pulls the parallel edges together", () => {
    const lines = mlsebLines({ graph: parallel }, new WayFinder(parallel.nodes), MLSEB_DEFAULTS);
    const mid = [...lines.values()].map((l) => l[Math.floor(l.length / 2)]!.y);
    expect(Math.max(...mid) - Math.min(...mid)).toBeLessThan(16);
    expect(mlsebPlan({ graph: parallel }, MLSEB_DEFAULTS).highways.length).toBeGreaterThan(0);
  });

  // One step of the rule with a search of the 25 cells for each point. The samples come cell after cell, as in the strategy.
  it.each(["line", "parabola"] as const)("moves each point as the plain rule does, bit for bit, with the fit %s", (fit) => {
    const lines = [...mlsebLines({ graph: clustered }, new WayFinder(clustered.nodes), { ...MLSEB_DEFAULTS, steps: 0 }).values()];
    const r = MLSEB_DEFAULTS.radius * boardUnit(clustered);
    const cellOf = (p: Point): readonly [number, number] => [Math.floor(p.x / r), Math.floor(p.y / r)];
    const tangentOf = (l: readonly Point[], i: number): { tx: number; ty: number } => {
      const [a, b] = [l[Math.max(0, i - 1)]!, l[Math.min(l.length - 1, i + 1)]!];
      const n = Math.hypot(b.x - a.x, b.y - a.y);
      return n > 1e-12 ? { tx: (b.x - a.x) / n, ty: (b.y - a.y) / n } : { tx: 1, ty: 0 };
    };
    const cells = new Map<string, { p: Point; tx: number; ty: number }[]>();
    for (const l of lines)
      l.forEach((p, i) => {
        const key = cellOf(p).join();
        cells.set(key, [...(cells.get(key) ?? []), { p, ...tangentOf(l, i) }]);
      });
    const finder = new WayFinder(clustered.nodes);
    const around = [-2, -1, 0, 1, 2];
    const want = lines.map((l) =>
      l.map((p, i) => {
        if (i === 0 || i === l.length - 1) return p;
        const [gx, gy] = cellOf(p);
        const near = around.flatMap((dy) => around.flatMap((dx) => cells.get(`${gx + dx},${gy + dy}`) ?? [])).filter((s) => dist(s.p, p) <= 2 * r);
        let q = mlsPoint(p, tangentOf(l, i), near, r, 1, fit);
        const d = dist(p, q);
        if (d > r) q = { x: p.x + ((q.x - p.x) * r) / d, y: p.y + ((q.y - p.y) * r) / d };
        return outOfBoxes(finder.obstacles, q, finder.margin / 2);
      }),
    );
    expect([...mlsebLines({ graph: clustered }, finder, { ...MLSEB_DEFAULTS, steps: 1, fit }).values()]).toEqual(want);
  });

  it("finds the near samples one time for each cell, not one time for each point", () => {
    const finder = new WayFinder(clustered.nodes);
    const points = [...mlsebLines({ graph: clustered }, finder, { ...MLSEB_DEFAULTS, steps: 0 }).values()].flat().length;
    const get = vi.spyOn(Map.prototype, "get");
    mlsebLines({ graph: clustered }, finder, { ...MLSEB_DEFAULTS, steps: 1 });
    const calls = get.mock.calls.filter(([key]) => typeof key === "string" && /^-?\d+,-?\d+$/.test(key)).length;
    get.mockRestore();
    // A search for each point reads 25 cells for each inner point.
    expect(calls).toBeLessThan(15 * points);
  });

  it.each([
    ["the fit parabola", { ...MLSEB_DEFAULTS, fit: "parabola" as const }],
    ["the first routes", { ...MLSEB_DEFAULTS, source: "routes" as const }],
  ])("gives a correct plan with %s", (_name, o) => {
    expect(checkPlan(clustered, mlsebPlan({ graph: clustered }, o))).toEqual([]);
  });

  commonTests("mlseb", MLSEB_DEFAULTS, mlsebPlan, [flows, parallel]);
});
