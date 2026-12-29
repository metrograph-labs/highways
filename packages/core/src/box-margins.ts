import { grow, marginSides, type Margin, type Sides } from "@mark1russell7/layout-contract";
import { TOLERANCE } from "./bench/properties.ts";
import { dist, inflate, segmentHitsBox, type Box, type Point } from "./geom.ts";
import { Grid, gridCell, NODE_CELL } from "./grid.ts";
import { fixedPortPoint, nodeIndex, resolvePorts, type Bundle, type Edge, type End, type Graph, type Level, type Node, type Port, type Result, type Route, type Router, type RouterSession, type SharedRun, type Side } from "./model.ts";
import { nearestSide, SIDE_NORMAL } from "./plugs.ts";
import { DISPOSED, plainSession, routerSession, sameNodes } from "./session.ts";
import { markBoard, markMoved, markRoute } from "./through.ts";
import { Obstacles } from "./visibility.ts";

/** The side of a margin for each side of a box. */
const MARGIN_SIDE = { north: "top", east: "right", south: "bottom", west: "left" } as const;

/** The two points are the same place. */
const SAME = 1e-6;

/** This function gives the least room that the rings of two near boxes leave between them, when the gap of the boxes is `gap`. */
const laneOf = (gap: number): number => Math.min(gap, Math.max(1, gap / 10));

/**
 * The forms of the rings of one graph.
 * - `size`: `whole` keeps the rings, `tight` shrinks the rings of two near boxes until a lane fits between them, and `none` has no ring.
 * - `flatFrames`: a frame has no ring, so its inner routes keep to the room of the box of the frame.
 */
interface RingForm {
  readonly size: "whole" | "tight" | "none";
  readonly flatFrames: boolean;
}

