/**
 * The physical methods at each step of the grammar (D23-PHYSICAL): the table of the steps and the six methods.
 * Each cell has one operator or more, or the reason that the method does not fit the step.
 * `node scripts/physical-fits.ts` writes the counts of the table to `scripts/data/physical-fits/record.json`, and the site reads them for `kpi.json`.
 * The test `physical-fits.test.ts` compares this table with the registry, the idea records and the verdict snapshots. So a new verdict, or a cell with no operator and no reason, fails.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import type { Step } from "../src/strategies/model.ts";

/**
 * Where the verdict of an operator is. `snapshot` is a row of `docs/research/verdicts/`. `local` is a row of a local screen in `docs/research/verdicts/local/`. `run` is the CI run in the record of its idea.
 * `section` is a section of `docs/research/CATALOG.md`. `waits` tells that no screen has read the operator.
 */
export type VerdictPlace = "snapshot" | "local" | "run" | "section" | "waits";

/**
 * The physical methods, in the order of the columns of the table.
 *
 * - `multilevel` works on a coarse form first and then on finer forms.
 * - `skeleton` uses the middle line between things, or the line where growing fronts meet.
 * - `repulsion` pushes things apart, and `springs` pulls them to a place or to each other.
 * - `divided` keeps the two directions of a road apart.
 * - `nudge` gives parallel things even gaps and keeps their order.
 */
export const PHYSICAL_METHODS = ["multilevel", "skeleton", "repulsion", "springs", "divided", "nudge"] as const;

/** One physical method. */
export type PhysicalMethod = (typeof PHYSICAL_METHODS)[number];

/** One physical operator of a step. */
export interface PhysicalOperator {
  /** The name of the operator in its step. */
  readonly name: string;
  /** The methods that the operator uses. Each one gives the operator to one cell of the table. */
  readonly methods: readonly PhysicalMethod[];
  /** What moves, and what pulls or pushes it. */
  readonly forces: string;
  readonly verdict: VerdictPlace;
}

/** The physical methods of a step: its operators, and the reason for each method that has none. */
export interface PhysicalFit {
  readonly operators: readonly PhysicalOperator[];
  readonly reasons: Readonly<Partial<Record<PhysicalMethod, string>>>;
}

