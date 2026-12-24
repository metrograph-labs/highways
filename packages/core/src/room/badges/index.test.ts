import { describe, expect, it } from "vitest";
import { CASES, packedGridBoard } from "../../cases.ts";
import { polylineLength, type Box, type Point } from "../../geom.ts";
import { sharedRouter } from "../../routers/shared.ts";
import { segmentsOf } from "../../segments.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { openGaps, roomDemand, roomLinks, type Boxed } from "../index.ts";
import { area, each, overlaps, randomBoard, randomLinks } from "../moves.test-util.ts";
import { BADGE_SHIFTS, badgeRoom, lineCrossings, placeBadges, type BadgeLine } from "./index.ts";

const covers = (a: Box, b: Box): boolean => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-5;
const holds = (b: Box, p: Point): boolean => p.x > b.x + 1e-5 && p.x < b.x + b.w - 1e-5 && p.y > b.y + 1e-5 && p.y < b.y + b.h - 1e-5;
const badgeAt = (p: Point, side: number): Box => ({ x: p.x - side / 2, y: p.y - side / 2, w: side, h: side });

/** This function gives a line of straight legs along the axes, or a slanted one. */
function randomLine(int: (lo: number, hi: number) => number, id: number): BadgeLine {
  const points = [{ x: int(0, 400), y: int(0, 400) }];
  for (let k = int(1, 4); k > 0; k--) {
    const last = points.at(-1)!;
    const slant = int(0, 4) === 0;
    points.push(slant ? { x: int(0, 400), y: int(0, 400) } : k % 2 ? { x: int(0, 400), y: last.y } : { x: last.x, y: int(0, 400) });
  }
  return { id: `l${id}`, points, count: int(1, 5) };
}

/** This function gives points on a line at each unit of its length, with the distance of each from the middle of the line. */
function samples(points: readonly Point[]): { readonly point: Point; readonly off: number }[] {
  const middle = polylineLength(points) / 2;
  let start = 0;
  return points.slice(1).flatMap((q, i) => {
    const p = points[i]!;
    const length = polylineLength([p, q]);
    const from = start;
    start += length;
    return Array.from({ length: Math.ceil(length) }, (_, k) => ({ point: { x: p.x + ((q.x - p.x) * k) / length, y: p.y + ((q.y - p.y) * k) / length }, off: Math.abs(from + k - middle) }));
  });
}

describe("the places of the count badges (EDA-042)", () => {
  it("cover no box, no crossing and no other badge, and a line without a badge has no free place", () => {
    each("placeBadges", 150, (int, at) => {
      const boxes = randomBoard(int).map((i) => i.box);
      const lines = Array.from({ length: int(1, 12) }, (_, k) => randomLine(int, k));
      const badgeSize = int(8, 24);
      const { badges, missing } = placeBadges(lines, boxes, { badgeSize });
      const crossings = lineCrossings(lines);
      for (const [i, { box, line, shift }] of badges.entries()) {
        const say = `board ${at}, ${line}`;
        expect(boxes.some((b) => covers(box, b)), say).toBe(false);
        expect(crossings.some((p) => holds(box, p)), say).toBe(false);
        expect(badges.some((b, j) => j !== i && covers(box, b.box)), say).toBe(false);
        expect(BADGE_SHIFTS, say).toContain(shift);
      }
      const wide = lines.filter((l) => l.count >= 2 && polylineLength(l.points) > 1e-6).map((l) => l.id);
      expect([...badges.map((b) => b.line), ...missing].sort(), `board ${at}`).toEqual(wide.sort());
      for (const id of missing) {
        const free = samples(lines.find((l) => l.id === id)!.points).some(({ point }) => {
          const box = badgeAt(point, badgeSize);
          return ![...boxes, ...badges.map((b) => b.box)].some((b) => covers(box, b)) && !crossings.some((p) => holds(box, p));
        });
        expect(free, `board ${at}, ${id}`).toBe(false);
      }
    });
  });

  it("are the free places nearest to the middle of a line", () => {
    each("placeBadges nearest", 150, (int, at) => {
      const boxes = randomBoard(int).map((i) => i.box);
      const line = { ...randomLine(int, 0), count: 2 };
      const badge = placeBadges([line], boxes).badges[0];
      if (!badge || badge.shift !== 0) return;
      const center = { x: badge.box.x + 8, y: badge.box.y + 8 };
      const all = samples(line.points);
      const best = Math.min(...all.filter(({ point }) => !boxes.some((b) => covers(badgeAt(point, 16), b))).map((s) => s.off));
      const own = Math.min(...all.filter(({ point }) => polylineLength([point, center]) <= 1).map((s) => s.off));
      expect(own, `board ${at}`).toBeLessThanOrEqual(best + 1);
    });
  });

  it("do not change with the order of the lines", () => {
    each("placeBadges order", 60, (int, at) => {
      const boxes = randomBoard(int).map((i) => i.box);
      const lines = Array.from({ length: 8 }, (_, k) => randomLine(int, k));
      const read = (own: readonly BadgeLine[]): unknown => {
        const { badges, missing } = placeBadges(own, boxes);
        return { badges: badges.map((b) => [b.line, b.shift, b.box.x.toFixed(6), b.box.y.toFixed(6)]), missing };
      };
      expect(read([...lines].reverse()), `board ${at}`).toEqual(read(lines));
    });
  });

  it("start at the middle, slide off a box, and move to the side where the line has no free point", () => {
    const line = { id: "a", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], count: 3 };
    const at = (boxes: Box[]): unknown => placeBadges([line], boxes).badges.map((b) => [b.box.x + 8, b.box.y + 8, b.shift]);
    expect(at([])).toEqual([[50, 0, 0]]);
    expect(at([{ x: 45, y: -5, w: 20, h: 10 }])).toEqual([[37, 0, 0]]);
    // A long box 6 units above the line: the badge goes down by a quarter of its side.
    expect(at([{ x: -50, y: -26, w: 200, h: 20 }])).toEqual([[50, 4, 0.25]]);
    expect(placeBadges([line], [{ x: -50, y: -50, w: 200, h: 100 }])).toEqual({ badges: [], missing: ["a"] });
    expect(placeBadges([line], [], { minCount: 4 })).toEqual({ badges: [], missing: [] });
  });
});

