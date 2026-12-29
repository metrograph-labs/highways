/**
 * The group strategy `hub-springs` (RULE-056): the hubs of the sections stand where springs and repulsion balance.
 * One spring pulls a hub to the middle of its boxes. A second spring pulls it to the far ends of the edges that leave its section.
 * The hubs of one depth push each other apart.
 */
import { center, type Point } from "../../geom.ts";
import { Grid } from "../../grid.ts";
import type { Graph } from "../../model.ts";
import { allSections, buildSections, SECTION_DEFAULTS, type Section, type SectionOptions } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { SECTION_SCHEMA } from "../../strategies/schemas.ts";

/** The options of the group strategy `hub-springs`, next to the options of the tree of sections. */
export interface HubSpringOptions extends SectionOptions {
  /** The weight of the spring to the far ends of the edges that leave the section. The spring to its boxes has the weight 1. The default is 0.25. */
  readonly pull?: number;
  /** The distance at which two hubs with one ideal place come to rest, in mean box sizes. The value 0 turns the repulsion off. The default is 4. */
  readonly spacing?: number;
  /** The largest number of steps at each depth. The value 0 keeps each hub at the balance of its two springs. The default is 30. */
  readonly rounds?: number;
  /** The work limit: the largest number of moves of a hub at each depth. The default is 200,000. */
  readonly moves?: number;
}

/** The default options of the group strategy `hub-springs`. */
export const HUB_SPRING_DEFAULTS: Readonly<Required<HubSpringOptions>> = Object.freeze({ ...SECTION_DEFAULTS, pull: 0.25, spacing: 4, rounds: 30, moves: 200_000 });

/** The declarations of the options of the group strategy `hub-springs` (RULE-056). */
export const HUB_SPRING_SCHEMA: OptionSchema<Required<HubSpringOptions>> = {
  ...SECTION_SCHEMA,
  pull: { type: "number", min: 0, max: 2, step: 0.05, marks: [0, 0.25, 1], default: 0.25, describe: "The weight of the spring to the far ends of the edges that leave the section." },
  spacing: { type: "number", min: 0, max: 16, step: 0.5, marks: [0, 4, 8], default: 4, describe: "The distance at which two hubs with one ideal place come to rest, in mean box sizes." },
  rounds: { type: "integer", min: 0, max: 200, step: 10, marks: [0, 30, 100], default: 30, describe: "The largest number of steps at each depth." },
  moves: { type: "integer", min: 0, max: 10_000_000, step: 1000, marks: [100_000, 200_000], default: 200_000, describe: "The largest number of moves of a hub at each depth." },
};

/** The least distance in the repulsion, as a share of `spacing`. So two hubs at one place get a finite push. */
const NEAR = 1e-3;

/** The range of the repulsion, in `spacing`. The push at this distance is 1/16 of the push at `spacing`. */
const RANGE = 4;

/** The part of a cell that is between a hub and the end of the cell. A hub on the last line of a cell is in the next cell. */
const EDGE = 1e-6;