/** The physical methods of each step. */
export const PHYSICAL_FITS: Readonly<Record<Step, PhysicalFit>> = {
  group: {
    operators: [
      { name: "leiden", methods: ["multilevel"], forces: "The groups merge from small communities to large ones, and each level keeps the borders of the level below it.", verdict: "local" },
      { name: "agglomerative", methods: ["multilevel"], forces: "The two nearest groups merge again and again, and each cut of the merge tree is one level.", verdict: "local" },
      { name: "hub-springs", methods: ["repulsion", "springs"], forces: "Springs pull the hub of each section to its boxes and to the far ends of its edges, and the hubs push each other apart.", verdict: "local" },
    ],
    reasons: {
      skeleton: "A place on the middle line gives a hub more room from the boxes, and no more than that. The router `sections` then moves each hub to the nearest free corner of a box, so this room is lost.",
      divided: "A grouping rule gives a tree of sections with one hub for each section. The tree has no edges with a direction, so there are no two directions to keep apart.",
      nudge: "Nudging gives even gaps to parallel legs. A tree of sections has no legs, and the boxes are the input of the board, so no gap can change.",
    },
  },
  plugs: {
    operators: [
      { name: "charges", methods: ["repulsion", "springs"], forces: "The plugs of a side repel each other, and a spring pulls each plug to its facing place.", verdict: "snapshot" },
      { name: "justify", methods: ["nudge"], forces: "The plugs of a side keep their order and move the least distance to a minimum gap.", verdict: "snapshot" },
      { name: "spread", methods: ["nudge"], forces: "The plugs of a side share its length with even gaps, in the order of their far ends.", verdict: "snapshot" },
      { name: "divided", methods: ["divided"], forces: "The edges that leave a box and the edges that come in push to two halves of a side.", verdict: "local" },
    ],
    reasons: {
      multilevel: "The plugs of one side have one coordinate each, and there are few of them. `charges` finds the rest state directly, so coarse steps first save no work.",
      skeleton: "The skeleton of a side is its middle point. All plugs at one point is the plug rule `side`, and the plugs of a side must have a gap between them.",
    },
  },
  router: {
    operators: [
      { name: "multilevel", methods: ["multilevel", "repulsion", "springs"], forces: "The forces of `repel` move few long legs first, and then more short legs.", verdict: "local" },
      { name: "skeleton", methods: ["skeleton"], forces: "Each bend of `shared` moves to the middle line between the boxes.", verdict: "local" },
      { name: "repel", methods: ["repulsion", "springs"], forces: "The boxes and the other routes push the straight lines, and springs keep them smooth.", verdict: "section" },
      { name: "springs", methods: ["springs", "repulsion"], forces: "Springs smooth the routes of `shared`, and the boxes push the points.", verdict: "section" },
      { name: "nudge", methods: ["nudge"], forces: "The parallel legs of the routes push each other to even gaps.", verdict: "section" },
      { name: "stress", methods: ["springs", "repulsion"], forces: "Each route pulls toward its straight line, and two near bends push apart.", verdict: "local" },
      { name: "adam", methods: ["repulsion"], forces: "The free legs of `shared` move away from near legs and boxes, with a seeded sample of the pairs.", verdict: "snapshot" },
    ],
    reasons: {
      divided: "The split of two directions needs a shared way to split, and the step `highway` makes the shared ways. The operator `highway/divided` splits them there, before the routes exist.",
    },
  },
  highway: {
    operators: [
      { name: "fdeb", methods: ["springs", "repulsion"], forces: "The points of near edges attract each other, and the boxes push them.", verdict: "snapshot" },
      { name: "divided", methods: ["divided"], forces: "Each highway with two-way traffic splits into two carriageways, one for each direction.", verdict: "snapshot" },
      { name: "two-way", methods: ["divided"], forces: "The lanes of each highway sort by the direction of their edges.", verdict: "snapshot" },
      { name: "mingle", methods: ["multilevel"], forces: "Two edges merge when the ink falls. The merge goes from many small bundles to few large ones.", verdict: "snapshot" },
      { name: "nested", methods: ["multilevel"], forces: "Each zoom level splits the edge clusters of the level above it, so the highways nest.", verdict: "snapshot" },
      { name: "kdeeb", methods: ["springs"], forces: "Each point climbs the density of the edges, as if the near edges pull it.", verdict: "snapshot" },
      { name: "sbeb", methods: ["skeleton"], forces: "Each point moves to the skeleton of the shape of its group.", verdict: "snapshot" },
      { name: "areas", methods: ["skeleton"], forces: "Each group of edges is one area around the longest path of the skeleton of its shape.", verdict: "snapshot" },
      { name: "grassfire", methods: ["skeleton"], forces: "Fronts start at the boxes and meet on the middle line of each gap, and the highways run there.", verdict: "snapshot" },
      { name: "slots", methods: ["springs"], forces: "A spring pulls each edge to a lane slot of the nearest highway.", verdict: "snapshot" },
      { name: "currents", methods: ["springs"], forces: "Two wires with a current in the same direction attract each other.", verdict: "snapshot" },
    ],
    reasons: {
      nudge: "Each leg of a highway is a legal way of the corner graph, and a nudge moves a leg off it. The lanes give the gaps in a highway, and `router/nudge` gives the even gaps after the routes exist.",
    },
  },
  levels: {
    operators: [
      { name: "anchor", methods: ["springs", "multilevel"], forces: "One spring pulls each point of a link to its own way, and one spring pulls it to the link of the level before it.", verdict: "local" },
      { name: "follow", methods: ["multilevel"], forces: "The search of each link reads the ways of a coarser level, and a leg outside them costs more.", verdict: "local" },
      { name: "venation", methods: ["skeleton"], forces: "The links run on a neighbour graph of the items, as the veins of a leaf do.", verdict: "snapshot" },
      { name: "repel", methods: ["repulsion"], forces: "The groups and the other links push each link, and springs keep it smooth.", verdict: "local" },
      { name: "divided", methods: ["divided"], forces: "The two links of a pair of groups move to two sides of a road, one for each direction.", verdict: "local" },
      { name: "nudge", methods: ["nudge"], forces: "The parallel legs of the links push each other to even gaps.", verdict: "local" },
    ],
    reasons: {},
  },
  curve: {
    operators: [
      { name: "elastic", methods: ["springs", "repulsion"], forces: "The curve is an elastic band, and the boxes push it.", verdict: "run" },
      { name: "rod", methods: ["springs"], forces: "The curve is an elastic rod, and its bending energy falls.", verdict: "local" },
    ],
    reasons: {
      multilevel: "A curve rounds one route with few bends, and each bend is near its own place already. A coarse pass has no far moves to make, so it saves no work.",
      skeleton: "A curve must stay near the lane that the router gives. The middle line between the boxes is a way for a route, so `router/skeleton` moves the bends before the curve.",
      divided: "A curve operator gets the points of one lane and the boxes. It does not get the lane of the other direction, and the lanes have their gap before the curve.",
      nudge: "A curve operator gets one lane at a time, so it cannot compare the gaps between lanes. The lanes and `router/nudge` set these gaps before the curve.",
    },
  },
  room: {
    operators: [
      { name: "levels", methods: ["multilevel"], forces: "The far zoom levels open their gaps first, and each box moves with its parent.", verdict: "local" },
      { name: "springs", methods: ["springs", "repulsion"], forces: "Each gap pushes for the room of its lanes, and one spring on each axis pulls the board together.", verdict: "local" },
      { name: "displace", methods: ["repulsion"], forces: "The lanes push each box by the least distance that gives them their room.", verdict: "local" },
      { name: "squeeze", methods: ["nudge"], forces: "The lanes of a gap move nearer together before the gap opens.", verdict: "local" },
    ],
    reasons: {
      skeleton: "A room operator gives the width of each gap between two rows or two columns. Each gap is already the middle line between its boxes, so a skeleton gives the same gaps.",
      divided: "A gap needs the width of all its lanes. The width is the same for one group of lanes and for two groups by direction, so the split changes no result of this step.",
    },
  },
  whole: {
    operators: [
      { name: "fireflies", methods: ["springs"], forces: "The settings of `shared` are fireflies: a brighter setting pulls the others, and the pull falls with the distance.", verdict: "snapshot" },
      { name: "moats", methods: ["skeleton"], forces: "Discs grow round the ends of the edges until they touch, as the fronts of a skeleton do. Their growth is the floor of the ink.", verdict: "snapshot" },
    ],
    reasons: {
      multilevel: "A whole operator picks or searches the settings of a full drawing, and a drawing has no coarse form of its own. The coarse steps are in `highway`, `router`, `levels` and `room`.",
      repulsion: "A push between two drawings has no meaning, because only one drawing stays. The pushes between boxes, routes and plugs are in the steps that move them.",
      divided: "The two directions of an edge are a fact of one shared way. The operators of `plugs`, `highway` and `levels` split them, and each whole strategy can use these steps.",
      nudge: "Even gaps are a fact of the lanes and the legs of one drawing. The operators of `plugs`, `router`, `levels` and `room` set them, and each whole strategy can use these steps.",
    },
  },
};

