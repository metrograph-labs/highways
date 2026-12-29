import { boundsOf, type Margin, type Region, type RunEnv } from "@mark1russell7/layout-contract";
import type { Edge, Graph, Node, Port, Side } from "../../model.ts";
import { documentHash, round3 } from "./hash.ts";

/** The side of a port in an input file. The router calls the same sides `north`, `east`, `south` and `west`. */
export type LayoutSide = "top" | "right" | "bottom" | "left";

/** A port of a box in an input file. */
export interface LayoutPort {
  /** The id of the port. */
  readonly id: string;
  /** The side of the box. Without it and without `x` and `y`, the router picks the side. */
  readonly side?: LayoutSide;
  /** The fixed place of the port, from the top-left corner of the box. The router does not move a port with `x` and `y`. */
  readonly x?: number;
  /** The fixed place of the port, from the top side of the box. */
  readonly y?: number;
  /** The fixed place of the port on its `side`: a fraction from 0 to 1. The start is the top end or the left end of the side. */
  readonly along?: number;
}

/** A point of a region: `[x, y]`. The y axis points down. */
export type RegionPoint = readonly [number, number];

/**
 * An area of the plane: the type `Region` of the contract. The y axis points down. A ring of a polygon closes itself.
 * The router reads only the bounding box of a region. The measure `through` reads the true shape of a node.
 */
export type { Region };

/** The facts of the computer of a run: the type `RunEnv` of the contract. */
export type { RunEnv };

/** An area that the boxes and the routes must not use. The router uses the bounding box of its region as a box without edges. */
export interface LayoutObstacle {
  /** The id of the obstacle. */
  readonly id: string;
  /** The area of the obstacle. */
  readonly region: Region;
  /** The cost to move the obstacle. Only the packer reads it. */
  readonly move?: { readonly cost: number };
}

