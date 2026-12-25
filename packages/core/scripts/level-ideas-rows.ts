/**
 * This module makes the rows of the record `level-ideas/1`: the first reads of seven ideas of the step `levels`.
 * `rows` has the level strategies `follow` and `medoid` with `most: 1` against `depths`. `holds`, `morphs` and `widths` have three helpers of a host.
 * It reads counts and lengths only, and no time. So each computer gives the same record. A screen in CI gives the verdict.
 *
 * The keep rules come from the idea records, and they are older than the read:
 *
 * - NAT-049 (`follow`, pass `down`): the link agreement (Z9) falls by 30% on `case-dense-groups`.
 * - EDA-049 (`follow`, pass `down`): Z9 falls by 20% on `mid-clustered`, and the time falls by 30%. This read has no time, so it gives the first part only.
 * - RULE-024 (`follow`, pass `cycle`): the levels agree better than levels that each search alone. The read takes Z9 and `apart` for Z10.
 * - EDA-014 (`medoid`, `most: 1`): Z9 falls by 10%, and no level breaks the rule `counts-sum` (Z1).
 * - WILD-014 (`holdLevel`): on a zoom path of 200 steps with 2% noise on `case-many-groups`, the changes of the level fall by 80%. The median item stays at 1/1.1 of its threshold or more (Z4).
 * - WILD-015 (`morphLine`): on `mid-clustered`, no point moves by `2u` or more between two frames at 1% of zoom apart. At one half of the blend, no line goes through a box that its two ends pass.
 * - NAT-013 (`strokeGaps`): with `shared-all` on `case-many-groups`, the area (M1) falls by 5%, and no stroke covers a box (M4).
 */
