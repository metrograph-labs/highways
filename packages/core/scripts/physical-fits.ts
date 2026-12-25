/**
 * The physical methods at each step of the grammar (D23-PHYSICAL): the operators that move something with forces.
 * A step where no method fits has the reason.
 * The test `physical-fits.test.ts` compares this table with the registry, the idea records and the verdict snapshots. So a new verdict or a new step without a row fails.
 */
import type { Step } from "../src/strategies/model.ts";

/**
 * Where the verdict of an operator is. `snapshot` is a row of `docs/research/verdicts/`. `local` is a row of a local screen in `docs/research/verdicts/local/`. `run` is the CI run in the record of its idea.
 * `section` is a section of `docs/research/CATALOG.md`. `waits` tells that no screen has read the operator.
 */
export type VerdictPlace = "snapshot" | "local" | "run" | "section" | "waits";

/** One physical operator of a step. */
export interface PhysicalOperator {
  /** The name of the operator in its step. */
  readonly name: string;
  /** What moves, and what pulls or pushes it. */
  readonly forces: string;
  readonly verdict: VerdictPlace;
}

/** The physical methods of a step. A step has one operator or more, or the reason for none. */
export interface PhysicalFit {
  readonly operators: readonly PhysicalOperator[];
  readonly reason?: string;
}

/** The physical methods of each step. */
export const PHYSICAL_FITS: Readonly<Record<Step, PhysicalFit>> = {
  group: {
    operators: [],
    reason:
      "A grouping rule gives a tree of sections, and no box or point moves in it. The forces of these methods need a place that can move. The layout of the boxes is the input, so springs between boxes belong to a layout engine. `foam` and `spots` take only the pattern of a physical system: equal cells and even spots.",
  },
  plugs: { operators: [{ name: "charges", forces: "The plugs of a side repel each other, and a spring pulls each plug to its facing place.", verdict: "snapshot" }] },
  router: {
    operators: [
      { name: "repel", forces: "The boxes and the other routes push the straight lines, and springs keep them smooth.", verdict: "section" },
      { name: "springs", forces: "Springs smooth the routes of `shared`, and the boxes push the points.", verdict: "section" },
      { name: "nudge", forces: "The parallel legs of the routes push each other to even gaps.", verdict: "section" },
      { name: "stress", forces: "Each route pulls toward its straight line, and two near bends push apart.", verdict: "local" },
    ],
  },
  highway: {
    operators: [
      { name: "fdeb", forces: "The points of near edges attract each other, and the boxes push them.", verdict: "snapshot" },
      { name: "divided", forces: "The points of near edges attract each other, and edges of opposite directions keep a distance.", verdict: "snapshot" },
      { name: "mingle", forces: "Two edges merge when the ink falls. The merge goes from many small bundles to few large ones.", verdict: "snapshot" },
      { name: "kdeeb", forces: "Each point climbs the density of the edges.", verdict: "snapshot" },
      { name: "sbeb", forces: "Each point moves to the skeleton of the shape of its group.", verdict: "snapshot" },
      { name: "slots", forces: "A spring pulls each edge to a lane slot of the nearest highway.", verdict: "snapshot" },
      { name: "currents", forces: "Two wires with a current in the same direction attract each other.", verdict: "snapshot" },
    ],
  },
  levels: { operators: [{ name: "anchor", forces: "One spring pulls each point of a link to its own way, and one spring pulls it to the link of the level before it.", verdict: "local" }] },
  curve: {
    operators: [
      { name: "elastic", forces: "The curve is an elastic band, and the boxes push it.", verdict: "run" },
      { name: "rod", forces: "The curve is an elastic rod, and its bending energy falls.", verdict: "local" },
    ],
  },
  room: { operators: [{ name: "springs", forces: "Each gap pushes for the room of its lanes, and one spring on each axis pulls the board together.", verdict: "local" }] },
  whole: {
    operators: [
      { name: "fireflies", forces: "The lanes that cross pull the phases of their neighbours together.", verdict: "snapshot" },
      { name: "moats", forces: "Disks grow round the ends until they touch, and the walls between them grow at the same speed.", verdict: "snapshot" },
    ],
  },
};
