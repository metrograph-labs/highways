/**
 * The variants of a strategy. A transform takes one strategy and gives a new strategy of the same step, with the name `<name>+<suffix>`.
 * A variant is not an operator of its own. It counts only when the distinctness gate finds a new output (`docs/research/CATALOG.md`).
 *
 * The five kinds of transforms:
 * - `metric`: the strategy sees the nodes in other coordinates, so its cells and lines have another shape.
 * - `neighbors`: the strategy reads another graph of near points.
 * - `edge-order`: the strategy gets the edges in another order.
 * - `repair`: a pass after the strategy repairs the breaks of the hard rules.
 * - `cost-term`: the search of the ways has one more term in its cost.
 */
import { center } from "../geom.ts";
import { nodeBounds } from "../groups/kd/index.ts";
import type { HighwayInput } from "../highways/model.ts";
import { backboneLinks } from "../levels/venation/index.ts";
import type { Edge, Graph, Node } from "../model.ts";
import { EDGE_ORDERS, inEdgeOrder, orderEdges, type EdgeOrder } from "../order/index.ts";
import { repairResult } from "../repair/index.ts";
import type { Section } from "../sections.ts";
import { checkOptions, optionDefaults } from "../strategies/options.ts";
import { defineStrategy, type AnyStrategy, type LevelInput, type PlugInput, type Step, type StepInput, type StepOutput, type Strategy } from "../strategies/model.ts";

/** The kinds of the transforms. */
export type VariantKind = "metric" | "neighbors" | "edge-order" | "repair" | "cost-term";

/** The kinds of `VariantKind`, in the order of the record. */
export const VARIANT_KINDS: readonly VariantKind[] = ["metric", "neighbors", "edge-order", "repair", "cost-term"];

/** One transform of a strategy. */
export interface VariantTransform {
  readonly kind: VariantKind;
  /** The suffix of the name of each variant, after a plus sign. */
  readonly suffix: string;
  /** One sentence that tells what the transform changes. */
  readonly describe: string;
  /** The steps whose strategies the transform takes. */
  readonly steps: readonly Step[];
  /** This method gives the variant of a strategy, or `undefined` when the transform changes nothing in it. */
  readonly apply: (strategy: AnyStrategy) => AnyStrategy | undefined;
}

/** One variant, with the strategy that it comes from. */
export interface Variant {
  readonly kind: VariantKind;
  /** The name of the strategy before the transform. */
  readonly operator: string;
  readonly strategy: AnyStrategy;
}

/** The other coordinates of a metric transform. `diamond` turns the plane by 45 degrees. `rank` gives each center its place in the order of each axis. */
export type VariantMetric = "diamond" | "rank";

/** The steps whose strategies read the edges of a graph. */
const EDGE_STEPS: readonly Step[] = ["group", "plugs", "router", "highway", "levels", "whole"];

/** The steps whose strategies find ways through the corner graph with the options of `WayOptions`. */
const WAY_STEPS: readonly Step[] = ["router", "highway"];

/** This function gives a strategy with a new name, a longer description, other defaults and another method `run`. */
function derived<S extends Step>(
  strategy: Strategy<S>,
  suffix: string,
  text: string,
  run: (input: StepInput<S>, options: object) => StepOutput<S>,
  more: object = {},
): AnyStrategy {
  return defineStrategy<S, object>({
    step: strategy.step,
    name: `${strategy.name}+${suffix}`,
    describe: `${strategy.describe} ${text}`,
    defaults: { ...strategy.defaults, ...more },
    ...(strategy.schema === undefined ? {} : { schema: strategy.schema }),
    ...(strategy.maxNodes === undefined ? {} : { maxNodes: strategy.maxNodes }),
    run,
  }) as unknown as AnyStrategy;
}

/** This function gives the nodes with their centers in the coordinates of a metric. Each box keeps its size, and the ranks have the mean node size as their step. */
export function metricNodes(nodes: readonly Node[], metric: VariantMetric): Node[] {
  const at = nodes.map((n) => center(n.box));
  const place = (x: readonly number[], y: readonly number[]): Node[] => nodes.map((n, i) => ({ ...n, box: { ...n.box, x: x[i]! - n.box.w / 2, y: y[i]! - n.box.h / 2 } }));
  if (metric === "diamond") {
    return place(
      at.map((p) => (p.x - p.y) * Math.SQRT1_2),
      at.map((p) => (p.x + p.y) * Math.SQRT1_2),
    );
  }
  const unit = nodes.reduce((sum, n) => sum + Math.max(n.box.w, n.box.h), 0) / Math.max(1, nodes.length);
  const ranks = (values: readonly number[]): number[] => {
    const place = new Map([...new Set(values)].sort((a, b) => a - b).map((v, i) => [v, i * unit] as const));
    return values.map((v) => place.get(v)!);
  };
  return place(ranks(at.map((p) => p.x)), ranks(at.map((p) => p.y)));
}

