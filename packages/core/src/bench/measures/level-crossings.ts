import { freeSpace, holdsBox, type FreeSpace } from "../../free-space.ts";
import type { Level, LevelLink, Node } from "../../model.ts";
import { Obstacles } from "../../visibility.ts";
import { boxesOverlap } from "../links.ts";

/** One level link that goes through at least one box of an item of its level. */
export interface CrossedLink {
  readonly link: LevelLink;
  /** The items that the link goes through. The two end items do not count. An item whose box holds a whole end item does not count either, because each way goes through it. */
  readonly items: readonly string[];
  /** The count of the crossed items with one node. */
  readonly single: number;
  /** The count of the crossed items whose box overlaps a box of an end item. */
  readonly overlapEnd: number;
  /** The way between the end items: `ends-overlap` when their boxes overlap, `clear` when a free region touches both, else `none`. */
  readonly way: "ends-overlap" | "clear" | "none";
  /** This value is true when a free region of the nodes of the board touches a node of each end item. The value is undefined with no `board`. */
  readonly boardWay?: boolean;
}

/** This function tells if the box of `n` holds the whole box of one end, and `n` is no end. */
const isFrame = (n: Node, s: Node, t: Node): boolean => n !== s && n !== t && (holdsBox(n.box, s.box) || holdsBox(n.box, t.box));

/** The crossings of one level. */
export interface LevelCrossings {
  readonly links: number;
  /** The crossed links, in the order of the links of the level. */
  readonly crossed: readonly CrossedLink[];
  /** The count of crossed items of each link, in the order of the links of the level. */
  readonly perLink: readonly number[];
  /** The count of the pairs of items of the level whose boxes overlap. */
  readonly overlaps: number;
}

/**
 * This function measures the crossings of a level. It uses `Obstacles.through`, the test of the rule that a link stays out of the boxes.
 * Only a crossed link with the way `clear` is a link that the router could draw with no crossing.
 * With `board`, the function also tests the same way on the nodes of the board. So a way that only the boxes of the level close is visible.
 */
export function levelCrossings(level: Level, board?: readonly Node[]): LevelCrossings {
  const nodes: Node[] = level.items.map((i) => ({ id: i.id, box: i.box }));
  const count = new Map(level.items.map((i) => [i.id, i.nodes.length] as const));
  const byId = new Map(nodes.map((n) => [n.id, n] as const));
  const boxOf = new Map(board?.map((n) => [n.id, n.box] as const));
  const members = new Map(level.items.map((i) => [i.id, i.nodes] as const));
  let boardFree: FreeSpace | undefined;
  /** This function gives the labels of the free regions around the nodes of an end item. */
  const aroundItem = (id: string, free: FreeSpace): Set<number> => {
    const out = new Set<number>();
    for (const n of members.get(id) ?? []) {
      const box = boxOf.get(n);
      if (box) for (const l of free.around(box)) out.add(l);
    }
    return out;
  };
  let size = 0;
  for (const n of nodes) size += Math.max(n.box.w, n.box.h);
  const obstacles = new Obstacles(nodes, Math.max(180, (2 * size) / Math.max(1, nodes.length)));
  const spaces = new Map<string, FreeSpace>();
  /** This function gives the free space of the level without the frames of the two ends. The links with the same frames share it. */
  const spaceOf = (s: Node, t: Node): FreeSpace => {
    const frames = nodes.filter((n) => isFrame(n, s, t));
    const key = frames.map((n) => n.id).join("\n");
    let space = spaces.get(key);
    if (space === undefined) spaces.set(key, (space = freeSpace(nodes.filter((n) => !frames.includes(n)).map((n) => n.box))));
    return space;
  };
  const crossed: CrossedLink[] = [];
  const perLink = level.links.map((link) => {
    const s = byId.get(link.source);
    const t = byId.get(link.target);
    const hit = new Set<Node>();
    for (let i = 1; i < link.points.length; i++)
      obstacles.through(link.points[i - 1]!, link.points[i]!, (n) => {
        if (n !== s && n !== t && !(s && t && isFrame(n, s, t))) hit.add(n);
      });
    if (hit.size === 0) return 0;
    let single = 0;
    let overlapEnd = 0;
    for (const n of hit) {
      if (count.get(n.id) === 1) single++;
      if ((s && boxesOverlap(s.box, n.box)) || (t && boxesOverlap(t.box, n.box))) overlapEnd++;
    }
    let way: CrossedLink["way"] = "none";
    if (s && t) {
      if (boxesOverlap(s.box, t.box)) way = "ends-overlap";
      else {
        const near = spaceOf(s, t).around(s.box);
        for (const l of spaceOf(s, t).around(t.box)) if (near.has(l)) way = "clear";
      }
    }
    let boardWay: boolean | undefined;
    if (board) {
      boardFree ??= freeSpace(board.map((n) => n.box));
      const near = aroundItem(link.source, boardFree);
      boardWay = [...aroundItem(link.target, boardFree)].some((l) => near.has(l));
    }
    crossed.push({ link, items: [...hit].map((n) => n.id), single, overlapEnd, way, ...(boardWay === undefined ? {} : { boardWay }) });
    return hit.size;
  });
  let overlaps = 0;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (boxesOverlap(nodes[i]!.box, nodes[j]!.box)) overlaps++;
  return { links: level.links.length, crossed, perLink, overlaps };
}