/** This function gives the mean of some points. The points first get the order of their places, so their order in the list does not change the sum. */
function meanOf(points: Point[]): Point {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/**
 * This function moves some points from their ideal places `want` until the springs and the repulsion balance.
 * A spring of the weight 1 pulls each point to its ideal place.
 * Two points push each other with the force `q / d^2` at the distance `d`. The value of `q` is `spacing^3 / 2`.
 * Thus two points with one ideal place rest at `spacing` apart.
 *
 * Each step divides the force on a point by the curvature of the energy at that point (a Jacobi step). A step is at most `spacing / 2` long.
 * All the points move together, and `keep` then puts each point back in its region.
 */
export function pushApart(want: readonly Point[], spacing: number, rounds: number, keep: (p: Point, i: number) => Point = (p) => p): Point[] {
  let at = want.map(keep);
  if (!(spacing > 0) || at.length < 2) return at;
  const q = (spacing * spacing * spacing) / 2;
  const most = spacing / 2;
  const range = RANGE * spacing;
  for (let r = 0; r < rounds; r++) {
    const grid = new Grid<number>(range);
    at.forEach((p, i) => {
      grid.add(i, { x: p.x, y: p.y, w: 0, h: 0 });
    });
    at = at.map((p, i) => {
      let fx = want[i]!.x - p.x;
      let fy = want[i]!.y - p.y;
      let curve = 1;
      const near: number[] = [];
      grid.query({ x: p.x - range, y: p.y - range, w: 2 * range, h: 2 * range }, (j) => {
        if (j !== i) near.push(j);
      });
      near.sort((a, b) => a - b);
      for (const j of near) {
        const o = at[j]!;
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const real = Math.sqrt(dx * dx + dy * dy);
        if (real >= range) continue;
        const d = Math.max(real, NEAR * spacing);
        // Two points at one place go apart along the x axis, in the order of their indices.
        const ux = real > 0 ? dx / real : i < j ? -1 : 1;
        const uy = real > 0 ? dy / real : 0;
        const push = q / (d * d);
        fx += push * ux;
        fy += push * uy;
        curve += (2 * push) / d;
      }
      const mx = fx / curve;
      const my = fy / curve;
      const m = Math.sqrt(mx * mx + my * my);
      const k = m > most ? most / m : 1;
      return keep({ x: p.x + k * mx, y: p.y + k * my }, i);
    });
  }
  return at;
}

/**
 * This function gives the tree of sections of `quadtree`, with a hub for each section of two nodes or more (RULE-056).
 * The ideal place of a hub is the balance of its two springs. One spring goes to the mean of the centers of its boxes.
 * The other spring goes to the mean of the far ends of the edges that leave the section.
 * The hubs of one depth then push each other apart (`pushApart`). A hub stays in the cell of its section.
 * The order of the edges does not change the result.
 */
export function hubSpringGroups(graph: Graph, options: HubSpringOptions = {}): Section {
  const o = { ...HUB_SPRING_DEFAULTS, ...options };
  const root = buildSections(graph.nodes, o);
  const pull = Math.max(0, o.pull);
  const centers = graph.nodes.map((n) => center(n.box));
  const parent = new Map<Section, Section>();
  const leafOf: Section[] = [];
  const byDepth: Section[][] = [];
  for (const s of allSections(root)) {
    for (const c of s.children) parent.set(c, s);
    if (s.children.length === 0) for (const i of s.nodes) leafOf[i] = s;
    if (s.nodes.length >= 2) (byDepth[s.depth] ??= []).push(s);
  }
  // The far ends of the edges that leave each section.
  const far = new Map<Section, Point[]>();
  const leaves = (s: Section, end: Point): void => {
    const list = far.get(s);
    if (list) list.push(end);
    else far.set(s, [end]);
  };
  if (pull > 0) {
    const indexOf = new Map(graph.nodes.map((n, i) => [n.id, i] as const));
    for (const e of graph.edges) {
      const a = indexOf.get(e.source.node);
      const b = indexOf.get(e.target.node);
      if (a === undefined || b === undefined) continue;
      const above = new Set<Section>();
      for (let s: Section | undefined = leafOf[b]; s; s = parent.get(s)) above.add(s);
      let s: Section | undefined = leafOf[a];
      for (; s && !above.has(s); s = parent.get(s)) leaves(s, centers[b]!);
      const common = s;
      for (let t: Section | undefined = leafOf[b]; t && t !== common; t = parent.get(t)) leaves(t, centers[a]!);
    }
  }
  const size = graph.nodes.reduce((sum, n) => sum + (n.box.w + n.box.h) / 2, 0) / Math.max(1, graph.nodes.length);
  const hubs = new Map<Section, Point>();
  for (const sections of byDepth) {
    if (sections === undefined) continue;
    const want = sections.map((s) => {
      const m = meanOf(s.nodes.map((i) => centers[i]!));
      const ends = far.get(s);
      if (!ends) return m;
      const f = meanOf(ends);
      return { x: (m.x + pull * f.x) / (1 + pull), y: (m.y + pull * f.y) / (1 + pull) };
    });
    const keep = (p: Point, i: number): Point => {
      const { x, y, w, h } = sections[i]!.cell;
      return { x: Math.max(x, Math.min(x + w * (1 - EDGE), p.x)), y: Math.max(y, Math.min(y + h * (1 - EDGE), p.y)) };
    };
    const rounds = Math.min(Math.max(0, Math.floor(o.rounds)), Math.floor(Math.max(0, o.moves) / sections.length));
    pushApart(want, Math.max(0, o.spacing) * size, rounds, keep).forEach((p, i) => hubs.set(sections[i]!, p));
  }
  const place = (s: Section): Section => {
    const hub = hubs.get(s);
    return { ...s, children: s.children.map(place), ...(hub ? { hub } : {}) };
  };
  return place(root);
}