/** This function gives the tree with the bounding box of the nodes as the cell of each section, because a cell in other coordinates has no place on the board. */
function onBoard(root: Section, nodes: readonly Node[]): Section {
  return { ...root, cell: nodeBounds(root.nodes.map((i) => nodes[i]!)), children: root.children.map((c) => onBoard(c, nodes)) };
}

/** This function gives a grouping strategy that sees the nodes in the coordinates of a metric. The groups come back as groups of the nodes on the board. */
export function metricVariant(strategy: Strategy<"group">, metric: VariantMetric): AnyStrategy {
  const text = metric === "diamond" ? "It splits the plane along the diagonals." : "It splits the order of the nodes on each axis, not their distances.";
  return derived(strategy, metric, text, (graph, o) => onBoard(strategy.run({ ...graph, nodes: metricNodes(graph.nodes, metric) }, o), graph.nodes));
}

/** This function gives the graph with one more edge for each link of the Gabriel graph of the node centers. A pair of nodes with an edge gets no second edge. */
export function withNeighborEdges(graph: Graph): Graph {
  const pair = (a: string, b: string): string => JSON.stringify(a < b ? [a, b] : [b, a]);
  const known = new Set(graph.edges.map((e) => pair(e.source.node, e.target.node)));
  const ids = new Set(graph.edges.map((e) => e.id));
  const more: Edge[] = [];
  for (const [i, j] of backboneLinks(graph.nodes.map((n) => center(n.box)), "gabriel")) {
    const [source, target] = [graph.nodes[i]!.id, graph.nodes[j]!.id];
    if (known.has(pair(source, target))) continue;
    let id = `near:${source}:${target}`;
    while (ids.has(id)) id = `${id}+`;
    ids.add(id);
    more.push({ id, source: { node: source }, target: { node: target } });
  }
  return { ...graph, edges: [...graph.edges, ...more] };
}

/** This function gives a grouping strategy that also reads the links of near nodes as edges. A strategy that reads no edge gives the same groups. */
export function neighborVariant(strategy: Strategy<"group">): AnyStrategy {
  return derived(strategy, "gabriel", "It also reads each link of the Gabriel graph of the nodes as an edge.", (graph, o) => strategy.run(withNeighborEdges(graph), o));
}

/** This function gives a strategy with another default of one option. It gives `undefined` when that value is the default already, or when the schema of the strategy refuses it. */
function optionVariant(strategy: AnyStrategy, suffix: string, key: string, value: unknown, text: string): AnyStrategy | undefined {
  const inner = strategy as Strategy<Step, Record<string, unknown>>;
  if (optionDefaults(inner)[key] === value || checkOptions(inner, { [key]: value }).length > 0) return undefined;
  return derived(inner, suffix, text, (input, o) => inner.run(input, o), { [key]: value });
}

/**
 * This function gives a strategy that gets the edges in an order of `EdgeOrder`. The routes and the plugs come back in the order of the input edges.
 * It takes a strategy of a step with a graph. For another step, it gives `undefined`.
 */
export function edgeOrderVariant(strategy: AnyStrategy, order: EdgeOrder): AnyStrategy | undefined {
  const text = order === "stable" ? "The edges go in a stable order: by a hash of their ids." : `The ${order === "short" ? "shortest" : "longest"} edges go first.`;
  switch (strategy.step) {
    case "group":
      return derived(strategy, order, text, (graph, o) => strategy.run(orderEdges(graph, order), o));
    case "router":
      return derived(strategy, order, text, (graph, o) => {
        const result = strategy.run(orderEdges(graph, order), o);
        return { ...result, routes: inEdgeOrder(graph, result.routes) };
      });
    case "whole":
      return derived(strategy, order, text, (graph, o) => {
        const out = strategy.run(orderEdges(graph, order), o);
        return { graph: { ...out.graph, edges: graph.edges }, result: { ...out.result, routes: inEdgeOrder(graph, out.result.routes) } };
      });
    case "plugs":
      return derived(strategy, order, text, (input: PlugInput, o) => inEdgeOrder(input.graph, strategy.run({ ...input, graph: orderEdges(input.graph, order) }, o)));
    case "highway":
      return derived(strategy, order, text, (input: HighwayInput, o) => strategy.run({ ...input, graph: orderEdges(input.graph, order) }, o));
    case "levels":
      return derived(strategy, order, text, (input: LevelInput, o) => strategy.run({ ...input, graph: orderEdges(input.graph, order) }, o));
    default:
      return undefined;
  }
}