import { random } from "@mark1russell7/rigor-generators";
import { linkAgreement } from "../src/bench/measures/levels.ts";
import { boardUnit } from "../src/bench/measures/routes.ts";
import { checkProperties } from "../src/bench/properties.ts";
import { inputGraph, screenInputs, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { CASES, nestedGridBoard } from "../src/cases.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import { dist, polylineLength, segmentHitsBox, type Box, type Point } from "../src/geom.ts";
import { corridorPrice, followLevels } from "../src/levels/follow/index.ts";
import { linkKey, medoidLevels } from "../src/levels/medoid/index.ts";
import { depthLevels } from "../src/levels/depths/index.ts";
import type { Graph, Level } from "../src/model.ts";
import { morphLine, morphShare } from "../src/morph.ts";
import { holdLevel, itemSizes, PICK, pickLevel } from "../src/pick.ts";
import { openGaps } from "../src/room/index.ts";
import { strokeGaps, strokeLanes } from "../src/room/widths.ts";
import { resample as resampleRoute } from "../src/routers/physics.ts";
import { sectionsRouter } from "../src/routers/sections.ts";
import { sharedRouter } from "../src/routers/shared.ts";
import { segmentsOf } from "../src/segments.ts";
import { buildSections } from "../src/sections.ts";
import type { LevelInput } from "../src/strategies/model.ts";

/** The command that writes the record again. */
export const REGENERATE = "node packages/core/scripts/level-ideas.ts";

/** The arms of the read. The first one is the base. `follow kappa 0` is the control: the second search with no corridor. */
export const LEVEL_ARMS: Readonly<Record<string, (input: LevelInput) => Level[]>> = {
  depths: (input) => depthLevels(input),
  "follow kappa 0": (input) => followLevels(input, { kappa: 0 }),
  "follow down": (input) => followLevels(input, { pass: "down" }),
  "follow up": (input) => followLevels(input, { pass: "up" }),
  "follow cycle": (input) => followLevels(input, { pass: "cycle" }),
  "medoid most 1": (input) => medoidLevels(input, { most: 1 }),
  medoid: (input) => medoidLevels(input),
};

/** One row of the record: one arm on one board. */
export interface LevelRow {
  readonly board: string;
  readonly arm: string;
  /** The links of the levels with groups. */
  readonly links: number;
  /** The links that are not the links of `depths`. */
  readonly changed: number;
  /** The link agreement (Z9), or -1 when no link counts. */
  readonly z9: number;
  /** The links through a box (Z3). */
  readonly through: number;
  /** The length of the links (Z3). */
  readonly length: number;
  /** The mean share of a link that is outside the corridor of the link of its parents, or -1 when no link has one. */
  readonly apart: number;
  /** The breaks of the hard rules of the levels. */
  readonly breaks: number;
}

/** The record `level-ideas/1`. */
export interface LevelRecord {
  readonly schema: "level-ideas/1";
  readonly rows: readonly LevelRow[];
  readonly holds: readonly HoldRow[];
  readonly morphs: readonly MorphRow[];
  readonly widths: readonly WidthRow[];
}

/** One zoom path with one dead band (WILD-014). */
export interface HoldRow {
  readonly board: string;
  /** `whole` goes from the root level to the routes and back. `slow` goes from 20% below the threshold of level 1 to 20% above it and back. */
  readonly path: "whole" | "slow";
  readonly band: number;
  /** The changes of the level on the path. The path of the camera without noise needs `needed` of them. */
  readonly changes: number;
  readonly needed: number;
  /** The least size of the median item over its threshold, on the frames that show a level below the root. 1 or more is the rule of `pickLevel`. */
  readonly least: number;
}

/** The blend of the links of the nearest level with groups into the routes (WILD-015). */
export interface MorphRow {
  readonly board: string;
  /** The scale at the stop of the blend over the scale at its start. */
  readonly span: number;
  /** With `true`, the blend goes around the boxes. */
  readonly clear: boolean;
  /** The edges of the read. */
  readonly edges: number;
  /** The largest move of a point between two frames at 1% of zoom apart, in units of the board. */
  readonly jump: number;
  /** The edges whose blend at one half goes through a box that its two ends pass. */
  readonly through: number;
}

/** The room of the highways of a board with one width rule (NAT-013). */
export interface WidthRow {
  readonly board: string;
  /** The exponent of the width: 1 is one lane for each edge, and 3 is the law of Murray. */
  readonly exponent: number;
  /** The area of the board with open gaps over its area before (M1). */
  readonly area: number;
  /** The highways whose stroke covers a part of a box that the line of the highway does not go through, before the gaps open. */
  readonly covers: number;
}

const short = (v: number): number => Math.round(v * 10_000) / 10_000;

/** This function gives the boards of the read: the set `screen-v1` and the board of nested grids. */
export function levelBoards(): { readonly id: string; readonly graph: () => Graph }[] {
  const boards = screenInputs(SCREEN_SETS["screen-v1"]!).map((i) => ({ id: i.id, graph: (): Graph => inputGraph(i) }));
  return [...boards, { id: "nested-grid", graph: (): Graph => nestedGridBoard() }];
}

/** This function gives the mean share of the links that is outside the corridor of the links of their parents (12 units), or -1. */
export function apartOf(levels: readonly Level[]): number {
  let sum = 0;
  let n = 0;
  for (let i = 1; i < levels.length - 1; i++) {
    const parent = new Map(levels[i - 1]!.items.flatMap((p) => p.nodes.map((id) => [id, p.id] as const)));
    const up = new Map(levels[i]!.items.map((c) => [c.id, parent.get(c.nodes[0]!) ?? ""]));
    const ways = new Map(levels[i - 1]!.links.map((l) => [linkKey(l.source, l.target), l.points]));
    for (const l of levels[i]!.links) {
      const way = ways.get(linkKey(up.get(l.source)!, up.get(l.target)!));
      const length = polylineLength(l.points);
      if (!way || length === 0) continue;
      const price = corridorPrice([way], 1, 12);
      let cost = 0;
      for (let k = 1; k < l.points.length; k++) cost += price(l.points[k - 1]!, l.points[k]!);
      sum += cost / length - 1;
      n++;
    }
  }
  return n > 0 ? short(sum / n) : -1;
}

/** This function reads the rows of the boards for which `keep` gives `true`. */
export function levelRows(keep: (id: string) => boolean = () => true, log: (line: string) => void = () => {}): LevelRow[] {
  const router = sectionsRouter({ name: "sections" });
  const rows: LevelRow[] = [];
  for (const { id, graph: make } of levelBoards()) {
    if (!keep(id)) continue;
    const graph = make();
    const result = router.route(graph);
    const input: LevelInput = { graph, root: buildSections(graph.nodes), routes: result.routes };
    const base = depthLevels(input);
    const known = checkProperties(graph, { ...result, levels: base }, 1_000_000).length;
    for (const [arm, run] of Object.entries(LEVEL_ARMS)) {
      const levels = run(input);
      const links = levels.slice(0, -1).flatMap((l) => l.links);
      const old = base.slice(0, -1).flatMap((l) => l.links);
      rows.push({
        board: id,
        arm,
        links: links.length,
        changed: links.filter((l, i) => JSON.stringify(l.points) !== JSON.stringify(old[i]!.points)).length,
        z9: short(linkAgreement(graph, levels, result.routes, boardUnit(graph)) ?? -1),
        through: links.filter((l) => (l.through?.length ?? 0) > 0).length,
        length: Math.round(links.reduce((s, l) => s + polylineLength(l.points), 0)),
        apart: apartOf(levels),
        breaks: checkProperties(graph, { ...result, levels }, 1_000_000).length - known,
      });
      log(JSON.stringify(rows.at(-1)));
    }
  }
  return rows;
}

const board = (name: string): Graph => CASES.find((c) => c.name === name)?.make() ?? makeFixture(FIXTURES.find((f) => f.name === name)!);

/** This function reads the zoom paths of the dead band. The camera goes in and out in 200 steps, with 2% noise on each step. */
export function holdRows(names: readonly string[] = ["case-many-groups", "small-clustered", "nested-grid"]): HoldRow[] {
  return names.flatMap((name) => {
    const graph = name === "nested-grid" ? nestedGridBoard() : board(name);
    const sizes = itemSizes(sectionsRouter({ name: "sections" }).route(graph).levels ?? []);
    // The path starts where the root level shows, and it ends where the routes show.
    const [from, to] = [(0.5 * PICK.itemAt) / sizes[0]!, (1.2 * PICK.routesAt) / sizes[sizes.length - 1]!];
    const first = PICK.itemAt / sizes[1]!;
    const paths = { whole: [from, to], slow: [0.8 * first, 1.2 * first] } as const;
    const changes = (levels: readonly number[]): number => levels.reduce((n, l, i) => (i > 0 && l !== levels[i - 1] ? n + 1 : n), 0);
    return (["whole", "slow"] as const).flatMap((path) => [0, 0.02, 0.05, 0.1].map((band) => {
      const [a, b] = paths[path];
      const scales = Array.from({ length: 200 }, (_, k) => a * (b / a) ** (1 - Math.abs(1 - k / 100)));
      const needed = changes(scales.map((scale) => pickLevel(sizes, scale)));
      const rng = random(1);
      let level: number | undefined;
      let least = Infinity;
      const shown = scales.map((clean) => {
        const scale = clean * (1 + 0.02 * (2 * rng.next() - 1));
        level = holdLevel(sizes, scale, level, { band });
        if (level > 0) least = Math.min(least, level === sizes.length ? (sizes[level - 1]! * scale) / PICK.routesAt : (sizes[level]! * scale) / PICK.itemAt);
        return level;
      });
      return { board: name, path, band, changes: changes(shown), needed, least: short(least) };
    }));
  });
}

/** This function reads the blends of a board. Each edge between two items goes from its link to its route while the scale grows by `span`. */
export function morphRows(names: readonly string[] = ["case-many-groups", "small-clustered"], spans: readonly number[] = [2, 4]): MorphRow[] {
  return names.flatMap((name) => {
    const graph = board(name);
    const result = sectionsRouter({ name: "sections" }).route(graph);
    const level = depthLevels({ graph, root: buildSections(graph.nodes), routes: result.routes }).at(-2)!;
    const unit = boardUnit(graph);
    const itemOf = new Map(level.items.flatMap((item) => item.nodes.map((n) => [n, item.id] as const)));
    const links = new Map(level.links.map((l) => [linkKey(l.source, l.target), l.points]));
    const routeOf = new Map(result.routes.map((r) => [r.edge, r.points]));
    const pairs = graph.edges.flatMap((e) => {
      const [s, t] = [itemOf.get(e.source.node)!, itemOf.get(e.target.node)!];
      const [coarse, fine] = [links.get(linkKey(s, t)), routeOf.get(e.id)];
      if (!coarse || !fine || fine.length < 2) return [];
      // The boxes of the two items hold the ends of the link, so the blend can go over them.
      return [{ coarse, fine, boxes: graph.nodes.filter((n) => itemOf.get(n.id) !== s && itemOf.get(n.id) !== t).map((n) => n.box) }];
    });
    const hits = (p: readonly Point[], b: Box): boolean => p.some((q, i) => i > 0 && segmentHitsBox(p[i - 1]!, q, b));
    return spans.flatMap((span) =>
      [false, true].map((clear) => {
        const frames: number[] = [];
        for (let scale = 1; scale < span * 1.01; scale *= 1.01) frames.push(morphShare(scale, 1, span));
        let jump = 0;
        let through = 0;
        for (const { coarse, fine, boxes } of pairs) {
          const x0 = Math.min(...[...coarse, ...fine].map((p) => p.x));
          const x1 = Math.max(...[...coarse, ...fine].map((p) => p.x));
          const y0 = Math.min(...[...coarse, ...fine].map((p) => p.y));
          const y1 = Math.max(...[...coarse, ...fine].map((p) => p.y));
          const near = boxes.filter((b) => b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0 && !hits(coarse, b) && !hits(fine, b));
          const line = (t: number): Point[] => morphLine(coarse, fine, t, clear ? { clear: near } : {});
          const half = line(0.5);
          if (near.some((b) => hits(half, b))) through++;
          let before = evenly(line(0));
          for (const t of frames.slice(1)) {
            const next = evenly(line(t));
            for (let i = 0; i < next.length; i++) jump = Math.max(jump, dist(before[i]!, next[i]!));
            before = next;
          }
        }
        return { board: name, span, clear, edges: pairs.length, jump: short(jump / unit), through };
      }),
    );
  });
}

/** This function gives 33 points at even steps along a line. */
const evenly = (p: readonly Point[]): Point[] => resampleRoute(p, 32);

/** This function reads the room of the highways of `shared-all` with three width rules. */
export function widthRows(names: readonly string[] = ["case-many-groups", "case-dense-groups", "small-clustered"]): WidthRow[] {
  return names.flatMap((name) => {
    const graph = board(name);
    const result = sharedRouter({ name: "shared-all", rule: () => "all" }).route(graph);
    const { segments } = segmentsOf(result);
    const area = (boxes: readonly Box[]): number =>
      (Math.max(...boxes.map((b) => b.x + b.w)) - Math.min(...boxes.map((b) => b.x))) * (Math.max(...boxes.map((b) => b.y + b.h)) - Math.min(...boxes.map((b) => b.y)));
    const packed = area(graph.nodes.map((n) => n.box));
    return [1, 2, 3].map((exponent) => ({
      board: name,
      exponent,
      area: short(area(openGaps(graph.nodes, strokeGaps(graph.nodes, result, { exponent })).map((n) => n.box)) / packed),
      covers: segments.filter((g) => {
        const half = (4 * strokeLanes(g.count, exponent)) / 2;
        const wide = (b: Box): Box => ({ x: b.x - half, y: b.y - half, w: b.w + 2 * half, h: b.h + 2 * half });
        const on = (b: Box): boolean => g.points.some((q, i) => i > 0 && segmentHitsBox(g.points[i - 1]!, q, b));
        return g.count > 1 && graph.nodes.some((n) => !on(n.box) && on(wide(n.box)));
      }).length,
    }));
  });
}

/** This function makes the whole record. */
export function levelRecord(log?: (line: string) => void): LevelRecord {
  return { schema: "level-ideas/1", rows: levelRows(undefined, log), holds: holdRows(), morphs: [...morphRows(), ...morphRows(["mid-clustered"], [2])], widths: widthRows() };
}
