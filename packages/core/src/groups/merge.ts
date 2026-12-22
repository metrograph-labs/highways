import type { Box } from "../geom.ts";
import type { Node } from "../model.ts";
import type { Section } from "../sections.ts";

/** This function gives the bounding box of the boxes of the nodes of the list. An empty list gives a box of size 0. */
export function listBounds(nodes: readonly Node[], list: readonly number[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const i of list) {
    const b = nodes[i]!.box;
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return list.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
}

/**
 * This function makes a tree of sections from nested partitions of the nodes, for a rule that merges groups from the bottom up.
 * The list `levels` goes from the coarsest partition to the finest. Each partition gives the number of the group of each node, and each group is a part of one group of the partition before it.
 *
 * The groups of `levels[d]` are the sections of the depth `d + 1`. A group of one node is a leaf at once.
 * A group that does not split at a level gives one child, so each partition stays one zoom level.
 * The id of a child is the id of its parent, a dot and its number in the order of the first nodes. The cell of a section is the bounding box of its nodes.
 */
export function mergedSections(nodes: readonly Node[], levels: readonly ArrayLike<number>[]): Section {
  const make = (id: string, depth: number, list: readonly number[]): Section => {
    const level = list.length > 1 ? levels[depth] : undefined;
    const parts = new Map<number, number[]>();
    if (level)
      for (const i of list) {
        const part = parts.get(level[i]!);
        if (part) part.push(i);
        else parts.set(level[i]!, [i]);
      }
    return { id, depth, cell: listBounds(nodes, list), nodes: list, children: [...parts.values()].map((part, k) => make(`${id}.${k}`, depth + 1, part)) };
  };
  return make(
    "s",
    0,
    nodes.map((_, i) => i),
  );
}
