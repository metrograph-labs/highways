import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { nestedGridBoard, packedGridBoard } from "../cases.ts";
import type { Box } from "../geom.ts";
import { boxDisplacement, roomOrderFaults } from "../bench/measures/room.ts";
import { routeSeparation } from "../bench/measures/lanes.ts";
import { countOverlaps } from "../bench/links.ts";
import { farLinks, measureBoard } from "../bench/room.ts";
import { catalogOperators } from "../strategies/unscreened.ts";
import { leastMoves } from "./displace/index.ts";
import { boardGaps, openGaps, roomDemand, roomLinks, type Boxed, type Gap, type RoomLink } from "./index.ts";
import { gapLanes } from "./lanes.ts";
import { facingPairs, fitBudget, growthOf, pushApart } from "./moves.ts";

const NAMES = ["gusset", "seams", "displace"] as const;
const area = (nodes: readonly Boxed[]): number => {
  const size = (lo: (b: Box) => number, hi: (b: Box) => number): number => Math.max(...nodes.map((n) => hi(n.box))) - Math.min(...nodes.map((n) => lo(n.box)));
  return size((b) => b.x, (b) => b.x + b.w) * size((b) => b.y, (b) => b.y + b.h);
};
const overlaps = (nodes: readonly Boxed[]): number => countOverlaps(nodes.map((n) => ({ id: n.id, ...n.box })));

/** This function runs a check on `count` random inputs. The name gives the seed. */
function each(name: string, count: number, check: (int: (min: number, max: number) => number, at: number) => void): void {
  const random = mulberry32(seedOf(name));
  for (let at = 0; at < count; at++) check((min, max) => min + Math.floor(random() * (max - min + 1)), at);
}
type Int = (min: number, max: number) => number;
/** A random board with no overlap: a grid of 16 cells, and in each cell one box of its own size and place, or no box. */
const randomBoard = (int: Int): Boxed[] =>
  Array.from({ length: 16 }, (_, i) => ({ id: `n${i}`, box: { x: (i % 4) * 80 + int(0, 20), y: Math.floor(i / 4) * 80 + int(0, 20), w: int(20, 60), h: int(20, 60) } })).filter(() => int(0, 4) > 0);
const randomLinks = (int: Int, items: readonly Boxed[]): RoomLink[] =>
  Array.from({ length: int(0, 24) }, () => ({ source: items[int(0, items.length - 1)]!.id, target: items[int(0, items.length - 1)]!.id })).filter((l) => l.source !== l.target);

describe("Gap.moves in openGaps (D23-CATALOG)", () => {
  const items: Boxed[] = [
    { id: "a", box: { x: 0, y: 0, w: 10, h: 10 } },
    { id: "b", box: { x: 20, y: 0, w: 10, h: 10 } },
    { id: "c", box: { x: 20, y: 30, w: 10, h: 10 } },
  ];
  const gap = boardGaps(items, 0.5).find((g) => g.axis === "x")!;
  const xs = (gaps: readonly Gap[]): number[] => openGaps(items, gaps).map((i) => i.box.x);

  it("moves each box after the gap by the growth, or only the boxes of the record", () => {
    expect(xs([{ ...gap, need: gap.width + 5 }])).toEqual([0, 25, 25]);
    expect(xs([{ ...gap, need: gap.width + 5, moves: { c: 3, a: -2 } }])).toEqual([-2, 20, 23]);
    expect(xs([{ ...gap, need: gap.width + 5, moves: {} }])).toEqual([0, 20, 20]);
  });

  it("reads no name of the prototype as a move", () => {
    const odd = items.map((i, k) => (k === 1 ? { ...i, id: "constructor" } : i));
    expect(openGaps(odd, [{ ...gap, moves: {} }]).map((i) => i.box.x)).toEqual([0, 20, 20]);
  });
});

describe("facingPairs and pushApart (D23-CATALOG)", () => {
  it("gives the pairs that see each other, and no pair behind a nearer box", () => {
    const row = [0, 20, 40].map((x): Box => ({ x, y: 0, w: 10, h: 10 }));
    expect(facingPairs(row, "x", 0.5)).toEqual([
      { a: 0, b: 1, from: 0, to: 10 },
      { a: 1, b: 2, from: 0, to: 10 },
    ]);
    // The last box is higher than the box before it, so it also sees the first box.
    expect(facingPairs([row[0]!, { ...row[1]!, h: 5 }, row[2]!], "x", 0.5).map((p) => [p.a, p.b])).toEqual([[0, 1], [1, 2], [0, 2]]);
    expect(facingPairs(row, "y", 0.5)).toEqual([]);
  });

  it("keeps all boxes apart when each pair keeps its rule", () => {
    each("push apart", 200, (int, at) => {
      const items = randomBoard(int);
      const boxes = items.map((i) => i.box);
      const pairs = facingPairs(boxes, "x", 0.5);
      const moves = pushApart(boxes.map(() => int(-60, 60)), pairs.map(({ a, b }) => ({ a, b, least: boxes[a]!.x + boxes[a]!.w - boxes[b]!.x })));
      expect(overlaps(items.map((i, k) => ({ ...i, box: { ...i.box, x: i.box.x + moves[k]! } }))), `board ${at}`).toBe(0);
    });
  });
});

