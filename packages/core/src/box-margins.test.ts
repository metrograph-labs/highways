// The tests of the margin of a box: a ring that no route goes into, apart from the stub of a plug.
import { grow, type Margin } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { checkProperties } from "./bench/properties.ts";
import { graphInput, inputGraph } from "./bench/screen/forms.ts";
import { resultHash } from "./bench/screen/exercise.ts";
import { hasMargins, ringBreaks, withBoxMargins } from "./box-margins.ts";
import { highwayStrategies, STRATEGIES } from "./strategies/builtins.ts";
import { highwayRouter } from "./highways/router.ts";
import type { Edge, Graph, Node, Port, Result, Router } from "./model.ts";
import { portfolioRouter } from "./portfolio/router.ts";
import { cornersRouter } from "./routers/corners.ts";
import { sectionsRouter } from "./routers/sections.ts";
import { sharedRouter } from "./routers/shared.ts";
import { byCollection, trunksRouter } from "./routers/trunks.ts";
import { routerSession } from "./session.ts";
import { listStrategies } from "./strategies/model.ts";

const routers: readonly Router[] = [
  cornersRouter({ name: "corners" }),
  cornersRouter({ name: "corners-side", plugs: "side" }),
  sharedRouter({ name: "shared", rule: byCollection }),
  sharedRouter({ name: "shared-all" }),
  trunksRouter({ name: "trunks", rule: byCollection }),
  sectionsRouter({ name: "sections" }),
  highwayRouter(highwayStrategies.lanes),
  portfolioRouter(),
];

/** A board of `cols` by `rows` boxes, `gap` apart, with edges between far boxes. `margin` gives the margin of the box `i`. */
function board(cols: number, rows: number, gap: number, margin: (i: number) => Margin | undefined, ports?: (i: number) => readonly Port[]): Graph {
  const nodes: Node[] = [];
  for (let i = 0; i < cols * rows; i++) {
    const m = margin(i);
    const p = ports?.(i);
    nodes.push({ id: `n${i}`, box: { x: (i % cols) * (90 + gap), y: Math.floor(i / cols) * (50 + gap), w: 90, h: 50 }, ...(m === undefined ? {} : { margin: m }), ...(p === undefined ? {} : { ports: p }) });
  }
  const edges: Edge[] = nodes.flatMap((n, i) =>
    [cols + 1, 2 * cols + 3, 3].flatMap((d, k): Edge[] => {
      const t = nodes[(i + d) % nodes.length]!;
      return t === n ? [] : [{ id: `${n.id}-${k}`, source: { node: n.id, ...(ports === undefined ? {} : { port: "out" }) }, target: { node: t.id, ...(ports === undefined ? {} : { port: "in" }) }, data: { collection: `c${i % 3}` } }];
    }),
  );
  return { nodes, edges };
}

const plain = (g: Graph): Graph => ({ ...g, nodes: g.nodes.map(({ margin: _m, ...n }) => n) });
const mixed = (i: number): Margin | undefined => [undefined, 12, { top: 4, right: 18, bottom: 9, left: 0 }, 20][i % 4];

