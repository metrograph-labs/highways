// The runs behind the claims of `strategyCatalog`: each strategy on small inputs of its step, at its defaults.
// Run from `packages/core`: `node scripts/strategy-catalog.ts` gives one JSON line `{ "<key>": "<hash>" }`. Two processes with the same line show the claim `deterministic`.
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CASES, packedGridBoard } from "../src/cases.ts";
import { exactBoard } from "../src/bench/screen/exact-set.ts";
import { census } from "../src/census.test-util.ts";
import { curveSpace } from "../src/curves/index.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import type { Graph } from "../src/model.ts";
import { MEMBER_FORMS, portfolioMember } from "../src/portfolio/members.ts";
import { roomLinks } from "../src/room/index.ts";
import { ROUTERS } from "../src/routers/index.ts";
import { buildSections } from "../src/sections.ts";
import { MEMBER_STEP } from "../src/strategies/catalog.ts";
import { listStrategies, STEPS, type AnyStrategy, type WholeOutput } from "../src/strategies/model.ts";
import { KEYED_STRATEGIES, keyOfStrategy } from "../src/strategies/opt-in.ts";

/** Each strategy that has a key, in the order of the steps. */
export const CATALOG_STRATEGIES: readonly AnyStrategy[] = STEPS.flatMap((step) => listStrategies(KEYED_STRATEGIES, step) as readonly AnyStrategy[]);

/** Each entry of the catalog with its live strategy, by key: the strategies with a key, then the members of the router `portfolio`. */
export const CATALOG_ENTRIES: ReadonlyMap<string, AnyStrategy> = new Map([
  ...CATALOG_STRATEGIES.map((s) => [keyOfStrategy(s), s] as const),
  ...Object.keys(MEMBER_FORMS).map((name) => [`${MEMBER_STEP}/${name}`, portfolioMember(name) as AnyStrategy] as const),
]);

const tiny = (): Graph => makeFixture(FIXTURES.find((f) => f.name === "tiny-uniform")!);
const board = (name: string): Graph => CASES.find((c) => c.name === name)!.make();
const corners = (graph: Graph) => ROUTERS.find((r) => r.name === "corners")!.route(graph).routes;

/**
 * The boards of a step. The step `room` gets a packed grid, because its strategies open the gaps between near boxes.
 * A step that routes edges gets a board of 40 boxes in clusters. It shows more changes of an option than `tiny-uniform` and `case-hub-chain` together, in half of the time.
 * The census job runs the three boards, and a process that a test starts reads the same variable.
 */
export function boardsOf(step: AnyStrategy["step"]): Graph[] {
  if (step === "room") return [packedGridBoard()];
  if (step === "curve") return [tiny()];
  return step === "group" ? [tiny(), board("case-many-groups")] : [exactBoard("clustered", 40, 1), ...census([tiny(), board("case-hub-chain")], [])];
}

/**
 * The boards of an entry of the catalog. A member of the router `portfolio` is a router or a plan of another entry, and that entry runs on the boards of its step.
 * So the main check runs a member on a board of 12 boxes. The census job runs it on each board of the step.
 */
export function boardsOfEntry(key: string, s: AnyStrategy): Graph[] {
  return key.startsWith(`${MEMBER_STEP}/`) ? census(boardsOf(s.step), [exactBoard("clustered", 12, 1)]) : boardsOf(s.step);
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

/** The facts of one run of a strategy on the boards of its step. */
export interface RunFacts {
  /** The hash of the outputs. It keeps each bit of each number. */
  readonly hash: string;
  /**
   * It is true when the strategy moves the boxes of a board. It is `undefined` for a curve strategy, because its input has no node.
   * A room strategy gives gaps, and each gap moves the boxes behind it. The board of the step `whole` is in its output.
   */
  readonly moves: boolean | undefined;
}

/** This function starts a strategy one time on each board of `boards`. The hash and the owner of the positions come from the same outputs. */
export function runFacts(s: AnyStrategy, boards: readonly Graph[], options?: object): RunFacts {
  const hash = createHash("sha256");
  let moves = false;
  for (const graph of boards) {
    const before = JSON.stringify(graph.nodes);
    const output = runOnBoard(s, graph, options);
    hash.update(textOfOutput(output)).update("\n");
    if (s.step === "room") moves ||= (output as readonly unknown[]).length > 0;
    else moves ||= JSON.stringify(s.step === "whole" ? (output as WholeOutput).graph.nodes : graph.nodes) !== before;
  }
  return { hash: hash.digest("hex").slice(0, 16), moves: s.step === "curve" ? undefined : moves };
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.stdout.write(`${JSON.stringify(Object.fromEntries([...CATALOG_ENTRIES].map(([key, s]) => [key, runFacts(s, boardsOfEntry(key, s)).hash])))}\n`);
}