/** A box of an input file. */
export interface LayoutBox {
  /** The id of the box. */
  readonly id: string;
  /** The width of the box. */
  readonly w: number;
  /** The height of the box. */
  readonly h: number;
  /** The position of the top-left corner. The packer writes it. The router reads it. */
  readonly x?: number;
  /** The y coordinate of the top side. The packer writes it. The router reads it. */
  readonly y?: number;
  /** The id of the box that holds this box. */
  readonly parent?: string;
  /** The group of the box. */
  readonly group?: string;
  /** This value is `true` when the box is an obstacle: the packer keeps its `x` and `y`. `false` is the same as no value. The router ignores it. */
  readonly locked?: boolean;
  /** The reading order that the caller wants. The router ignores it. */
  readonly rank?: number;
  /** The ports of the box. */
  readonly ports?: readonly LayoutPort[];
  /** The shape of the box, relative to the top-left corner of the box. The router ignores it and uses `w` and `h` as the bounding box. */
  readonly shape?: Region;
  /** The ring around the box: a number, or `top`, `right`, `bottom` and `left`. No box and no route goes into it, apart from the stub of a plug (`Node.margin`). */
  readonly margin?: Margin;
  /** The soft ring around the box, in the form of `margin`. The router `around` keeps out of it when that is cheap (`Node.orbit`). */
  readonly orbit?: Margin;
  /** With `true`, the packer can turn the box by 90 degrees. The file holds the turned box, so the router ignores it. */
  readonly turnable?: boolean;
  /** The free data of the node. The grouping rule `keys` reads `data.group`. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/** An edge of an input file. `sourcePort` and `targetPort` name a port of the box at that end. */
export interface LayoutEdge {
  /** The id of the edge. */
  readonly id: string;
  /** The id of the box where the edge starts. */
  readonly source: string;
  /** The id of the box where the edge stops. */
  readonly target: string;
  /** The id of the port at the source. Without it, the router picks the place. */
  readonly sourcePort?: string;
  /** The id of the port at the target. Without it, the router picks the place. */
  readonly targetPort?: string;
  /** The free data of the edge. The grouping rules read it. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/** The change of a variant against its base input. */
export type LayoutChange = "add" | "remove" | "resize" | "reorder" | "packed";

/** The origin of an input: `made-up`, `published:<set>` or `known-best:<construction>`. */
export type LayoutSource = "made-up" | `published:${string}` | `known-best:${string}`;

/** The generator of an input. The same name, version, parameters and seed give the same file, byte for byte. */
export interface LayoutGenerator {
  /** The name of the generator. */
  readonly name: string;
  /** The version of the generator. */
  readonly version: number;
  /** The parameters of the generator. */
  readonly params: Readonly<Record<string, unknown>>;
  /** The seed of the generator. */
  readonly seed: number;
}

/**
 * The cell of an input in the taxonomy of the corpus, with one value for each dimension.
 * The packer reads the first six dimensions. The router reads the last four.
 */
export interface LayoutCell {
  /** The sides of the container that are fixed or free. */
  readonly containerSize?: "fixed" | "freeHeight" | "freeWidth" | "freeAspect" | "freeArea";
  /** The shape of the container. */
  readonly containerShape?: "rect" | "convex" | "polygon" | "circle" | "ellipse" | "holes";
  /** The arrangement of the obstacles. */
  readonly obstacles?: "none" | "center" | "scattered" | "wall" | "corridors" | "touching" | "edge";
  /** The spread of the sizes of the boxes. */
  readonly sizes?: "identical" | "uniform" | "heavyTail" | "bimodal" | "extremeAspect" | "nearIdentical";
  /** The number of boxes, as an order of size. */
  readonly count?: "1" | "10" | "100" | "1k" | "10k";
  /** The arrival of the boxes: all at once, one by one, or as changes of a layout. */
  readonly mode?: "offline" | "online" | "incremental";
  /** The number of edges for each box, in three steps. */
  readonly edgeDensity?: "sparse" | "medium" | "dense";
  /** The pattern of the edges. */
  readonly edgeShape?: "random" | "clustered" | "hubChain" | "longRange" | "tree" | "bundled";
  /** The groups of the boxes: none, one level, or groups in groups. */
  readonly groups?: "none" | "flat" | "nested";
  /** The freedom of the ports: free, on given sides, or at fixed points. */
  readonly ports?: "free" | "sides" | "fixed";
  /** The key of each edge in `data.collection`, as the dimension `edgeKey` of the contract gives it. */
  readonly edgeKey?: "none" | "random" | "cluster";
  /** The shape kinds of the boxes: one kind, or `mixed` for more kinds. Without it, each box is a `rect`. */
  readonly itemShape?: "rect" | "polygon" | "circle" | "free" | "mixed";
}

/** The outer rectangle of a packing. The router ignores it. */
export interface LayoutContainer {
  /** The width of the container. */
  readonly w?: number;
  /** The height of the container. */
  readonly h?: number;
  /** `none`: the packer picks the size. `width`: the width stays. `height`: the height stays. `size`: the width and the height stay. */
  readonly fixed: "none" | "width" | "height" | "size";
  /** The ratio `w / h` that the packer aims for. */
  readonly aspect?: number;
  /** The shape of the container. */
  readonly shape?: Region;
  /** The free space between the container and the boxes. Only the packer reads it. */
  readonly inset?: number;
  /** The weight of the `aspect` for the packer. */
  readonly aspectWeight?: number;
}

/** The identity of an input in a set: the set, the family, the seed, and the base of a variant. */
export interface LayoutInputHead {
  /** The id: `<set>/<family>/s<seed>`. */
  readonly id: string;
  /** The id of the set that has the input. */
  readonly set: string;
  /** The name of the family of the input. */
  readonly family: string;
  /** The seed of the input. */
  readonly seed: number;
  /** The id of the base input of a variant. The stability measures compare the run on the variant with the run on its base. */
  readonly base?: string;
  /** The change from the base input to this variant. */
  readonly change?: LayoutChange;
  /** The place of the input in a change sequence. */
  readonly step?: number;
  /** The generator of the input. The default is `null`: a hand-made input. */
  readonly generator?: LayoutGenerator | null;
  /** The origin of the input. The default is `made-up`. */
  readonly source?: LayoutSource;
  /** The cell of the input in the taxonomy of the corpus. */
  readonly cell?: LayoutCell;
}

/**
 * An input file of the form `layout-input/1`. The packer and the router read the same files.
 * The file `docs/LAYOUT-RECORDS.md` gives the form. The repository `packing` keeps a twin of that document.
 */
export interface LayoutInput extends LayoutInputHead {
  /** The name of the format of the input. */
  readonly schema: "layout-input/1";
  /** The origin of the input. The data of this repository is made-up, because the repository is public. */
  readonly source: LayoutSource;
  /** The generator of the input, or `null` for a hand-made input. */
  readonly generator: LayoutGenerator | null;
  /** The first 16 hex characters of the SHA-256 of the canonical file without this field. `documentHash` calculates it. */
  readonly hash: string;
  /** The outer rectangle of the packing. */
  readonly container?: LayoutContainer;
  /** The space between two boxes. The router ignores it. */
  readonly gap?: number;
  /** The areas that the boxes and the routes must not use. */
  readonly obstacles?: readonly LayoutObstacle[];
  /** The boxes of the input. */
  readonly boxes: readonly LayoutBox[];
  /** The edges between the boxes. */
  readonly edges: readonly LayoutEdge[];
}

/** One run of one strategy on one input and one seed: a line of the form `layout-record/1`. */
export interface LayoutRecord {
  /** The name of the format of the record. */
  readonly schema: "layout-record/1";
  /** `pack`, `route` or `joint`. The screen of this package writes `route`. */
  readonly stage: "pack" | "route" | "joint";
  /** The step that the strategy implements. */
  readonly step: string;
  /** The name of the strategy. */
  readonly strategy: string;
  /** The options of the run: the defaults of the strategy with the options of the caller. A function is the text `function:<name>`. */
  readonly options: Readonly<Record<string, unknown>>;
  /** The corpus version, for example `screen-v1`. */
  readonly corpus: string;
  /** The id of the input. */
  readonly input: string;
  /** The `hash` of the input file. */
  readonly inputHash: string;
  /** The id of the set of the input. */
  readonly set: string;
  /** The seed of the input. */
  readonly seed: number;
  /** The number of nodes of the input. */
  readonly nodes: number;
  /** The number of edges of the input. */
  readonly edges: number;
  /** The measures, by the names of `MEASURES`. A measure without a finite value is not in the record. */
  readonly measures: Readonly<Record<string, number>>;
  /** The count of the breaks of each hard rule. A good run has 0 for each rule. */
  readonly hard: Readonly<Record<string, number>>;
  /** The tolerance of each hard rule of the run, for example `{ through: 0.5 }`. */
  readonly tolerance?: Readonly<Record<string, number>>;
  /** This value is `true` when two runs on the same input give the same output. The contract 0.3 gives `null` for a skipped record. Highways writes only `true` or `false`. */
  readonly deterministic: boolean | null;
  /** The id of the prediction of this run, from the predictions file. */
  readonly prediction?: string;
  /** The time of the run, in milliseconds. With `msRuns`, it is their median, or the larger middle time of an even count. Only the times of CI compare. */
  readonly ms: number;
  /** The time of each timed repeat, in milliseconds, in the order of the runs. A record of one timed run has no such list. */
  readonly msRuns?: readonly number[];
  /** The commit of the code that made the record. */
  readonly commit?: string;
  /** The reason when the strategy did not run, for example an input over its `maxNodes`. Then the record has no measures. */
  readonly skipped?: string;
  /**
   * The first 16 hex characters of the SHA-256 of the output in the highways form (ACTIVATION). `resultHash` gives it for a router.
   * Two records with the same hash have the same output, at the precision `RECORD_EPS`.
   */
  readonly outputHash?: string;
  /** The facts of the computer of the run. A skipped record has none, because nothing ran. */
  readonly env?: RunEnv;
  /** The facts of the stages of the run. The trace measures `move.<name>` count the own move of the strategy (ACTIVATION). */
  readonly trace?: readonly RecordTrace[];
}

/**
 * This function gives the sum of the breaks of the hard rule `no-pass-through` of a strategy over its records.
 * The value is an absolute count. It has no floor and no base, so a verdict "not worse than the base" does not hide it.
 */
export function passThroughs(records: readonly LayoutRecord[], strategy: string): number {
  return records.reduce((n, r) => n + (r.strategy === strategy ? (r.hard["no-pass-through"] ?? 0) : 0), 0);
}

/** The facts of one stage of a run, as the `StageTrace` of the contract: its id, its time and its trace measures. */
export interface RecordTrace {
  /** The id of the stage. */
  readonly id: string;
  /** The time of the stage, in milliseconds. */
  readonly ms?: number;
  /** The trace measures of the stage, by name. */
  readonly measures?: Readonly<Record<string, number>>;
}

/** The comparison of a prediction. Without it, `<=` applies to a measure where lower is better, and `>=` to the other measures. */
export type PredictionOp = "<" | "<=" | "=" | ">=" | ">";

/** A prediction about a run: one line of a predictions file. A commit adds the file before the run starts. */
export interface LayoutPrediction {
  /** The name of the format of the line. */
  readonly schema?: "layout-prediction/1";
  /** The id of the prediction. A record names it. */
  readonly id: string;
  /** The name of the strategy. */
  readonly strategy: string;
  /** The id of the set. */
  readonly set: string;
  /** The id of one input. Without it, the prediction is about the median of the measure over the set. */
  readonly input?: string;
  /** The name of the measure, from `MEASURES`. */
  readonly measure: string;
  /** The value that the prediction compares with. */
  readonly expected: number;
  /** The comparison of the measured value with `expected`. */
  readonly op?: PredictionOp;
  /** The reason for the prediction. */
  readonly reason: string;
}

const TO_FILE: Readonly<Record<Side, LayoutSide>> = { north: "top", east: "right", south: "bottom", west: "left" };
const TO_MODEL: Readonly<Record<LayoutSide, Side>> = { top: "north", right: "east", bottom: "south", left: "west" };

/** This function gives the side of a box that holds a point, relative to the top-left corner of the box. */
function sideAt(p: { x: number; y: number }, w: number, h: number): LayoutSide {
  const d: [LayoutSide, number][] = [
    ["top", Math.abs(p.y)],
    ["right", Math.abs(w - p.x)],
    ["bottom", Math.abs(h - p.y)],
    ["left", Math.abs(p.x)],
  ];
  return d.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

/** This function gives 0 for -0, because JSON writes -0 as 0. Then a file and the graph that it comes from hold the same numbers. */
const num = round3;

function portToFile(p: Port, n: Node): LayoutPort {
  if (p.along !== undefined) return { id: p.id, ...(p.side ? { side: TO_FILE[p.side] } : {}), along: p.along };
  const side = p.side ? TO_FILE[p.side] : p.at ? sideAt(p.at, n.box.w, n.box.h) : undefined;
  return { id: p.id, ...(side ? { side } : {}), ...(p.at ? { x: num(p.at.x), y: num(p.at.y) } : {}) };
}

function portToModel(p: LayoutPort): Port {
  if (p.along !== undefined) return { id: p.id, ...(p.side ? { side: TO_MODEL[p.side] } : {}), along: p.along };
  if (p.x !== undefined && p.y !== undefined) return { id: p.id, at: { x: p.x, y: p.y } };
  return { id: p.id, ...(p.side ? { side: TO_MODEL[p.side] } : {}) };
}

/**
 * This function writes a graph as an input file of the form `layout-input/1`, with its hash.
 * A fixed plug gets `x`, `y` and the side that holds it. A plug with `along` keeps its `side` and `along`. `inputGraph` reads the file back.
 *
 * `obstacles` names the nodes that go into the field `obstacles`, with their shape or their box as the region. Without it, each node is a box.
 * `inputGraph` puts the obstacles after the boxes. Thus a graph with its obstacles last comes back in the same order.
 */
export function graphInput(graph: Graph, head: LayoutInputHead, obstacles: readonly string[] = []): LayoutInput {
  const blocked = new Set(obstacles);
  const boxes = graph.nodes.filter((n) => !blocked.has(n.id)).map(
    (n): LayoutBox => ({
      id: n.id,
      w: num(n.box.w),
      h: num(n.box.h),
      x: num(n.box.x),
      y: num(n.box.y),
      ...(n.parent !== undefined ? { parent: n.parent } : {}),
      ...(n.ports ? { ports: n.ports.map((p) => portToFile(p, n)) } : {}),
      ...(n.shape !== undefined ? { shape: n.shape } : {}),
      ...(n.margin !== undefined ? { margin: n.margin } : {}),
      ...(n.orbit !== undefined ? { orbit: n.orbit } : {}),
      ...(n.data ? { data: n.data } : {}),
    }),
  );
  const areas = graph.nodes.filter((n) => blocked.has(n.id)).map((n): LayoutObstacle => {
    const x = num(n.box.x);
    const y = num(n.box.y);
    return { id: n.id, region: n.shape !== undefined ? shiftRegion(n.shape, x, y) : { kind: "rect", x, y, w: num(n.box.w), h: num(n.box.h) } };
  });
  const edges = graph.edges.map(
    (e): LayoutEdge => ({
      id: e.id,
      source: e.source.node,
      target: e.target.node,
      ...(e.source.port !== undefined ? { sourcePort: e.source.port } : {}),
      ...(e.target.port !== undefined ? { targetPort: e.target.port } : {}),
      ...(e.data ? { data: e.data } : {}),
    }),
  );
  const body = {
    schema: "layout-input/1" as const,
    id: head.id,
    set: head.set,
    family: head.family,
    seed: head.seed,
    ...(head.base !== undefined ? { base: head.base } : {}),
    ...(head.change !== undefined ? { change: head.change } : {}),
    ...(head.step !== undefined ? { step: head.step } : {}),
    source: head.source ?? "made-up",
    generator: head.generator ?? null,
    ...(head.cell !== undefined ? { cell: head.cell } : {}),
    ...(areas.length > 0 ? { obstacles: areas } : {}),
    boxes,
    edges,
  };
  return { ...body, hash: documentHash(body) };
}

/** This function moves a region by `dx` and `dy`. The contract has no such function. */
function shiftRegion(region: Region, dx: number, dy: number): Region {
  if (region.kind === "rect") return { ...region, x: region.x + dx, y: region.y + dy };
  if (region.kind === "circle" || region.kind === "ellipse") return { ...region, cx: region.cx + dx, cy: region.cy + dy };
  const ring = (r: readonly RegionPoint[]): RegionPoint[] => r.map((p) => [p[0] + dx, p[1] + dy] as const);
  return { kind: "polygon", points: ring(region.points), ...(region.holes !== undefined ? { holes: region.holes.map(ring) } : {}) };
}

/**
 * This function gives the bounding box of a region: the smallest box that holds it.
 */
export function regionBounds(region: Region): { x: number; y: number; w: number; h: number } {
  return boundsOf(region);
}

/**
 * The fields of an input that `inputGraph` reads. A contract input, for example the result of `applyPack`, has these fields.
 * Without `edges`, the input has no edges.
 */
export type RouteInput = Pick<LayoutInput, "id" | "boxes" | "obstacles"> & { readonly edges?: LayoutInput["edges"] };

/**
 * This function reads the graph of the router from an input file. The router reads the positions, the margins, the orbits, the ports, the parents, the edges and the data.
 * Each obstacle becomes a node without edges, with the bounding box of its region, after the boxes.
 * The router ignores the other fields of the packer: `container`, `gap`, `locked`, `rank`, the `shape` of a box and the `move` of an obstacle.
 * A box without `x` and `y` is an error.
 */
export function inputGraph(input: RouteInput): Graph {
  const nodes = input.boxes.map((b): Node => {
    if (b.x === undefined || b.y === undefined) throw new Error(`The box "${b.id}" of the input "${input.id}" has no position. The router needs a placed input.`);
    return {
      id: b.id,
      box: { x: b.x, y: b.y, w: b.w, h: b.h },
      ...(b.ports ? { ports: b.ports.map(portToModel) } : {}),
      ...(b.data ? { data: b.data } : {}),
      ...(b.parent !== undefined ? { parent: b.parent } : {}),
      ...(b.shape !== undefined ? { shape: b.shape } : {}),
      ...(b.margin !== undefined ? { margin: b.margin } : {}),
      ...(b.orbit !== undefined ? { orbit: b.orbit } : {}),
    };
  });
  for (const o of input.obstacles ?? []) {
    const box = regionBounds(o.region);
    nodes.push({ id: o.id, box, ...(o.region.kind === "rect" ? {} : { shape: shiftRegion(o.region, -box.x, -box.y) }) });
  }
  const edges = (input.edges ?? []).map(
    (e): Edge => ({
      id: e.id,
      source: { node: e.source, ...(e.sourcePort !== undefined ? { port: e.sourcePort } : {}) },
      target: { node: e.target, ...(e.targetPort !== undefined ? { port: e.targetPort } : {}) },
      ...(e.data ? { data: e.data } : {}),
    }),
  );
  return { nodes, edges };
}

/**
 * This function writes an input file as text: the keys in sorted order, and one box or one edge on each line.
 * `JSON.parse` of the text gives the input again.
 */
export function formatInput(input: LayoutInput): string {
  const o = input as unknown as Record<string, unknown>;
  const keys = Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort();
  const lines = keys.map((k) => {
    const v = o[k];
    if (Array.isArray(v)) return `  ${JSON.stringify(k)}: [${v.length === 0 ? "]" : `\n${v.map((x) => `    ${canonical(x)}`).join(",\n")}\n  ]`}`;
    return `  ${JSON.stringify(k)}: ${canonical(v)}`;
  });
  return `{\n${lines.join(",\n")}\n}\n`;
}

/** This function writes a value as canonical JSON with a space after each colon and comma, for a line of a file. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(", ")}]`;
  const o = value as Record<string, unknown>;
  const keys = Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}: ${canonical(o[k])}`).join(", ")}}`;
}

/** This function writes records as JSON Lines: one record on each line. */
export function recordLines(records: readonly LayoutRecord[]): string {
  return records.map((r) => JSON.stringify(r) + "\n").join("");
}

/** This function reads JSON Lines. It ignores an empty line. */
export function parseLines<T>(text: string): T[] {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as T);
}

/**
 * This function gives a copy of a value that JSON keeps.
 * A function becomes the text `function:<name>`, and a number that is not finite becomes its text.
 */
export function jsonSafe(value: unknown): unknown {
  if (typeof value === "function") return `function:${(value as { name?: string }).name || "anonymous"}`;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value instanceof Set) return [...value].map(jsonSafe);
  if (value instanceof Map) return Object.fromEntries([...value].map(([k, v]) => [String(k), jsonSafe(v)]));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = jsonSafe(v);
  return out;
}
