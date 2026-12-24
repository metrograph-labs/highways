import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it, vi } from "vitest";
import type { Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import { commonTests, flows, parallel } from "../fixtures.test-util.ts";
import { checkPlan } from "../model.ts";
import { linePoint, type SnapLine } from "../snap.ts";
import { edgePlugs } from "../stretches.ts";
import { HOUGH_DEFAULTS, houghLines, houghPeaks, houghPlan } from "./index.ts";

describe("the highway strategy hough (HWY-024)", () => {
  it("gives the strongest peak at the angle and the offset of the lines", () => {
    const lines = [90, 100, 110].map((y) => ({ theta: 0, mid: { x: 300, y }, len: 400 }));
    const top = houghPeaks(lines, HOUGH_DEFAULTS)[0]!;
    expect(top.theta).toBeCloseTo(0, 9);
    expect(Math.abs(top.rho - 100)).toBeLessThanOrEqual(HOUGH_DEFAULTS.dRho / 4);
    expect(houghPeaks(lines, { ...HOUGH_DEFAULTS, orthogonal: true })[0]!.theta).toBeCloseTo(0, 9);
  });

  it("gives one corridor for the near parallel edges, and a highway on it", () => {
    const lines = houghLines({ graph: parallel }, HOUGH_DEFAULTS);
    expect(lines.length).toBe(1);
    expect(lines[0]!.members.map((m) => m.edge).sort()).toEqual(["e0", "e1", "e2"]);
    const plan = houghPlan({ graph: parallel }, HOUGH_DEFAULTS);
    expect(checkPlan(parallel, plan)).toEqual([]);
    expect(plan.highways.length).toBe(1);
    expect(houghLines({ graph: parallel }, { ...HOUGH_DEFAULTS, minVotes: 4 })).toEqual([]);
  });

  // One column of boxes with long edges: each peak has many edges, and most of them share no span.
  const column = (n: number, edges: number, seed: number): Graph => {
    const next = mulberry32(seed);
    const at = (): number => Math.floor(next() * n);
    return {
      nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, box: { x: 4 * next(), y: 34 * i, w: 60, h: 20 } })),
      edges: Array.from({ length: edges }, (_, i) => ({ id: `e${i}`, source: { node: `n${at()}` }, target: { node: `n${at()}` } })).filter((e) => e.source.node !== e.target.node),
    };
  };

  /** The members of a corridor as the text of HWY-024 states them: each step tries the span without each member. */
  function slowLines(graph: Graph, o: typeof HOUGH_DEFAULTS): SnapLine[] {
    const lines = edgePlugs(graph).map(({ edge, ps, pt }) => {
      const [s, t] = [ps.point, pt.point];
      return { edge: edge.id, s, t, mid: { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 }, len: Math.sqrt((s.x - t.x) * (s.x - t.x) + (s.y - t.y) * (s.y - t.y)), theta: ((Math.atan2(t.y - s.y, t.x - s.x) % Math.PI) + Math.PI) % Math.PI };
    }).filter((l) => l.len > 1e-9);
    const taken = new Set<string>();
    const out: SnapLine[] = [];
    houghPeaks(lines, o).forEach((p, pi) => {
      const place = (q: Point): number => q.x * Math.cos(p.theta) + q.y * Math.sin(p.theta);
      const span = (list: typeof lines): [number, number] => [Math.max(...list.map((l) => Math.min(place(l.s), place(l.t)))), Math.min(...list.map((l) => Math.max(place(l.s), place(l.t))))];
      const turn = (a: number, b: number): number => Math.min(Math.abs(a - b) % Math.PI, Math.PI - (Math.abs(a - b) % Math.PI));
      let members = lines.filter((l) => !taken.has(l.edge) && turn(l.theta, p.theta) <= (o.dTheta * Math.PI) / 180 && Math.abs(-l.mid.x * Math.sin(p.theta) + l.mid.y * Math.cos(p.theta) - p.rho) <= o.dRho);
      while (members.length >= o.minVotes && span(members)[1] - span(members)[0] < 20) {
        const gains = members.map((_, i) => span(members.filter((__, j) => j !== i))).map(([lo, hi]) => hi - lo);
        const best = gains.indexOf(Math.max(...gains));
        members = members.filter((_, i) => i !== best);
      }
      if (members.length < o.minVotes) return;
      for (const l of members) taken.add(l.edge);
      const [a, b] = span(members).map((v) => linePoint(p.theta, p.rho, v)) as [Point, Point];
      out.push({ key: `p${pi}`, a, b, members: members.map((l) => (place(l.s) <= place(l.t) ? { edge: l.edge, from: a, to: b, at: 0 } : { edge: l.edge, from: b, to: a, at: 0 })) });
    });
    return out;
  }

  it("gives the corridors of the slow rule, which tries the span without each member", () => {
    let corridors = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const graph = column(30, 70, seed);
      const want = slowLines(graph, HOUGH_DEFAULTS);
      corridors += want.length;
      expect(houghLines({ graph }, HOUGH_DEFAULTS)).toEqual(want);
    }
    expect(corridors).toBeGreaterThan(5);
  });

  it("projects each edge one time for each peak, not one time for each member that can leave (ROUTER-BUDGET)", () => {
    const graph = column(60, 150, 5);
    const lines = edgePlugs(graph).map(({ ps, pt }) => ({ theta: Math.atan2(pt.point.y - ps.point.y, pt.point.x - ps.point.x), mid: ps.point, len: 1 }));
    const cos = vi.spyOn(Math, "cos");
    houghLines({ graph }, HOUGH_DEFAULTS);
    const all = cos.mock.calls.length;
    cos.mockClear();
    const peaks = houghPeaks(lines, HOUGH_DEFAULTS).length;
    const votes = cos.mock.calls.length;
    cos.mockRestore();
    // The votes, one projection for each peak, and the two ends of each corridor.
    expect(all).toBeLessThan(2 * votes + 10 * peaks);
  });

  commonTests("hough", HOUGH_DEFAULTS, houghPlan, [flows, parallel]);
});
