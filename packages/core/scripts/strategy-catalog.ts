// The runs behind the claims of `strategyCatalog`: each strategy on two small inputs of its step, at its defaults.
// Run from `packages/core`: `node scripts/strategy-catalog.ts` gives one JSON line `{ "<key>": "<hash>" }`. Two processes with the same line show the claim `deterministic`.
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CASES, packedGridBoard } from "../src/cases.ts";
import { curveSpace } from "../src/curves/index.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import type { Graph } from "../src/model.ts";
import { roomLinks } from "../src/room/index.ts";
import { ROUTERS } from "../src/routers/index.ts";
import { buildSections } from "../src/sections.ts";
import { listStrategies, STEPS, type AnyStrategy, type WholeOutput } from "../src/strategies/model.ts";
import { KEYED_STRATEGIES, keyOfStrategy } from "../src/strategies/opt-in.ts";

/** Each strategy that has a key, in the order of the steps. */
export const CATALOG_STRATEGIES: readonly AnyStrategy[] = STEPS.flatMap((step) => listStrategies(KEYED_STRATEGIES, step) as readonly AnyStrategy[]);

const tiny = (): Graph => makeFixture(FIXTURES.find((f) => f.name === "tiny-uniform")!);
const board = (name: string): Graph => CASES.find((c) => c.name === name)!.make();
const corners = (graph: Graph) => ROUTERS.find((r) => r.name === "corners")!.route(graph).routes;

/** The boards of a step. The step `room` gets a packed grid, because its strategies open the gaps between near boxes. */
export function boardsOf(step: AnyStrategy["step"]): Graph[] {
  if (step === "room") return [packedGridBoard()];
  if (step === "curve") return [tiny()];
  return [tiny(), board(step === "group" ? "case-many-groups" : "case-hub-chain")];
}

/** This function runs a strategy on one board of its step. */
export function runOnBoard(s: AnyStrategy, graph: Graph, options?: object): unknown {
  switch (s.step) {
    case "group":
    case "router":
    case "whole":
      return s.run(graph, options);
    case "plugs":
    case "highway":
      return s.run({ graph }, options);
    case "curve": {
      const space = curveSpace(graph.nodes.map((n) => n.box));
      return corners(graph).map((r) => s.run({ points: r.points, space }, options));
    }
    case "room":
      return s.run({ items: graph.nodes, links: roomLinks(graph) }, options);
    case "levels":
      return s.run({ graph, root: buildSections(graph.nodes), routes: corners(graph) }, options);
  }
}

/** The text of an output. A map, a set and a number that JSON cannot hold keep their values in the text. */
function textOfOutput(output: unknown): string {
  return JSON.stringify(output, (_key, value: unknown) => {
    if (value instanceof Map) return { map: [...value] };
    if (value instanceof Set) return { set: [...value] };
    if (typeof value === "number" && !Number.isFinite(value)) return `number ${value}`;
    return Object.is(value, -0) ? "number -0" : value;
  });
}

/** This function gives the hash of the outputs of a strategy on the boards of its step. It keeps each bit of each number. */
export function outputsHash(s: AnyStrategy, options?: object): string {
  const hash = createHash("sha256");
  for (const graph of boardsOf(s.step)) hash.update(textOfOutput(runOnBoard(s, graph, options))).update("\n");
  return hash.digest("hex").slice(0, 16);
}

/**
 * This function tells if a strategy moves the boxes of its board, from a run at the defaults. It gives `undefined` for a curve strategy, because its input has no node.
 * A room strategy gives gaps, and each gap moves the boxes behind it. The board of the step `whole` is in its output.
 */
export function movesNodes(s: AnyStrategy): boolean | undefined {
  if (s.step === "curve") return undefined;
  return boardsOf(s.step).some((graph) => {
    const before = JSON.stringify(graph.nodes);
    const output = runOnBoard(s, graph);
    if (s.step === "room") return (output as readonly unknown[]).length > 0;
    const after = s.step === "whole" ? (output as WholeOutput).graph.nodes : graph.nodes;
    return JSON.stringify(after) !== before;
  });
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.stdout.write(`${JSON.stringify(Object.fromEntries(CATALOG_STRATEGIES.map((s) => [keyOfStrategy(s), outputsHash(s)])))}\n`);
}