/** One cell of the table: the operators of a method at a step, or the reason for none. */
export interface PhysicalCell {
  readonly step: Step;
  readonly method: PhysicalMethod;
  readonly operators: readonly string[];
  readonly reason?: string;
}

/** This function gives the cells of the table, step by step. */
export function physicalCells(fits: Readonly<Record<string, PhysicalFit>> = PHYSICAL_FITS): PhysicalCell[] {
  return Object.entries(fits).flatMap(([step, { operators, reasons }]) =>
    PHYSICAL_METHODS.map((method) => {
      const reason = reasons[method];
      return { step: step as Step, method, operators: operators.filter((o) => o.methods.includes(method)).map((o) => o.name), ...(reason === undefined ? {} : { reason }) };
    }),
  );
}

/** This function gives the faults of the table: a cell with no operator and no full reason, and a cell with the two. */
export function cellFaults(cells: readonly PhysicalCell[]): string[] {
  return cells.flatMap(({ step, method, operators, reason }) => {
    const at = `${step} and ${method}`;
    if (operators.length > 0) return reason === undefined ? [] : [`${at}: the cell has an operator and a reason.`];
    return reason === undefined ? [`${at}: the cell has no operator and no reason.`] : reason.length > 80 ? [] : [`${at}: the reason is too short.`];
  });
}

/** The record of the counts of the table. */
export interface PhysicalRecord {
  readonly schema: "physical-fits/1";
  /** The physical operators of each step. */
  readonly operators: Readonly<Record<string, number>>;
  /** The cells of the table with an operator, and the cells with a reason. */
  readonly filled: number;
  readonly reasons: number;
}

/** The file of the record. */
export const PHYSICAL_RECORD_URL = new URL("data/physical-fits/record.json", import.meta.url);

/** This function gives the record of the counts of the table. */
export function physicalRecord(): PhysicalRecord {
  const cells = physicalCells();
  const filled = cells.filter((c) => c.operators.length > 0).length;
  return { schema: "physical-fits/1", operators: Object.fromEntries(Object.entries(PHYSICAL_FITS).map(([step, fit]) => [step, fit.operators.length])), filled, reasons: cells.length - filled };
}

if (import.meta.main) {
  mkdirSync(new URL("./", PHYSICAL_RECORD_URL), { recursive: true });
  writeFileSync(PHYSICAL_RECORD_URL, `${JSON.stringify(physicalRecord(), null, 2)}\n`);
  console.table(physicalCells().map((c) => ({ step: c.step, method: c.method, cell: c.operators.join(", ") || c.reason })));
}
