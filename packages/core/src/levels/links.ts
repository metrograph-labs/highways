/**
 * A change of the links of the zoom levels with a method for routes. The level strategies `repel`, `nudge` and `divided` share this code.
 */
import { curveSpace } from "../curves/space.ts";
import type { Point } from "../geom.ts";
import type { Graph, Level, LevelLink, Route } from "../model.ts";
import { markMoved } from "../through.ts";

/** The links of one level as a graph and its routes. The items are the nodes, and the edge of a route is the index of its link. */
export interface LinkBoard {
  readonly graph: Graph;
  readonly routes: readonly Route[];
  /** This function tells if the way `points` goes through no item that the way `own` does not go through. */
  readonly clear: (points: readonly Point[], own: readonly Point[]) => boolean;
}

/**
 * This function gives the levels with the links that `move` gives. The last level shows the routes, so it does not change.
 * The links go to `move` in the order of their items, so the order of the edges does not change the result.
 * A link that then goes through one more item keeps its own way. The two ends of a link stay, because each `move` keeps the ends of its routes.
 */
export function moveLinks(levels: readonly Level[], move: (board: LinkBoard) => readonly Route[]): Level[] {
  return levels.map((level, i) => {
    if (i === levels.length - 1 || level.links.length === 0) return level;
    const { items, links } = level;
    const key = (l: LevelLink): string => JSON.stringify([l.source, l.target]);
    const order = links.map((_, k) => k).sort((a, b) => (key(links[a]!) < key(links[b]!) ? -1 : 1));
    const graph: Graph = {
      nodes: items.map((item) => ({ id: item.id, box: item.box })),
      edges: order.map((k) => ({ id: String(k), source: { node: links[k]!.source }, target: { node: links[k]!.target } })),
    };
    const space = curveSpace(items.map((item) => item.box));
    const clear = (points: readonly Point[], own: readonly Point[]): boolean => !space.addsHit(points, own);
    const moved = new Map(move({ graph, clear, routes: order.map((k) => ({ edge: String(k), points: links[k]!.points })) }).map((r) => [r.edge, r.points] as const));
    const next = links.map((l, k) => {
      const points = moved.get(String(k));
      if (!points || points.length < 2 || !clear(points, l.points)) return l;
      const same = points.length === l.points.length && points.every((p, j) => p.x === l.points[j]!.x && p.y === l.points[j]!.y);
      return same ? l : { ...l, points };
    });
    return { ...level, links: markMoved(items, links, next) };
  });
}
