/**
 * The grouping rule `lines` (WILD-008): the nodes go along a Hilbert curve, and the curve breaks into groups. Knuth and Plass break a paragraph into lines in the same way.
 */
import { center, type Point } from "../../geom.ts";
import { hilbertRank } from "../../highways/global-order/index.ts";
import { edgeEnds } from "../../levels/opens.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { nodeBounds } from "../kd/index.ts";

/** The options of the grouping rule `lines`. */
export interface LineGroupOptions {
  /** The target count of the nodes of a leaf. A leaf has from half of it to two times it. The default is 8. */
  readonly size: number;
  /** The target count of the children of a section above the leaves. The default is 4. */
  readonly fanout: number;
  /** The weight of the badness of a size against one cut edge. The default is 1. */
  readonly badness: number;
}

/** The default options of the grouping rule `lines`. */
export const LINE_GROUP_DEFAULTS: Readonly<LineGroupOptions> = Object.freeze({ size: 8, fanout: 4, badness: 1 });

/** The declarations of the options of the grouping rule `lines` (WILD-008). */
export const LINE_GROUP_SCHEMA: OptionSchema<LineGroupOptions> = {
  size: { type: "integer", min: 4, max: 64, step: 1, marks: [4, 8, 16, 32], default: 8, describe: "The target count of the nodes of a leaf. A leaf has from half of it to two times it." },
  fanout: { type: "integer", min: 3, max: 8, step: 1, default: 4, describe: "The target count of the children of a section above the leaves." },
  badness: { type: "number", min: 0.1, max: 10, step: 0.1, marks: [0.1, 1, 10], default: 1, describe: "The weight of the badness of a size against one cut edge." },
};

const GRID = 65535;

/** This function gives the order of the points along a Hilbert curve on their bounding square. A tie keeps the order of the list. */
export function curveOrder(points: readonly Point[]): number[] {
  let x0 = Infinity;
  let y0 = Infinity;
  let span = 0;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
  }
  for (const p of points) span = Math.max(span, p.x - x0, p.y - y0);
  const f = GRID / Math.max(1e-9, span);
  const rank = points.map((p) => hilbertRank((p.x - x0) * f, (p.y - y0) * f));
  return points.map((_, i) => i).sort((a, b) => rank[a]! - rank[b]! || a - b);
}

/**
 * This function breaks a row of `count` units into groups, and gives the start of each group. Each edge joins two places of the row.
 * It has the least sum of the edges that leave each group and of `badness * ((size - target) / target)^2`. An edge between two groups counts two times.
 * A group has from half of the target to two times the target. A row that is too short for one such group is one group.
 */
export function breakLines(count: number, edges: readonly (readonly [number, number])[], target: number, badness: number): number[] {
  if (count === 0) return [];
  const least = Math.max(1, Math.ceil(target / 2));
  const most = Math.max(least, 2 * target);
  if (count <= least) return [0];
  const later: number[][] = Array.from({ length: count }, () => []);
  const degree = new Array<number>(count).fill(0);
  for (const [a, b] of edges) {
    if (a === b) continue;
    later[Math.min(a, b)]!.push(Math.max(a, b));
    degree[a]!++;
    degree[b]!++;
  }
  const cost = new Array<number>(count + 1).fill(Infinity);
  const from = new Array<number>(count + 1).fill(0);
  cost[0] = 0;
  for (let j = least; j <= count; j++) {
    let out = 0;
    for (let i = j - 1; i >= Math.max(0, j - most); i--) {
      out += degree[i]!;
      for (const to of later[i]!) if (to < j) out -= 2;
      if (j - i < least) continue;
      const c = cost[i]! + out + badness * ((j - i - target) / target) ** 2;
      if (c < cost[j]!) {
        cost[j] = c;
        from[j] = i;
      }
    }
  }
  const starts: number[] = [];
  for (let j = count; j > 0; j = from[j]!) starts.push(from[j]!);
  return starts.reverse();
}

/** This interface is one group of a row, before the tree has its depths. */
interface Group {
  readonly from: number;
  readonly to: number;
  readonly children: readonly Group[];
}

/**
 * This function gives the tree of sections of the grouping rule `lines`. It breaks the row of the nodes into leaves with `breakLines`.
 * Then it breaks the row of the groups again, until one section holds at most two times `fanout` groups. So the breaks of a far level are breaks of each nearer level.
 * The cell of a section is the bounding box of its nodes. Two cells can overlap, because a stretch of the curve is not a box.
 */
export function lineGroups(graph: Graph, options: Partial<LineGroupOptions> = {}): Section {
  const o = { ...LINE_GROUP_DEFAULTS, ...options };
  const { nodes } = graph;
  const order = curveOrder(nodes.map((n) => center(n.box)));
  const place = new Array<number>(nodes.length);
  order.forEach((i, k) => (place[i] = k));
  const ends = edgeEnds(graph).map(([a, b]): [number, number] => [place[a]!, place[b]!]);
  const section = (g: Group, id: string, depth: number): Section => {
    const list = order.slice(g.from, g.to).sort((a, b) => a - b);
    return {
      id,
      depth,
      cell: nodeBounds(list.map((i) => nodes[i]!)),
      nodes: list,
      children: g.children.map((c, k) => section(c, id + k.toString(36), depth + 1)),
    };
  };
  let row: Group[] = order.map((_, k) => ({ from: k, to: k + 1, children: [] }));
  if (nodes.length > o.size) {
    for (let target = o.size, leaf = true; leaf || row.length > 2 * o.fanout; target = o.fanout, leaf = false) {
      const unit = new Array<number>(nodes.length);
      row.forEach((g, k) => unit.fill(k, g.from, g.to));
      const starts = breakLines(
        row.length,
        ends.map(([a, b]) => [unit[a]!, unit[b]!]),
        target,
        o.badness,
      );
      row = starts.map((s, k) => {
        const part = row.slice(s, starts[k + 1] ?? row.length);
        return { from: part[0]!.from, to: part[part.length - 1]!.to, children: leaf ? [] : part };
      });
    }
  }
  const one = nodes.length <= o.size || row.length === 1;
  return section({ from: 0, to: nodes.length, children: one ? [] : row }, "s", 0);
}