describe("fitBudget (D23-CATALOG)", () => {
  const boxes: Box[] = [0, 10].map((x) => ({ x, y: 0, w: 10, h: 10 }));
  const pairs = [{ a: 0, b: 1, have: 0, lanes: 10, need: 48, from: 0, to: 10 }];
  const solve = (budget: number): number => growthOf(boxes, "x", fitBudget({ axis: "x", boxes, pairs, budget, snap: 0.5 }, 8, (p) => [0, p[0]!.need - p[0]!.have]));

  it("gives the full need in the budget, a part of the lane room at the limit, and never less than the gutter", () => {
    expect(solve(100)).toBe(48);
    expect(solve(30)).toBeLessThanOrEqual(30);
    expect(solve(30)).toBeGreaterThan(29);
    expect(solve(2)).toBe(8);
  });
});

describe("leastMoves (EDA-039)", () => {
  it("gives the known best moves of a small example", () => {
    // Two boxes share one distance of 6. Three boxes with two distances of 6 leave the middle box in its place.
    expect(leastMoves([1, 1], [{ a: 0, b: 1, least: 6 }], 200).map((v) => Math.round(v * 100) / 100)).toEqual([-3, 3]);
    expect(leastMoves([1, 1, 1], [{ a: 0, b: 1, least: 6 }, { a: 1, b: 2, least: 6 }], 200).map((v) => Math.round(v * 100) / 100 + 0)).toEqual([-6, 0, 6]);
    // A box with three times the weight moves by one third.
    expect(leastMoves([3, 1], [{ a: 0, b: 1, least: 8 }], 200).map((v) => Math.round(v * 100) / 100)).toEqual([-2, 6]);
    expect(leastMoves([1, 1], [{ a: 0, b: 1, least: -4 }], 200)).toEqual([0, 0]);
  });

  it("keeps each rule, and no other moves that keep the rules have a smaller sum", () => {
    each("least moves", 200, (int, at) => {
      const rules = Array.from({ length: int(0, 8) }, () => {
        const a = int(0, 4);
        return { a, b: int(a + 1, 5), least: int(-10, 20) };
      }).sort((p, q) => p.b - q.b);
      const cost = (m: readonly number[]): number => m.reduce((s, v) => s + v * v, 0);
      const best = leastMoves([1, 1, 1, 1, 1, 1], rules, 2000);
      for (const r of rules) expect(best[r.b]! - best[r.a]!, `rules ${at}`).toBeGreaterThanOrEqual(r.least - 1e-9);
      // Moves between the best ones and any others that keep the rules also keep the rules, so a smaller sum near by would show.
      const others = pushApart(Array.from({ length: 6 }, () => int(-30, 30)), rules);
      for (const t of [0.01, 0.5, 1]) expect(cost(best.map((v, i) => v + t * (others[i]! - v))), `rules ${at}`).toBeGreaterThanOrEqual(cost(best) - 0.05);
    });
  });
});

describe("the room strategies that move each box alone (WILD-020, WILD-021, EDA-039)", () => {
  it.each(NAMES)("%s makes no overlap on random boards, and gives the same gaps again", (name) => {
    const run = (items: readonly Boxed[], links: readonly RoomLink[]): Gap[] => catalogOperators[name].run({ items, links }, { ...catalogOperators[name].defaults, area: 100 });
    each(`alone ${name}`, 40, (int, at) => {
      const items = randomBoard(int);
      const links = randomLinks(int, items);
      const gaps = run(items, links);
      expect(overlaps(openGaps(items, gaps)), `board ${at}`).toBe(0);
      expect(run(items, links), `board ${at}`).toEqual(gaps);
    });
  });

  it.each(NAMES)("%s keeps the area of the packed board at 1.25, and an empty board stays empty", (name) => {
    const board = packedGridBoard();
    const { run, defaults } = catalogOperators[name];
    const nodes = openGaps(board.nodes, run({ items: board.nodes, links: roomLinks(board) }, defaults));
    expect(area(nodes) / area(board.nodes)).toBeLessThanOrEqual(1.25 + 1e-6);
    expect(area(nodes) / area(board.nodes)).toBeGreaterThan(1.2);
    expect(overlaps(nodes)).toBe(0);
    expect(run({ items: [], links: [] }, defaults)).toEqual([]);
  });
});