describe("the margin of a box", () => {
  it.each(routers.map((r) => [r.name, r] as const))("keeps the routes of %s out of each ring", (_, router) => {
    const graph = board(4, 4, 60, mixed);
    const r = router.route(graph);
    expect(r.routes).toHaveLength(graph.edges.length);
    expect(ringBreaks(graph, r.routes)).toBe(0);
    expect(checkProperties(graph, r)).toEqual([]);
    expect(r.routes.filter((x) => x.through !== undefined)).toEqual([]);
    // The control: without the margins, routes go through the rings.
    expect(ringBreaks(graph, router.route(plain(graph)).routes)).toBeGreaterThan(0);
    expect(resultHash(router.route(graph))).toBe(resultHash(r));
  });

  it("applies to each router strategy of the registry with ways around the boxes", () => {
    const graph = board(3, 3, 60, mixed);
    const broken: string[] = [];
    for (const s of listStrategies(STRATEGIES, "router")) {
      const r = s.run(graph);
      if (r.routes.some((x) => x.through !== undefined)) continue;
      // A smooth curve bends before its stub. It can bulge into the ring of its own end, as it can at a box without a margin.
      const own = (id: string): ReadonlySet<string> => new Set(graph.edges.flatMap((e) => (e.id === id ? [e.source.node, e.target.node] : [])));
      const seen = (id: string): Graph => (s.name === "corners-smooth" ? { ...graph, nodes: graph.nodes.filter((n) => !own(id).has(n.id)) } : graph);
      const breaks = r.routes.reduce((n, x) => n + ringBreaks(seen(x.edge), [x]), 0);
      if (breaks > 0) broken.push(`${s.name}: ${breaks}`);
    }
    expect(broken).toEqual([]);
  });

  it("starts each route at the box, with a stub at a right angle", () => {
    const graph = board(3, 3, 70, () => ({ top: 10, right: 20, bottom: 15, left: 5 }));
    const boxes = new Map(graph.nodes.map((n) => [n.id, n]));
    for (const router of routers)
      for (const r of router.route(graph).routes) {
        const e = graph.edges.find((x) => x.id === r.edge)!;
        for (const [id, a, b] of [
          [e.source.node, r.points[0]!, r.points[1]!],
          [e.target.node, r.points[r.points.length - 1]!, r.points[r.points.length - 2]!],
        ] as const) {
          const { x, y, w, h } = boxes.get(id)!.box;
          const level = a.y === b.y && (a.x === x || a.x === x + w);
          const upright = a.x === b.x && (a.y === y || a.y === y + h);
          expect(level || upright, `${router.name} ${r.edge} at ${id}: ${JSON.stringify([a, b])}`).toBe(true);
          const ring = grow(boxes.get(id)!.box, boxes.get(id)!.margin);
          const out = level ? (a.x === x ? b.x <= ring.x + 1e-6 : b.x >= ring.x + ring.w - 1e-6) : a.y === y ? b.y <= ring.y + 1e-6 : b.y >= ring.y + ring.h - 1e-6;
          expect(out, `${router.name} ${r.edge}: the stub ends in the ring`).toBe(true);
        }
      }
  });

  it("keeps a fixed plug, a plug with a side and a plug with a range", () => {
    const ports = (i: number): Port[] => [
      { id: "out", side: "east", along: 0.1 },
      i % 2 === 0 ? { id: "in", at: { x: 80, y: 0 } } : { id: "in", side: "south", range: [0.7, 0.9] },
    ];
    const graph = board(3, 3, 60, mixed, ports);
    for (const router of routers) {
      const r = router.route(graph);
      expect(checkProperties(graph, r), router.name).toEqual([]);
      expect(ringBreaks(graph, r.routes), router.name).toBe(0);
      for (const route of r.routes) {
        const e = graph.edges.find((x) => x.id === route.edge)!;
        const t = graph.nodes.find((n) => n.id === e.target.node)!;
        const p = route.points[route.points.length - 1]!;
        if (t.ports![1]!.range === undefined) continue;
        expect(p.y, router.name).toBe(t.box.y + 50);
        expect(p.x, router.name).toBeGreaterThanOrEqual(t.box.x + 0.7 * 90 - 1e-6);
        expect(p.x, router.name).toBeLessThanOrEqual(t.box.x + 0.9 * 90 + 1e-6);
      }
    }
  });

  it("keeps the bytes of a graph without margins, and gives a margin of 0 the routes of no margin", () => {
    const none = board(3, 3, 40, () => undefined);
    const zero = board(3, 3, 40, () => 0);
    for (const router of routers) expect(resultHash(router.route(zero)), router.name).toBe(resultHash(router.route(none)));
    expect(hasMargins(none)).toBe(false);
  });

  it("shrinks the rings when they close each way, so no route goes through a box", () => {
    // The gap is 16 and the two rings ask for 40, so the whole rings leave no lane.
    const graph = board(4, 4, 16, () => 20);
    for (const router of routers) {
      const r = router.route(graph);
      expect(checkProperties(graph, r).filter((v) => v.rule === "no-pass-through"), router.name).toEqual([]);
      expect(r.routes.filter((x) => x.through !== undefined), router.name).toEqual([]);
    }
  });

  it("keeps the whole rings when another way is open", () => {
    // The two boxes in the middle have a gap that their rings close. The way around them is free.
    const at = (id: string, x: number, y: number, margin?: number): Node => ({ id, box: { x, y, w: 80, h: 40 }, ...(margin === undefined ? {} : { margin }) });
    const graph: Graph = { nodes: [at("a", 0, 100), at("b", 200, 60, 20), at("c", 200, 130, 20), at("d", 400, 100)], edges: [{ id: "e", source: { node: "a" }, target: { node: "d" } }] };
    const r = cornersRouter({ name: "corners" }).route(graph);
    expect(ringBreaks(graph, r.routes)).toBe(0);
    const free = cornersRouter({ name: "corners" }).route(plain(graph));
    expect(ringBreaks(graph, free.routes)).toBeGreaterThan(0);
  });

  it("routes with an even clearance: a gap of the two margins and the clearance holds a route", () => {
    // The packer packs the grown boxes. Its gap is the clearance of the router: twice its margin of 5.
    const graph = board(4, 4, 2 * 12 + 10, () => 12);
    for (const router of routers) expect(ringBreaks(graph, router.route(graph).routes), router.name).toBe(0);
  });

  it("gives the true boxes and stubs to the zoom levels, and shared ways that their routes hold", () => {
    const graph = board(4, 4, 60, mixed);
    const s = sectionsRouter({ name: "sections" }).route(graph);
    const boxes = new Map(graph.nodes.map((n) => [n.id, n.box]));
    let singles = 0;
    for (const l of s.levels!)
      for (const i of l.items)
        if (i.nodes.length === 1) {
          singles++;
          expect(i.box).toEqual(boxes.get(i.nodes[0]!));
        }
    expect(singles).toBeGreaterThan(0);
    const holds = (r: Result, id: string, way: readonly { x: number; y: number }[]): boolean => {
      const text = JSON.stringify(r.routes.find((x) => x.edge === id)!.points).slice(1, -1);
      return text.includes(JSON.stringify(way).slice(1, -1)) || text.includes(JSON.stringify([...way].reverse()).slice(1, -1));
    };
    for (const router of routers) {
      const r = router.route(graph);
      for (const w of r.runs ?? []) for (const id of w.edges) expect(holds(r, id, w.points), `${router.name} ${w.id}`).toBe(true);
      for (const b of r.bundles ?? []) for (const id of b.edges) expect(holds(r, id, b.trunk), `${router.name} ${b.id}`).toBe(true);
    }
  });

  it("gives the routes of a session the bytes of a route", () => {
    const graph = board(4, 3, 60, mixed);
    const tight = board(4, 3, 16, () => 20);
    for (const g of [graph, tight])
      for (const router of routers) {
        const session = routerSession(router, g);
        for (const edges of [g.edges, g.edges.slice(0, 5), g.edges.slice(5, 9)]) expect(resultHash(session.route(edges)), router.name).toBe(resultHash(router.route({ ...g, edges })));
        session.dispose();
        expect(() => session.route(g.edges)).toThrow("disposed");
      }
  });

  it("gives a session the result of a new session after an update that adds, changes or removes margins", () => {
    const margins = board(4, 3, 60, mixed);
    const plain: Graph = { ...margins, nodes: margins.nodes.map(({ margin: _, ...node }) => node) };
    const wide: Graph = { ...margins, nodes: margins.nodes.map((node) => ({ ...node, margin: 12 })) };
    for (const router of routers) {
      const session = routerSession(router, plain);
      const hashes = [plain, margins, wide, plain].map((g) => {
        session.update(g.nodes);
        const hash = resultHash(session.route(g.edges));
        expect(hash, router.name).toBe(resultHash(router.route(g)));
        return hash;
      });
      expect(new Set(hashes).size, router.name).toBe(3);
      // Bad nodes keep the nodes of before. A session with no kept work reads the nodes at the next route, so it does not throw here.
      if (router.session !== undefined) expect(() => session.update(wide.nodes.map((node) => ({ ...node, margin: -1 })))).toThrow(RangeError);
      expect(resultHash(session.route(plain.edges)), router.name).toBe(hashes[3]);
      session.dispose();
      expect(() => session.update(plain.nodes)).toThrow("disposed");
    }
  });

  it("keeps an inner route in the box of its frame, and out of the ring of its children", () => {
    const frame: Node = { id: "f", box: { x: 0, y: 0, w: 400, h: 240 }, margin: 25, ports: [{ id: "p", side: "west", along: 0.5 }] };
    const child = (id: string, x: number, y: number): Node => ({ id, box: { x, y, w: 60, h: 40 }, parent: "f", margin: 8 });
    const graph: Graph = {
      nodes: [frame, child("a", 60, 100), child("b", 200, 40), child("c", 200, 100), child("d", 310, 100), { id: "o", box: { x: 600, y: 100, w: 60, h: 40 } }],
      edges: [
        { id: "in", source: { node: "f", port: "p" }, target: { node: "d" } },
        { id: "sib", source: { node: "a" }, target: { node: "d" } },
        { id: "out", source: { node: "f" }, target: { node: "o" } },
      ],
    };
    const r = cornersRouter({ name: "corners" }).route(graph);
    expect(r.routes.map((x) => [x.edge, x.frame])).toEqual([["out", undefined], ["in", "f"], ["sib", "f"]]);
    for (const route of r.routes) if (route.frame === "f") for (const p of route.points) expect(p.x >= 0 && p.x <= 400 && p.y >= 0 && p.y <= 240, `${route.edge}`).toBe(true);
    expect(ringBreaks(graph, r.routes)).toBe(0);
    expect(r.routes[0]!.points[0]!.x).toBe(400);
  });

  it("throws a RangeError for a bad margin", () => {
    for (const margin of [-1, Number.NaN, Infinity, { top: 1, right: 1, bottom: 1 }, "4", null] as unknown as Margin[]) {
      const graph = board(2, 1, 60, (i) => (i === 0 ? margin : undefined));
      expect(() => cornersRouter({ name: "corners" }).route(graph), JSON.stringify(margin)).toThrow(RangeError);
    }
  });

  it("gives the margins to a router of a caller, and a second use changes nothing", () => {
    const graph = board(3, 3, 60, mixed);
    const seen: Graph[] = [];
    const own: Router = {
      name: "own",
      route: (g) => {
        seen.push(g);
        return cornersRouter({ name: "corners" }).route(g);
      },
    };
    const once = withBoxMargins(own);
    expect(resultHash(withBoxMargins(once).route(graph))).toBe(resultHash(once.route(graph)));
    expect(seen.every((g) => g.nodes.every((n) => n.margin === undefined))).toBe(true);
    expect(ringBreaks(graph, once.route(graph).routes)).toBe(0);
  });

  it("reads and writes the margin of an input file", () => {
    const graph = board(2, 2, 60, mixed);
    const file = graphInput(graph, { id: "x", set: "x", family: "x", seed: 0 });
    expect(file.boxes.map((b) => b.margin)).toEqual(graph.nodes.map((n) => n.margin));
    expect(inputGraph(file).nodes.map((n) => n.margin)).toEqual(graph.nodes.map((n) => n.margin));
  });
});