/** This function throws a `RangeError` when a margin or an orbit of a node is wrong. Each side is a finite number of 0 or more. */
export function checkSides(node: Node, field: "margin" | "orbit"): void {
  const value = node[field];
  const sides: unknown = value === null ? undefined : marginSides(value);
  for (const key of ["top", "right", "bottom", "left"] as const) {
    const v = (sides as Partial<Sides> | undefined)?.[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new RangeError(`The ${field} of the node "${node.id}" is ${JSON.stringify(value)}. Each side must be a finite number of 0 or more.`);
  }
}

const isFlat = (m: Sides): boolean => m.top === 0 && m.right === 0 && m.bottom === 0 && m.left === 0;

/** The board of a router: each box with a margin is its ring, and each plug is on the ring. */
interface RingBoard {
  readonly graph: Graph;
  /** The margin of each node that has a ring in this form. */
  readonly rings: ReadonlyMap<string, Sides>;
  /** With `true`, a ring of the form is smaller than its margin. */
  readonly shrunk: boolean;
}

/** This function gives the sides of each ring, smaller where the rings of two boxes, or a ring and its frame, leave no lane. */
function tightSides(nodes: readonly Node[], rings: ReadonlyMap<string, Sides>): Map<string, Sides> {
  const out = new Map([...rings].map(([id, m]) => [id, { ...m }]));
  const lower = (id: string, side: keyof Sides, v: number): void => {
    const m = out.get(id);
    if (m && v < m[side]) m[side] = Math.max(0, v);
  };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inside = (a: Node, b: Node): boolean => {
    const seen = new Set<string>();
    for (let p = a.parent; p !== undefined && !seen.has(p); p = byId.get(p)?.parent) {
      if (p === b.id) return true;
      seen.add(p);
    }
    return false;
  };
  const none = marginSides(undefined);
  const grown = nodes.map((n) => grow(n.box, rings.get(n.id)));
  const grid = new Grid<Node>(gridCell(grown, NODE_CELL));
  const order = new Map(nodes.map((n, i) => [n, i]));
  nodes.forEach((n, i) => grid.add(n, grown[i]!));
  for (const a of nodes) {
    const ma = rings.get(a.id) ?? none;
    // The ring of a child stays in its frame, with a lane at the wall.
    const frame = a.parent === undefined ? undefined : byId.get(a.parent)?.box;
    if (frame) {
      const room: Sides = { top: a.box.y - frame.y, left: a.box.x - frame.x, bottom: frame.y + frame.h - a.box.y - a.box.h, right: frame.x + frame.w - a.box.x - a.box.w };
      for (const side of ["top", "right", "bottom", "left"] as const) if (room[side] >= 0) lower(a.id, side, room[side] - laneOf(room[side]));
    }
    grid.query(inflate(grow(a.box, ma), 1), (b) => {
      if (order.get(b)! <= order.get(a)! || inside(a, b) || inside(b, a)) return;
      const mb = rings.get(b.id) ?? none;
      const [l, r, ml, mr] = a.box.x + a.box.w <= b.box.x ? [a, b, ma, mb] : [b, a, mb, ma];
      const [t, d, mt, md] = a.box.y + a.box.h <= b.box.y ? [a, b, ma, mb] : [b, a, mb, ma];
      const gx = r.box.x - l.box.x - l.box.w;
      const gy = d.box.y - t.box.y - t.box.h;
      const fits = (gap: number, sum: number): boolean => gap >= 0 && sum <= gap - laneOf(gap) + SAME;
      if (Math.max(gx, gy) < 0 || fits(gx, ml.right + mr.left) || fits(gy, mt.bottom + md.top)) return;
      if (gx >= gy) {
        const f = (gx - laneOf(gx)) / (ml.right + mr.left);
        lower(l.id, "right", ml.right * f);
        lower(r.id, "left", mr.left * f);
      } else {
        const f = (gy - laneOf(gy)) / (mt.bottom + md.top);
        lower(t.id, "bottom", mt.bottom * f);
        lower(d.id, "top", md.top * f);
      }
    });
  }
  return out;
}

/** The side of a box as an interval on its axis. */
function sideSpan(box: Box, side: Side): readonly [number, number] {
  return side === "north" || side === "south" ? [box.x, box.x + box.w] : [box.y, box.y + box.h];
}

/** This function gives the interval of a side of the true box where a free plug can be. It is the range of the port, or the side without its corner insets. */
function freeSpan(box: Box, side: Side, port: Port | undefined): readonly [number, number] {
  const [lo, hi] = sideSpan(box, side);
  if (port?.range !== undefined) return [lo + port.range[0] * (hi - lo), lo + port.range[1] * (hi - lo)];
  const inset = Math.min(6, (hi - lo) / 4);
  return [lo + inset, hi - inset];
}

/** This function gives the port of the ring for a port of the box. A fixed plug moves out along its normal. A free plug gets the range that faces the box. */
function ringPort(node: Node, ring: Box, sides: Sides, port: Port): Port {
  const point = fixedPortPoint(node, { node: node.id, port: port.id });
  if (point !== undefined) {
    const side = port.side ?? nearestSide(node.box, point);
    const normal = SIDE_NORMAL[side];
    const d = sides[MARGIN_SIDE[side]];
    return { id: port.id, side, at: { x: point.x + normal.x * d - ring.x, y: point.y + normal.y * d - ring.y }, ...(port.rowHeight === undefined ? {} : { rowHeight: port.rowHeight }) };
  }
  // A port with no side can go on each side, so its range is the part that each side has.
  let lo = 0;
  let hi = 1;
  for (const side of port.side === undefined ? (["north", "east", "south", "west"] as const) : [port.side]) {
    const [r0, r1] = sideSpan(ring, side);
    const [a, b] = freeSpan(node.box, side, port);
    if (r1 <= r0) continue;
    lo = Math.max(lo, (a - r0) / (r1 - r0));
    hi = Math.min(hi, (b - r0) / (r1 - r0));
  }
  return { ...port, range: lo <= hi ? [lo, hi] : [(lo + hi) / 2, (lo + hi) / 2] };
}

/** This function gives the orbit of a box as a distance from its ring, because the ring takes the place of the box. */
function orbitOfRing(orbit: Margin, ring: Sides): Sides {
  const o = marginSides(orbit);
  const rest = (side: keyof Sides): number => Math.max(0, o[side] - ring[side]);
  return { top: rest("top"), right: rest("right"), bottom: rest("bottom"), left: rest("left") };
}

/** This function gives the board of the rings of a graph, in one form. */
function ringBoard(graph: Graph, form: RingForm): RingBoard {
  const frames = form.flatFrames ? new Set(graph.nodes.flatMap((n) => (n.parent === undefined ? [] : [n.parent]))) : undefined;
  let rings = new Map<string, Sides>();
  for (const n of graph.nodes) {
    if (n.margin === undefined || frames?.has(n.id) === true) continue;
    const m = marginSides(n.margin);
    if (!isFlat(m)) rings.set(n.id, m);
  }
  let shrunk = false;
  if (form.size === "none") {
    shrunk = rings.size > 0;
    rings = new Map();
  } else if (form.size === "tight") {
    const tight = tightSides(graph.nodes, rings);
    shrunk = [...tight].some(([id, m]) => (["top", "right", "bottom", "left"] as const).some((s) => m[s] < rings.get(id)![s]));
    rings = tight;
  }
  const nodes = graph.nodes.map((n): Node => {
    if (n.margin === undefined) return n;
    const { margin: _margin, shape: _shape, ports, ...rest } = n;
    const sides = rings.get(n.id);
    if (sides === undefined) return { ...rest, ...(ports === undefined ? {} : { ports }) };
    const box = grow(n.box, sides);
    return { ...rest, box, ...(rest.orbit === undefined ? {} : { orbit: orbitOfRing(rest.orbit, sides) }), ...(ports === undefined ? {} : { ports: ports.map((p) => ringPort(n, box, sides, p)) }) };
  });
  return { graph: { ...graph, nodes }, rings, shrunk };
}

/** The points from the box to the start of a route on its ring. `drop` tells that the first point of the route is not necessary. */
interface Stub {
  readonly points: readonly Point[];
  readonly drop: boolean;
}

/**
 * This function gives the stub of an end: a line at a right angle from the side of the box to the ring.
 * A free plug near a corner of the ring faces no part of the box. Then the stub starts at the nearest part of the side, and the route goes along the ring.
 * When the next point of the route sees the end of the stub, and `keep` is false, the route goes there directly.
 */
function stubOf(node: Node, ring: Box, sides: Sides, end: End, p: Point, next: Point | undefined, clear: (a: Point, b: Point) => boolean, keep: boolean): Stub {
  const port = end.port === undefined ? undefined : node.ports?.find((q) => q.id === end.port);
  const fixed = fixedPortPoint(node, end);
  const side = port?.side ?? (fixed === undefined ? nearestSide(ring, p) : nearestSide(node.box, fixed));
  const normal = SIDE_NORMAL[side];
  const across = normal.x === 0;
  let foot = fixed;
  if (foot === undefined) {
    const [lo, hi] = freeSpan(node.box, side, port);
    const at = Math.max(lo, Math.min(hi, across ? p.x : p.y));
    const b = node.box;
    foot = across ? { x: at, y: side === "north" ? b.y : b.y + b.h } : { x: side === "west" ? b.x : b.x + b.w, y: at };
  }
  const d = sides[MARGIN_SIDE[side]];
  const top = { x: foot.x + normal.x * d, y: foot.y + normal.y * d };
  if (dist(top, p) <= SAME) return { points: d <= SAME ? [] : [foot], drop: false };
  const drop = !keep && next !== undefined && clear(top, next);
  return { points: d <= SAME ? [foot] : [foot, top], drop };
}

/** This function counts the boxes that the routes of a result go through, as the routes name them. */
const throughCount = (r: Result): number => r.routes.reduce((n, route) => n + (route.through?.length ?? 0), 0);

/** This function gives the result on the true boxes: each route, bundle, run and level link gets its stubs, and `through` names only true boxes. */
function fromRings(input: Graph, board: RingBoard, result: Result): Result {
  const { rings } = board;
  if (rings.size === 0) return result;
  const nodes = nodeIndex(input);
  const ringOf = nodeIndex(board.graph);
  const edges = new Map<string, Edge>(input.edges.map((e) => [e.id, e]));
  const obstacles = new Obstacles(board.graph.nodes, 180);
  const clear = (a: Point, b: Point): boolean => obstacles.clear(a, b, 0);
  const keyOf = (node: string, p: Point): string => `${node}\u0000${p.x},${p.y}`;
  // The first and the last point of a shared way must stay, so that each route of the way still holds its points.
  const held = new Set<string>();
  for (const w of [...(result.runs ?? []).map((r) => r.points), ...(result.bundles ?? []).map((b) => b.trunk)]) for (const p of w) held.add(`${p.x},${p.y}`);
  // The stub of the ends at one point of one ring, for the shared ways that start there.
  const stubs = new Map<string, readonly Point[]>();
  const stubAt = (end: End, points: readonly Point[]): Stub => {
    const sides = rings.get(end.node);
    const node = nodes.get(end.node);
    const p = points[0];
    if (!sides || !node || p === undefined) return { points: [], drop: false };
    const stub = stubOf(node, ringOf.get(end.node)!.box, sides, end, p, points[1], clear, held.has(`${p.x},${p.y}`));
    if (!stub.drop && !stubs.has(keyOf(end.node, p))) stubs.set(keyOf(end.node, p), stub.points);
    return stub;
  };
  const extend = (source: End, target: End, points: readonly Point[]): Point[] => {
    const a = stubAt(source, points);
    let out = [...a.points, ...(a.drop ? points.slice(1) : points)];
    const back = out.reverse();
    const b = stubAt(target, back);
    out = [...b.points, ...(b.drop ? back.slice(1) : back)];
    return out.reverse();
  };
  const outer: Route[] = [];
  const inner: Route[] = [];
  const bare = new Obstacles(input.nodes, 180);
  for (const r of result.routes) {
    const e = edges.get(r.edge);
    const { through, ...rest } = r;
    const route: Route = { ...rest, points: e === undefined ? r.points : extend(e.source, e.target, r.points) };
    if (r.frame === undefined) outer.push(route);
    else {
      const old = new Set(through);
      inner.push(old.size === 0 ? route : markRoute(route, bare, (id) => !old.has(id)));
    }
  }
  const at = new Map<string, Route>();
  for (const r of markBoard(input, outer)) at.set(r.edge, r);
  for (const r of inner) at.set(r.edge, r);
  const routes = result.routes.map((r) => at.get(r.edge)!);
  // A shared way that starts at the plug of all its edges gets the stub too, so its lanes start at the box.
  const lead = (ids: readonly string[], p: Point): readonly Point[] => {
    let stub: readonly Point[] | undefined;
    for (const id of ids) {
      const e = edges.get(id);
      const own = e === undefined ? undefined : (stubs.get(keyOf(e.source.node, p)) ?? stubs.get(keyOf(e.target.node, p)));
      if (own === undefined || (stub !== undefined && own !== stub)) return [];
      stub = own;
    }
    return stub ?? [];
  };
  const whole = (ids: readonly string[], points: readonly Point[]): Point[] => [...lead(ids, points[0]!), ...points, ...[...lead(ids, points[points.length - 1]!)].reverse()];
  const holds = (ids: readonly string[], points: readonly Point[]): boolean => ids.every((id) => holdsWay(at.get(id)?.points, points));
  const longer = (ids: readonly string[], points: readonly Point[]): readonly Point[] => {
    if (points.length === 0) return points;
    const w = whole(ids, points);
    return holds(ids, w) ? w : points;
  };
  return {
    ...result,
    routes,
    ...(result.runs === undefined ? {} : { runs: result.runs.map((r): SharedRun => ({ ...r, points: longer(r.edges, r.points) })) }),
    ...(result.bundles === undefined ? {} : { bundles: result.bundles.map((b): Bundle => ({ ...b, trunk: longer(b.edges, b.trunk) })) }),
    ...(result.levels === undefined ? {} : { levels: result.levels.map((l) => levelOf(l, nodes, rings, ringOf, clear)) }),
  };
}

/** This function tells if a polyline holds the points of a way in a row, in one of the two directions. */
function holdsWay(line: readonly Point[] | undefined, way: readonly Point[]): boolean {
  if (line === undefined) return false;
  const same = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;
  for (const list of [way, [...way].reverse()])
    for (let i = 0; i + list.length <= line.length; i++) if (list.every((p, k) => same(p, line[i + k]!))) return true;
  return false;
}

/** This function gives a zoom level on the true boxes. An item of one node gets the box of the node, and a link gets a stub there. */
function levelOf(level: Level, nodes: ReadonlyMap<string, Node>, rings: ReadonlyMap<string, Sides>, ringOf: ReadonlyMap<string, Node>, clear: (a: Point, b: Point) => boolean): Level {
  const single = new Map<string, Node>();
  for (const i of level.items) if (i.nodes.length === 1 && rings.has(i.nodes[0]!)) single.set(i.id, nodes.get(i.nodes[0]!)!);
  if (single.size === 0) return level;
  const extend = (id: string, points: readonly Point[]): readonly Point[] => {
    const n = single.get(id);
    if (n === undefined || points.length === 0) return points;
    const stub = stubOf(n, ringOf.get(n.id)!.box, rings.get(n.id)!, { node: n.id }, points[0]!, points[1], clear, false);
    return [...stub.points, ...(stub.drop ? points.slice(1) : points)];
  };
  const items = level.items.map((i) => (single.has(i.id) ? { ...i, box: single.get(i.id)!.box } : i));
  return {
    ...level,
    items,
    links: markMoved(items, level.links, level.links.map((l) => ({ ...l, points: [...extend(l.target, [...extend(l.source, l.points)].reverse())].reverse() }))),
  };
}

/** This function tells if a node of the graph has a margin. It throws a `RangeError` for a bad margin. */
export function hasMargins(graph: Graph): boolean {
  let found = false;
  for (const n of graph.nodes) {
    if (n.margin === undefined) continue;
    checkSides(n, "margin");
    found = true;
  }
  return found;
}

/**
 * This function routes a graph whose nodes can have a `margin`. The margin is a ring around the box that no route goes into, apart from the stub of a plug.
 * `route` sees the rings as the boxes, with the plugs on the rings. Its own margin then counts from the ring.
 * After that, each end gets its stub: a line at a right angle from the box to the ring.
 *
 * - A graph without a margin goes to `route` as it is, so its result keeps its bytes.
 * - A ring gives way to a box. When a route goes through a box, the rings of near boxes shrink until a lane fits, and `route` starts again.
 *   When a route still goes through a box, `route` starts one more time with no ring.
 *   The result with the fewest boxes in its routes wins. The larger rings win a tie.
 * - A smooth curve can bulge a little into the ring of its own end. The curve does not examine the boxes of its ends.
 * - The ring of a frame counts for the outer routes. An inner route keeps to the room of the box of its frame.
 */
export function routeRings(input: Graph, route: (graph: Graph, form: string) => Result): Result {
  if (!hasMargins(input)) return route(input, "");
  const graph = resolvePorts(input);
  const once = (form: RingForm): { readonly result: Result; readonly shrunk: boolean } => {
    const board = ringBoard(graph, form);
    return { result: fromRings(graph, board, route(board.graph, `${form.size}${form.flatFrames ? "-flat" : ""}`)), shrunk: board.shrunk };
  };
  const best = (flatFrames: boolean): Result => {
    let win = once({ size: "whole", flatFrames }).result;
    for (const size of ["tight", "none"] as const) {
      if (throughCount(win) === 0) break;
      const next = once({ size, flatFrames });
      if (next.shrunk && throughCount(next.result) < throughCount(win)) win = next.result;
    }
    return win;
  };
  const result = best(false);
  if (!result.routes.some((r) => r.frame !== undefined)) return result;
  const parents = new Set(graph.nodes.map((n) => n.parent));
  if (!graph.nodes.some((n) => n.margin !== undefined && parents.has(n.id))) return result;
  const flat = new Map(best(true).routes.map((r) => [r.edge, r]));
  return { ...result, routes: result.routes.map((r) => (r.frame === undefined ? r : (flat.get(r.edge) ?? r))) };
}

/**
 * This function gives the router with the margin of each node (`routeRings`). Each router of the package has it.
 * A router of a caller gets the margins with it. A second use changes nothing, because the first one takes the margins out of the graph.
 */
export function withBoxMargins(router: Router): Router {
  const out: Router = {
    ...router,
    route: (graph) => routeRings(graph, (g) => router.route(g)),
  };
  if (router.session === undefined) return out;
  return {
    ...out,
    session(this: Router | undefined, graph: Graph): RouterSession {
      if (this !== undefined && this.route !== out.route) return plainSession(this, graph);
      let kept: MarginSession | undefined = marginSession(router, graph);
      return {
        route(edges: readonly Edge[]): Result {
          if (kept === undefined) throw new Error(DISPOSED);
          return kept.route(edges);
        },
        update(nodes: readonly Node[]): void {
          if (kept === undefined) throw new Error(DISPOSED);
          const next = { ...graph, nodes };
          if (kept.inner !== undefined && !hasMargins(next)) {
            kept.inner.update(nodes);
            kept = { ...kept, nodes };
          } else if (!sameNodes(kept.nodes, nodes)) {
            // The new nodes need new rings. Bad nodes throw here, before the old session goes away.
            const old = kept;
            kept = marginSession(router, next);
            old.dispose();
          }
        },
        dispose(): void {
          kept?.dispose();
          kept = undefined;
        },
      };
    },
  };
}

/** The kept work of a session of `withBoxMargins` for one list of nodes. */
interface MarginSession {
  /** The nodes of the caller. */
  readonly nodes: readonly Node[];
  /** The session of the inner router, when no node has a margin. It takes new nodes with `update`. */
  readonly inner?: RouterSession;
  route(edges: readonly Edge[]): Result;
  dispose(): void;
}

/** This function gives the kept work for the nodes of the graph. Without margins, it is one session of the inner router. */
function marginSession(router: Router, graph: Graph): MarginSession {
  const { nodes } = graph;
  if (!hasMargins(graph)) {
    const inner = routerSession(router, graph);
    return { nodes, inner, route: (edges) => inner.route(edges), dispose: () => inner.dispose() };
  }
  // Each form of the rings has its own nodes, so it has its own session. The session makes a form at its first use.
  const sessions = new Map<string, RouterSession>();
  const of = (g: Graph, form: string): RouterSession => {
    let s = sessions.get(form);
    if (s === undefined) sessions.set(form, (s = routerSession(router, g)));
    return s;
  };
  // A bad node throws here, as it does in `route`.
  of(ringBoard(resolvePorts(graph), { size: "whole", flatFrames: false }).graph, "whole");
  return {
    nodes,
    route: (edges) => routeRings({ ...graph, edges }, (g, form) => of(g, form).route(g.edges)),
    dispose(): void {
      for (const s of sessions.values()) s.dispose();
      sessions.clear();
    },
  };
}

/**
 * This function counts the pairs of a route and a node where the route goes into the ring of the node (`Node.margin`).
 * The stub of a plug does not count. It is the first or the last segment of the route, when it leaves the box at a right angle.
 * A route that goes into the ring of its own node after the stub counts. The count is 0 for a graph without margins.
 */
export function ringBreaks(graph: Graph, routes: readonly Route[]): number {
  const rings = graph.nodes.filter((n) => n.margin !== undefined).map((n) => ({ id: n.id, box: n.box, ring: grow(n.box, n.margin) }));
  if (rings.length === 0) return 0;
  const edges = new Map(graph.edges.map((e) => [e.id, e]));
  let count = 0;
  for (const r of routes) {
    const e = edges.get(r.edge);
    const last = r.points.length - 1;
    for (const n of rings) {
      if (r.frame === n.id) continue;
      const small = inflate(n.ring, -TOLERANCE);
      const right = (a: Point, b: Point): boolean => (Math.abs(a.x - b.x) <= SAME || Math.abs(a.y - b.y) <= SAME) && !segmentHitsBox(a, b, inflate(n.box, -TOLERANCE));
      for (let i = 1; i <= last; i++) {
        const a = r.points[i - 1]!;
        const b = r.points[i]!;
        if (i === 1 && e?.source.node === n.id && right(a, b)) continue;
        if (i === last && e?.target.node === n.id && right(a, b)) continue;
        if (segmentHitsBox(a, b, small)) {
          count++;
          break;
        }
      }
    }
  }
  return count;
}
