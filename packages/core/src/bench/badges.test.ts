import { describe, expect, it } from "vitest";
import { CASES } from "../cases.ts";
import { polylineLength, type Point } from "../geom.ts";
import { placeBadges, type BadgeLine } from "../room/badges/index.ts";
import { sharedRouter } from "../routers/shared.ts";
import { segmentsOf } from "../segments.ts";
import { measureBadges } from "./badges.ts";

const square = (x: number, y: number) => ({ box: { x: x - 8, y: y - 8, w: 16, h: 16 } });

/** This function gives the point at the half of the length of a line. */
function middle(points: readonly Point[]): Point {
  let left = polylineLength(points) / 2;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1]!, points[i]!];
    const length = polylineLength([p, q]);
    if (length > 0 && left <= length) return { x: p.x + ((q.x - p.x) * left) / length, y: p.y + ((q.y - p.y) * left) / length };
    left -= length;
  }
  return points[0]!;
}

describe("measureBadges (EDA-042)", () => {
  it("counts each badge with a fault one time, and a badge that only touches has no fault", () => {
    const lines: BadgeLine[] = [
      { id: "a", points: [{ x: 0, y: 50 }, { x: 200, y: 50 }], count: 2 },
      { id: "b", points: [{ x: 100, y: 0 }, { x: 100, y: 100 }], count: 2 },
    ];
    const boxes = [{ x: 0, y: 0, w: 20, h: 45 }, { x: 0, y: 55, w: 20, h: 45 }];
    expect(measureBadges(lines, boxes, [square(28, 50), square(44, 50), square(100, 50)])).toEqual({ badges: 3, onBox: 0, onBadge: 0, onCrossing: 1 });
    expect(measureBadges(lines, boxes, [square(20, 50), square(30, 50), square(108, 50)])).toEqual({ badges: 3, onBox: 1, onBadge: 2, onCrossing: 0 });
  });

  it("finds faults for badges at the middle of their lines, and none for the places of placeBadges, on case-many-groups", () => {
    const graph = CASES.find((c) => c.name === "case-many-groups")!.make();
    const lines = segmentsOf(sharedRouter({ name: "shared-all" }).route(graph)).segments.map((s): BadgeLine => ({ id: s.id, points: s.points, count: s.count }));
    const boxes = graph.nodes.map((n) => n.box);
    const half = lines.filter((l) => l.count >= 2).map((l) => square(middle(l.points).x, middle(l.points).y));
    const naive = measureBadges(lines, boxes, half);
    expect(naive.onBox).toBeGreaterThan(20);
    const { badges } = placeBadges(lines, boxes);
    expect(badges.length).toBeGreaterThan(50);
    expect(measureBadges(lines, boxes, badges)).toEqual({ badges: badges.length, onBox: 0, onBadge: 0, onCrossing: 0 });
  });
});
