// Throwaway. The time of the room read, old code against new code, in one process, with an A/A arm.
import { mkdirSync, writeFileSync } from "node:fs";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_V3, screenInputs } from "../src/bench/screen/set.ts";
import { highwaysRegistry } from "../src/families/index.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import * as neu from "../src/lane-room.ts";
import * as old from "../src/lane-room-old.ts";
import { outerGraph, type Graph } from "../src/model.ts";
import { sectionsRouter } from "../src/routers/index.ts";
import { Obstacles } from "../src/visibility.ts";
import { cpus } from "node:os";

const median = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
const reg = highwaysRegistry();
const SECTIONS = sectionsRouter({ name: "sections" });
const TREE = sectionsRouter({ name: "sections-tree", stretch: Infinity, maxNodes: 100_000 });
const LARGEST = { cols: 24, rows: 16, nodes: 60, edges: 120 };

const screen = screenInputs(SCREEN_V3)
  .map((input, i) => ({ id: `screen-${i}-${input.family}`, graph: outerGraph(inputGraph(input)) }))
  .sort((a, b) => b.graph.nodes.length - a.graph.nodes.length || a.id.localeCompare(b.id))
  .slice(0, 6);
const boards: { id: string; graph: Graph; router: typeof SECTIONS }[] = [
  { id: "large-clustered", graph: makeFixture(FIXTURES.find((f) => f.name === "large-clustered")!), router: TREE },
  ...[59, 1068, 2077].map((seed) => ({ id: `maze-${seed}`, graph: reg.generate("maze", seed, LARGEST as never).graph, router: SECTIONS })),
  ...screen.map((b) => ({ ...b, router: SECTIONS })),
];

const lines: string[] = [`CPU ${cpus()[0]?.model}. Each arm: median ms of 9 rounds, in turn.`];
for (const b of boards) {
  const t0 = performance.now();
  const result = b.router.route(b.graph);
  const routeMs = performance.now() - t0;
  const ways = result.runs ?? [];
  const obstacles = new Obstacles(b.graph.nodes, 180);
  const arms: Record<string, () => unknown> = {
    oldAll: () => old.withLaneRoom(ways, obstacles),
    newAll: () => neu.withLaneRoom(ways, obstacles),
    newAll2: () => neu.withLaneRoom(ways, obstacles),
    oldAlong: () => ways.map((w) => old.laneRoom(w.points, obstacles)),
    newAlong: () => ways.map((w) => neu.laneRoom(w.points, obstacles)),
  };
  const names = Object.keys(arms);
  const times: Record<string, number[]> = Object.fromEntries(names.map((n) => [n, []]));
  for (let round = 0; round < 9; round++) {
    for (let i = 0; i < names.length; i++) {
      const name = names[(i + round) % names.length]!;
      const t = performance.now();
      arms[name]!();
      times[name]!.push(performance.now() - t);
    }
  }
  const [o, n] = [old.withLaneRoom(ways, obstacles), neu.withLaneRoom(ways, obstacles)];
  let exact = 0;
  let near = 0;
  let worst = 0;
  for (let i = 0; i < o.length; i++) {
    for (const side of ["left", "right"] as const) {
      const d = Math.abs(o[i]!.room![side] - n[i]!.room![side]);
      if (d > 0) exact++;
      if (d > 1e-9) near++;
      worst = Math.max(worst, d);
    }
  }
  const m = (name: string): string => median(times[name]!).toFixed(1);
  lines.push(
    `${b.id}: nodes ${b.graph.nodes.length}, ways ${ways.length}, legs ${ways.reduce((s, w) => s + w.points.length - 1, 0)}, route ${routeMs.toFixed(0)} ms; ` +
      `all old ${m("oldAll")} new ${m("newAll")} again ${m("newAll2")}; along old ${m("oldAlong")} new ${m("newAlong")}; ` +
      `sides that differ at all ${exact}, over 1e-9 ${near}, worst ${worst}`,
  );
  console.log(lines[lines.length - 1]);
}
mkdirSync("out", { recursive: true });
writeFileSync("out/join-cost.md", `${lines.join("\n")}\n`);
