import { holdsBox } from "../../free-space.ts";
import type { Box } from "../../geom.ts";
import { levelLinks, type ItemPair, type LevelLinkOptions } from "../../levels.ts";
import type { Level, LevelLink, Route } from "../../model.ts";
import { levelCut, treeDepth, type LevelCut } from "../../sections.ts";
import type { LevelInput } from "../../strategies/model.ts";

/** The options of the level strategy `depths`: the limits of the level links, and the depths that get a level with groups. */
export interface DepthLevelOptions extends Omit<LevelLinkOptions, "smooth" | "linkCost"> {
  /**
   * The depths of the tree that get a zoom level with groups. The last level, with each node alone, always comes after them.
   * The default is each depth, from 0 to the depth of the deepest section.
   */
  readonly levels?: readonly number[];
}

/**
 * This function gives the zoom levels of the level strategy `depths`.
 * It gives one level for each depth of the tree, and a last level with each node alone.
 * It is the default of the router `sections`. With the option `levels`, only those depths get a level with groups.
 * At depth d, a section of depth d is one item. A link joins two items and counts the edges between them.
 * In a level with groups, a link goes around the boxes of the other items (`levelLinks`).
 * In the last level, the points of a link are the route of its first edge.
 */
export function depthLevels(input: LevelInput, options: DepthLevelOptions = {}): Level[] {
  const { graph, root } = input;
  const levels: Level[] = [];
  const deepest = treeDepth(root);
  const shown = options.levels && new Set(options.levels);
  for (let d = 0; d <= deepest + 1; d++) {
    if (shown && d <= deepest && !shown.has(d)) continue;
    levels.push(levelOfCut(input, levelCut(graph.nodes, root, d), d, d > deepest, options));
  }
  return levels;
}

/**
 * This function gives the zoom level of a cut of the tree. A link joins two items and counts the edges between them.
 * A link goes around the boxes of the other items (`levelLinks`). In the last level, the points of a link are the route of its first edge.
 */
export function levelOfCut(input: LevelInput, { items, owner }: LevelCut, depth: number, last: boolean, options: Omit<LevelLinkOptions, "smooth"> = {}): Level {
  const { graph } = input;
  const indexOfNode = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const links = new Map<string, { source: string; target: string; count: number; edge: string }>();
  for (const e of graph.edges) {
    const iu = indexOfNode.get(e.source.node);
    const iv = indexOfNode.get(e.target.node);
    if (iu === undefined || iv === undefined) continue;
    const a = owner[iu]!;
    const b = owner[iv]!;
    if (a === b) continue;
    const ida = items[a]!.id;
    const idb = items[b]!.id;
    const key = `${ida}\u0000${idb}`;
    const link = links.get(key);
    if (link) {
      link.count++;
      continue;
    }
    links.set(key, { source: ida, target: idb, count: 1, edge: e.id });
  }
  if (!last) {
    const pairs: ItemPair[] = [...links.values()].map(({ source, target, count }) => ({ source, target, count }));
    return { depth, items, links: levelLinks(items, pairs, options) };
  }
  const boxOf = new Map(items.map((i) => [i.id, i.box] as const));
  const routeOf = new Map<string, Route>(input.routes.map((r) => [r.edge, r]));
  return { depth, items, links: [...links.values()].map(({ edge, ...l }) => lastLink(l, routeOf.get(edge), boxOf)) };
}

/**
 * This function gives a link of the last level. The link has the points of the route of its first edge, and the boxes of that route.
 * The field `through` of a route also names the frames of the two ends. The field of a link does not, so the frames go out of the list.
 */
function lastLink(link: Omit<LevelLink, "points" | "through">, route: Route | undefined, boxOf: ReadonlyMap<string, Box>): LevelLink {
  const points = route?.points ?? [];
  if (route?.through === undefined) return { ...link, points };
  const [s, t] = [boxOf.get(link.source)!, boxOf.get(link.target)!];
  const through = route.through.filter((id) => {
    const box = boxOf.get(id);
    return box !== undefined && !holdsBox(box, s) && !holdsBox(box, t);
  });
  return { ...link, points, ...(through.length === 0 ? {} : { through }) };
}
