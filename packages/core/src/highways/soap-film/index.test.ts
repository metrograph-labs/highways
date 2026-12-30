import { describe, expect, it } from "vitest";
import { dist, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import { WayFinder } from "../../ways.ts";
import { branchCost } from "../fan-tree.ts";
import { branchedTree } from "../branched/index.ts";
import { box, fan, targetSets } from "../fixtures.test-util.ts";
import { filmLength, filmPaths, soapFilm, soapFilmPlan, SOAP_FILM_DEFAULTS, type Film } from "./index.ts";

/** This function gives the film of the points, with the first point as the root, around the boxes of `graph`. */
const film = (pins: readonly Point[], passes = 20, graph: Pick<Graph, "nodes"> = { nodes: [] }): Film =>
  soapFilm({ finder: new WayFinder(graph.nodes), root: pins[0]!, goals: pins.slice(1) }, passes);

/** This function gives the least angle in degrees between two links of each point of a film. */
function leastAngles(f: Film): number[] {
  return f.points.flatMap((p, i) => {
    const rays = [...f.near[i]!].map((j) => f.points[j]!).filter((q) => dist(p, q) > 1e-6);
    const angles = rays.flatMap((a, k) => rays.slice(k + 1).map((b) => (Math.acos(Math.max(-1, Math.min(1, ((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) / (dist(p, a) * dist(p, b))))) * 180) / Math.PI));
    return angles.length === 0 ? [] : [Math.min(...angles)];
  });
}

describe("the highway strategy soap-film (NAT-025)", () => {
  it("gives the shortest tree of a square: the side times 1 + √3", () => {
    const square = [[0, 0], [300, 0], [300, 300], [0, 300]].map(([x, y]) => ({ x: x!, y: y! }));
    expect(filmLength(film(square)) / 300).toBeCloseTo(1 + Math.sqrt(3), 2);
    // The tree with no joint has three sides.
    expect(filmLength(film(square, 0)) / 300).toBeCloseTo(3, 9);
  });

  it("has no angle under 120 degrees, and saves length on the tree with no joint", () => {
    for (const goals of targetSets(40)) {
      const pins = [{ x: 0, y: 0 }, ...goals];
      const settled = film(pins, 400);
      // A joint near a pin comes to its place slowly, so this test gives the film many passes.
      expect(Math.min(...leastAngles(settled))).toBeGreaterThan(119);
      const [short, plain] = [filmLength(settled), filmLength(film(pins, 0))];
      expect(short).toBeLessThanOrEqual(plain + 1e-6);
      // No tree is shorter than √3 / 2 times the shortest tree with no joint (Du and Hwang, 1992).
      expect(short).toBeGreaterThanOrEqual((Math.sqrt(3) / 2) * plain - 1e-6);
    }
  });

  it("is shorter than the tree of `branched` with alpha 0 on most fans", () => {
    const sets = targetSets(60);
    const shorter = sets.filter((goals) => filmLength(film([{ x: 0, y: 0 }, ...goals])) <= branchCost(branchedTree({ x: 0, y: 0 }, goals, 0), 0) + 1e-6);
    expect(shorter.length).toBeGreaterThanOrEqual(0.9 * sets.length);
  });

  it("keeps each link out of the boxes, and joins the root to each goal", () => {
    const wall = { nodes: [{ id: "w", box: box(200, -300, 40, 600) }] };
    const pins = [{ x: 0, y: 0 }, { x: 500, y: -80 }, { x: 500, y: 80 }, { x: 420, y: 0 }];
    const f = film(pins, 20, wall);
    const { obstacles, margin } = new WayFinder(wall.nodes);
    const paths = filmPaths(f, 3);
    paths.forEach((p, i) => {
      expect([p![0], p!.at(-1)]).toEqual([pins[0], pins[i + 1]]);
      expect(obstacles.clearPath(p!, margin / 2)).toBe(true);
    });
  });

  it("gives a highway for the edges of one source", () => {
    expect(soapFilmPlan({ graph: fan }, SOAP_FILM_DEFAULTS).highways.length).toBeGreaterThan(0);
  });
});