describe("the room strategy badges (EDA-042)", () => {
  it("opens a gap to the side of a badge when a short shared line goes across it", () => {
    // Two edges go through a gap of 10. A badge needs a line of its own length between the two boxes.
    const pair = [
      { id: "up", box: { x: 0, y: 0, w: 600, h: 40 } },
      { id: "down", box: { x: 0, y: 50, w: 600, h: 40 } },
    ];
    const needs = (count: number, badgeSize: number): number[] => badgeRoom(pair, [{ source: "up", target: "down", count }], { gutter: 2, badgeSize }).map((g) => g.need);
    expect(needs(1, 24)).toEqual([10]);
    expect(needs(2, 8)).toEqual([10]);
    expect(needs(2, 16)).toEqual([16]);
    expect(needs(2, 24)).toEqual([24]);
    const line = (h: number): BadgeLine => ({ id: "l", points: [{ x: 300, y: 40 }, { x: 300, y: 40 + h }], count: 2 });
    const boxes = (h: number): Box[] => [pair[0]!.box, { ...pair[1]!.box, y: 40 + h }];
    expect(placeBadges([line(10)], boxes(10)).missing).toEqual(["l"]);
    expect(placeBadges([line(16)], boxes(16)).missing).toEqual([]);
  });

  it("asks for the room of routes or more, moves no box over another, and gives the same gaps again", () => {
    let acted = 0;
    each("badges", 60, (int, at) => {
      const items = randomBoard(int);
      const links = randomLinks(int, items).map((l) => ({ ...l, count: int(1, 3) }));
      const room = { gutter: 4, spacing: 2 };
      const from = roomDemand(items, links, room);
      const gaps = badgeRoom(items, links, { ...room, badgeSize: 24 });
      expect(gaps.map((g) => [g.axis, g.at, g.width]), `board ${at}`).toEqual(from.map((g) => [g.axis, g.at, g.width]));
      expect(gaps.every((g, i) => g.need === from[i]!.need || (g.need === 24 && from[i]!.need < 24)), `board ${at}`).toBe(true);
      expect(overlaps(openGaps(items, gaps)), `board ${at}`).toBe(0);
      expect(badgeRoom(items, links, { ...room, badgeSize: 24 }), `board ${at}`).toEqual(gaps);
      if (gaps.some((g, i) => g.need > from[i]!.need)) acted++;
    });
    expect(acted).toBeGreaterThan(0);
  });

  it("runs from the registry", () => {
    const board = packedGridBoard();
    const links = roomLinks(board);
    expect(catalogOperators.badges.run({ items: board.nodes, links }, catalogOperators.badges.defaults)).toEqual(badgeRoom(board.nodes, links));
    expect(checkOptions(catalogOperators.badges, { badgeSize: 24, minCount: 3 })).toEqual([]);
    expect(badgeRoom([], [])).toEqual([]);
  });
});

/** The numbers of the keep rule in the catalog of ideas. The catalog names these numbers, and a change of one fails here. */
describe("the keep rule of badges on the case boards", () => {
  const boards = [...CASES.map((c) => ({ name: c.name, board: c.make() })), { name: "packed-grid", board: packedGridBoard() }];
  /** The lines with no free place on the given board, and on the board of `badges`. */
  const READS: Readonly<Record<string, readonly string[]>> = {
    "case-dense-groups": ["5 of 159", "1 of 124"],
    "case-hub-chain": ["0 of 30", "0 of 30"],
    "case-many-groups": ["25 of 92", "2 of 86"],
    "packed-grid": ["0 of 0", "0 of 79"],
  };
  const router = sharedRouter({ name: "shared-all" });

  it.each(boards)("$name: no badge is over a box or a badge, and the board is the board of routes", ({ name, board }) => {
    const links = roomLinks(board);
    const routes = openGaps(board.nodes, roomDemand(board.nodes, links));
    const nodes = openGaps(board.nodes, badgeRoom(board.nodes, links));
    expect(area(nodes) / area(routes)).toBe(1);
    const read = (items: readonly Boxed[]): string => {
      const lines = segmentsOf(router.route({ nodes: [...items], edges: board.edges })).segments.map((s) => ({ id: s.id, points: s.points, count: s.count }));
      const boxes = items.map((i) => i.box);
      const { badges, missing } = placeBadges(lines, boxes);
      expect(badges.filter((b, i) => boxes.some((o) => covers(b.box, o)) || badges.some((o, j) => j !== i && covers(b.box, o.box)))).toEqual([]);
      return `${missing.length} of ${badges.length + missing.length}`;
    };
    expect([read(board.nodes), read(nodes)]).toEqual(READS[name]);
  });
});
