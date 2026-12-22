import { dist, type Point } from "../geom.ts";
import type { SourceFan } from "./fan-plan.ts";

/**
 * The tree of one fan. The point 0 is the root, and `parent` gives the point before each point on the way from the root.
 * The parent of the root is -1. The list `leaf` gives the point of each goal, in the order of the goals.
 */
export interface FanTree {
  readonly points: readonly Point[];
  readonly parent: readonly number[];
  readonly leaf: readonly number[];
}

/** This function gives the points of a tree in an order where each point comes after its parent. */
function downOrder(parent: readonly number[]): number[] {
  const children: number[][] = parent.map(() => []);
  parent.forEach((p, i) => {
    if (p >= 0) children[p]!.push(i);
  });
  const order = [0];
  for (let k = 0; k < order.length; k++) order.push(...children[order[k]!]!);
  return order;
}

/** This function gives the load of each point: the number of goals whose path uses the link from the parent of the point. */
export function loadsOf(tree: FanTree): number[] {
  const load = tree.points.map(() => 0);
  for (const l of tree.leaf) load[l] = load[l]! + 1;
  const order = downOrder(tree.parent);
  for (let k = order.length - 1; k > 0; k--) {
    const p = tree.parent[order[k]!]!;
    load[p] = load[p]! + load[order[k]!]!;
  }
  return load;
}

/**
 * This function gives the cost of a tree after Gilbert (1967) and Xia (2003): the sum of `load^alpha × length` over its links.
 * With `alpha` 1, sharing gains nothing. With `alpha` 0, the cost is the length of the tree.
 */
export function branchCost(tree: FanTree, alpha: number): number {
  const load = loadsOf(tree);
  let cost = 0;
  tree.parent.forEach((p, i) => {
    if (p >= 0 && load[i]! > 0) cost += load[i]! ** alpha * dist(tree.points[i]!, tree.points[p]!);
  });
  return cost;
}

/**
 * This function gives the point with the least sum of the weighted distances to `points`, with the steps of Weiszfeld.
 * At this point, the pulls of the links are in balance. One of `points` is the answer when its weight is as large as the pull of the others.
 * The steps come near such an answer very slowly, so the function tests each of `points` first.
 */
export function junctionPoint(points: readonly Point[], weights: readonly number[], steps = 50): Point {
  for (const p of points) {
    let x = 0;
    let y = 0;
    let own = 0;
    points.forEach((q, j) => {
      const d = dist(p, q);
      if (d < 1e-9) own += weights[j]!;
      else {
        x += (weights[j]! * (q.x - p.x)) / d;
        y += (weights[j]! * (q.y - p.y)) / d;
      }
    });
    if (Math.sqrt(x * x + y * y) <= own + 1e-9) return p;
  }
  const total = weights.reduce((s, w) => s + w, 0);
  let at = { x: points.reduce((s, q, j) => s + weights[j]! * q.x, 0) / total, y: points.reduce((s, q, j) => s + weights[j]! * q.y, 0) / total };
  for (let k = 0; k < steps; k++) {
    let x = 0;
    let y = 0;
    let sum = 0;
    points.forEach((q, j) => {
      const w = weights[j]! / Math.max(1e-9, dist(at, q));
      x += w * q.x;
      y += w * q.y;
      sum += w;
    });
    const next = { x: x / sum, y: y / sum };
    const moved = dist(next, at);
    at = next;
    if (moved < 1e-6) break;
  }
  return at;
}

/**
 * This function moves each junction of a tree to the point where its pulls balance, pass by pass. The root and the goals do not move.
 * No move raises the cost of the tree. The passes stop when no junction moves by 0.01 or more.
 */
export function balanceJunctions(tree: FanTree, alpha: number, passes = 10): FanTree {
  const load = loadsOf(tree);
  const points = [...tree.points];
  const fixed = new Set([0, ...tree.leaf]);
  const children: number[][] = points.map(() => []);
  tree.parent.forEach((p, i) => {
    if (p >= 0) children[p]!.push(i);
  });
  for (let pass = 0; pass < passes; pass++) {
    let most = 0;
    points.forEach((from, i) => {
      if (fixed.has(i) || children[i]!.length === 0) return;
      const near = [tree.parent[i]!, ...children[i]!];
      const weights = [load[i]! ** alpha, ...children[i]!.map((c) => load[c]! ** alpha)];
      const to = junctionPoint(near.map((j) => points[j]!), weights);
      const costAt = (p: Point): number => near.reduce((s, j, k) => s + weights[k]! * dist(p, points[j]!), 0);
      if (costAt(to) >= costAt(from)) return;
      points[i] = to;
      most = Math.max(most, dist(from, to));
    });
    if (most < 0.01) break;
  }
  return { points, parent: tree.parent, leaf: tree.leaf };
}

/**
 * This function gives the path from the root to each goal of a fan along its tree, around the boxes.
 * A junction in a box leaves the tree, and so does a junction with one link down. Its links then go to its parent.
 * A link in clear view is a straight line. Each other link is a way through the corner graph, and a goal with no way gives `undefined`.
 */
export function treePaths(fan: SourceFan, tree: FanTree): (Point[] | undefined)[] {
  const { corners, obstacles, margin } = fan.finder;
  const down = tree.points.map(() => 0);
  for (const p of tree.parent) if (p >= 0) down[p] = down[p]! + 1;
  const keep = new Set([0, ...tree.leaf]);
  tree.points.forEach((p, i) => {
    if (down[i]! > 1 && !obstacles.inside(p, margin / 2)) keep.add(i);
  });
  const paths: (Point[] | undefined)[] = tree.points.map(() => undefined);
  paths[0] = [fan.root];
  for (const i of downOrder(tree.parent).slice(1)) {
    if (!keep.has(i)) continue;
    let up = tree.parent[i]!;
    while (!keep.has(up)) up = tree.parent[up]!;
    const before = paths[up];
    if (!before) continue;
    const a = tree.points[up]!;
    const b = tree.points[i]!;
    if (dist(a, b) <= 1e-9) paths[i] = before;
    else if (obstacles.clearPath([a, b], margin / 2)) paths[i] = [...before, b];
    else {
      const way = corners.path(a, b);
      if (way) paths[i] = [...before, ...corners.pull(way).slice(1)];
    }
  }
  return tree.leaf.map((l) => paths[l]);
}