/** The numbers of the keep rules in the catalog of ideas. The catalog names these numbers, and a change of one fails here. */
describe("the keep rules of the four operators, against routes with no limit of the area (D23-CATALOG)", () => {
  const free = { area: 100 };
  const read = (graph: ReturnType<typeof packedGridBoard>) => {
    const links = roomLinks(graph);
    return (name: "routes" | "squeeze" | (typeof NAMES)[number]) => {
      const input = { items: graph.nodes, links };
      const gaps =
        name === "routes"
          ? roomDemand(graph.nodes, links)
          : name === "squeeze"
            ? catalogOperators.squeeze.run(input, catalogOperators.squeeze.defaults)
            : name === "seams"
              ? catalogOperators.seams.run(input, { ...catalogOperators.seams.defaults, ...free, seams: 200 })
              : catalogOperators[name].run(input, { ...catalogOperators[name].defaults, ...free } as never);
      const nodes = openGaps(graph.nodes, gaps);
      const mean = (k: "x" | "y"): number => nodes.reduce((s, n, i) => s + n.box[k] - graph.nodes[i]!.box[k], 0) / nodes.length;
      const [dx, dy] = [mean("x"), mean("y")];
      const board = { nodes, edges: graph.edges };
      const lanes = gapLanes(nodes, farLinks(board), { spacing: 4 });
      return {
        M1: area(nodes) / area(graph.nodes),
        M2: roomOrderFaults(graph.nodes, nodes),
        M3: boxDisplacement(graph.nodes, nodes, 1),
        centered: boxDisplacement(graph.nodes, nodes.map((n) => ({ ...n, box: { ...n.box, x: n.box.x - dx, y: n.box.y - dy } })), 1),
        M4: measureBoard(board, 4).laneThrough,
        R12: routeSeparation(lanes.map((x, i) => ({ edge: String(i), points: x.points }))),
      };
    };
  };
  const packed = read(packedGridBoard());
  const routes = packed("routes");

  it("reads the baseline", () => {
    expect([routes.M1.toFixed(3), routes.M2, routes.M3.toFixed(1), routes.centered.toFixed(1), routes.M4, routes.R12.toFixed(3)]).toEqual(["1.504", 0, "196.7", "102.6", 0, "0.450"]);
  });

  it("squeeze: the area falls by 12.7% with no lane in a box, and the lanes come nearer to each other", () => {
    const r = packed("squeeze");
    expect([r.M1.toFixed(3), r.M2, r.M4, r.R12.toFixed(3)]).toEqual(["1.313", 0, 0, "0.744"]);
  });

  it("displace: the boxes move 64% less, and 31% less when the board does not move as a whole", () => {
    const r = packed("displace");
    expect([r.M1.toFixed(3), r.M3.toFixed(1), r.centered.toFixed(1), r.M4]).toEqual(["1.413", "70.6", "70.6", 0]);
    expect(r.M2).toBeGreaterThan(0);
  });

  it("seams: the area and the moves fall, and the boxes lose their alignment", () => {
    const r = packed("seams");
    expect([r.M1.toFixed(3), r.M3.toFixed(1), r.M4]).toEqual(["1.397", "160.9", 0]);
    expect(r.M2).toBeGreaterThan(0);
  });

  it("gusset: the moves fall by 18%, less than the keep rule of 30%", () => {
    const r = packed("gusset");
    expect([r.M1.toFixed(3), r.M3.toFixed(1), r.M4]).toEqual(["1.438", "160.4", 0]);
    expect(r.M2).toBeGreaterThan(0);
  });

  it("displace saves the same share on the nested board", () => {
    const nested = read(nestedGridBoard());
    expect(nested("displace").centered / nested("routes").centered).toBeCloseTo(0.64, 1);
  });
});

describe("the own rules of each strategy", () => {
  const board = packedGridBoard();
  const input = { items: board.nodes, links: roomLinks(board) };

  it("squeeze opens each gap for its lanes at the floor, and at a limit all gaps of an axis have one spacing", () => {
    const { run, defaults } = catalogOperators.squeeze;
    expect(run(input, { ...defaults, floor: 4 })).toEqual(roomDemand(board.nodes, input.links));
    expect(run(input, defaults)).toEqual(roomDemand(board.nodes, input.links, { spacing: 2 }));
    const cut = run(input, { ...defaults, maxGrowth: 0.1 });
    for (const axis of ["x", "y"] as const) {
      const spacing = cut.filter((g) => g.axis === axis && g.need > Math.max(g.width, 8) + 1e-6).map((g) => (g.need - 8) / g.lanes);
      expect(spacing.length).toBeGreaterThan(1);
      expect(Math.max(...spacing) - Math.min(...spacing)).toBeLessThan(1e-9);
      expect(spacing[0]!).toBeLessThan(2);
    }
  });

  it("displace with straight keeps the order and the alignment of the boxes", () => {
    const { run, defaults } = catalogOperators.displace;
    expect(roomOrderFaults(board.nodes, openGaps(board.nodes, run(input, { ...defaults, straight: true })))).toBe(0);
  });

  it("gusset and seams move no box to the left or up", () => {
    for (const name of ["gusset", "seams"] as const)
      for (const g of catalogOperators[name].run(input, catalogOperators[name].defaults as never)) for (const v of Object.values(g.moves ?? {})) expect(v, name).toBeGreaterThan(0);
  });
});