/** This function gives a router or a whole strategy with one repair step (RULE-046) after it. For another step, it gives `undefined`, because its output has no routes. */
export function repairVariant(strategy: AnyStrategy): AnyStrategy | undefined {
  const text = "Then one repair step fixes the breaks of the hard rules.";
  if (strategy.step === "router") return derived(strategy, "repair", text, (graph, o) => repairResult(graph, strategy.run(graph, o)).result);
  if (strategy.step === "whole") {
    return derived(strategy, "repair", text, (graph, o) => {
      const out = strategy.run(graph, o);
      return { ...out, result: repairResult(out.graph, out.result).result };
    });
  }
  return undefined;
}

/** The numbers of neighbours of each corner that the transforms `k4` and `k16` set. The default of `WayOptions` is 8. */
const CORNER_NEIGHBORS: readonly number[] = [4, 16];

/** The cost of each link of the transform `links`, in units of the board. It is approximately the half of a small box. */
const LINK_COST = 20;

/** The transforms, by their kinds. */
export const VARIANT_TRANSFORMS: readonly VariantTransform[] = [
  ...(["diamond", "rank"] as const).map(
    (metric): VariantTransform => ({
      kind: "metric",
      suffix: metric,
      describe: metric === "diamond" ? "The plane turns by 45 degrees." : "Each center goes to its place in the order of each axis.",
      steps: ["group"],
      apply: (s) => (s.step === "group" ? metricVariant(s, metric) : undefined),
    }),
  ),
  {
    kind: "neighbors",
    suffix: "gabriel",
    describe: "A grouping rule also reads the Gabriel graph of the nodes. A backbone of the level links is the Gabriel graph.",
    steps: ["group", "levels"],
    apply: (s) => {
      if (s.step === "group") return neighborVariant(s);
      return s.step === "levels" && "backbone" in s.defaults ? optionVariant(s, "gabriel", "backbone", "gabriel", "Its backbone is the Gabriel graph.") : undefined;
    },
  },
  ...CORNER_NEIGHBORS.map(
    (k): VariantTransform => ({
      kind: "neighbors",
      suffix: `k${k}`,
      describe: `Each corner of the corner graph links to its ${k} nearest visible corners.`,
      steps: WAY_STEPS,
      apply: (s) => (WAY_STEPS.includes(s.step) ? optionVariant(s, `k${k}`, "k", k, `Each corner links to ${k} near corners.`) : undefined),
    }),
  ),
  ...EDGE_ORDERS.map(
    (order): VariantTransform => ({
      kind: "edge-order",
      suffix: order,
      describe: order === "stable" ? "The edges go in the order of a hash of their ids." : `The ${order === "short" ? "shortest" : "longest"} edges go first.`,
      steps: EDGE_STEPS,
      apply: (s) => edgeOrderVariant(s, order),
    }),
  ),
  { kind: "repair", suffix: "repair", describe: "One repair step fixes the breaks of the hard rules.", steps: ["router", "whole"], apply: repairVariant },
  {
    kind: "cost-term",
    suffix: "links",
    describe: `Each link between two corners costs ${LINK_COST} more than its length, so a way has fewer corners.`,
    steps: WAY_STEPS,
    apply: (s) => (WAY_STEPS.includes(s.step) ? optionVariant(s, "links", "linkCost", LINK_COST, "Each corner of a way costs more.") : undefined),
  },
];

/** This function gives the variants of a strategy: one for each transform that takes its step and changes something in it. */
export function variantsOf(strategy: AnyStrategy, transforms: readonly VariantTransform[] = VARIANT_TRANSFORMS): Variant[] {
  return transforms.flatMap((t) => {
    const made = t.steps.includes(strategy.step) ? t.apply(strategy) : undefined;
    return made === undefined ? [] : [{ kind: t.kind, operator: strategy.name, strategy: made }];
  });
}
