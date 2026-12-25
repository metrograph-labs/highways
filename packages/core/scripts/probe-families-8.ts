// The probe of FAMILIES-WEEKLY batch 8: the counts of `straight`, `corners` and `shared` on the three new families.
// It prints one JSON row for each board and router, and a summary for each claim of the prediction. Start: `node scripts/probe-families-8.ts [seeds]`.
//
// The prediction, from before the first run, at the default sizes:
// - schema: `corners` breaks no hard rule. The rows have fixed plugs that face the space between two columns.
// - schema: `shared` breaks no hard rule. Many edges end at one plug, and they are one line there.
// - bus: `corners` breaks no hard rule, and its median detour stays below 1.2. Most edges are short lines to the bar.
// - bricks: `corners` breaks no hard rule, and its median detour stays below 1.5.
// - bricks: the straight line goes through a box on more than half of the edges.
import { highwaysRegistry } from "../src/families/index.ts";
import { graphInput } from "../src/bench/screen/forms.ts";
import { screen } from "../src/bench/screen/screen.ts";

const seeds = Number(process.argv[2] ?? 20);
const reg = highwaysRegistry();
type Row = { arm: string; family: string; seed: number; strategy: string; crossings: number; through: number; hard: number; detour: number; hardBy: Record<string, number>; nodes: number; edges: number };
const rows: Row[] = [];

const run = (arm: string, family: string, count: number, dims: Record<string, number> = {}): void => {
  for (let seed = 0; seed < count; seed++) {
    const { graph } = reg.generate(family, seed, dims);
    const input = graphInput(graph, { id: `probe/${arm}/s${seed}`, set: "probe", family, seed });
    const { records } = screen("router", ["straight", "corners", "shared"], { inputs: [input], baseline: false });
    for (const r of records) {
      const hardBy = Object.fromEntries(Object.entries(r.hard ?? {}).filter(([, n]) => n > 0));
      const hard = Object.values(hardBy).reduce((s, n) => s + n, 0);
      rows.push({ arm, family, seed, strategy: r.strategy, crossings: r.measures["route.crossings"] ?? NaN, through: r.measures["route.through"] ?? NaN, hard, detour: r.measures["route.detour.median"] ?? NaN, hardBy, nodes: graph.nodes.length, edges: graph.edges.length });
    }
  }
};
run("schema", "schema", seeds);
run("bus", "bus", seeds);
run("bricks", "bricks", seeds);

for (const row of rows) console.log(JSON.stringify(row));
const of = (arm: string, strategy: string): Row[] => rows.filter((r) => r.arm === arm && r.strategy === strategy);
const sum = (list: readonly Row[], key: "crossings" | "through" | "hard"): number => list.reduce((s, r) => s + r[key], 0);
const totals = (arm: string): Record<string, number[]> => Object.fromEntries(["straight", "corners", "shared"].map((s) => [s, [sum(of(arm, s), "crossings"), sum(of(arm, s), "through"), sum(of(arm, s), "hard")]]));
console.log(
  JSON.stringify({
    "schema-corners-no-breaks": sum(of("schema", "corners"), "hard") === 0,
    "schema-shared-no-breaks": sum(of("schema", "shared"), "hard") === 0,
    "bus-corners-no-breaks": sum(of("bus", "corners"), "hard") === 0,
    "bus-detour-below-1.2": of("bus", "corners").every((r) => r.detour < 1.2),
    "bricks-corners-no-breaks": sum(of("bricks", "corners"), "hard") === 0,
    "bricks-detour-below-1.5": of("bricks", "corners").every((r) => r.detour < 1.5),
    "bricks-straight-through-half": sum(of("bricks", "straight"), "through") > of("bricks", "straight").reduce((s, r) => s + r.edges, 0) / 2,
    // Each list has the crossings, the boxes that a route goes through and the breaks of the hard rules, over all seeds.
    totals: Object.fromEntries(["schema", "bus", "bricks"].map((arm) => [arm, totals(arm)])),
  }),
);
