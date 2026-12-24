// The probe of FAMILIES-WEEKLY batch 7: the counts of `straight`, `corners` and `shared` on the three new families.
// It prints one JSON row for each board and router, and a summary for each claim of the prediction. Start: `node scripts/probe-families-7.ts [seeds]`.
//
// The prediction, from before the first run, at the default sizes:
// - pinwheel: `corners` and `shared` break no hard rule, and the median detour of `corners` stays below 1.5. The boxes close each straight way, but the gaps stay open.
// - butterfly: `straight` has 60 crossings on each board, and `corners` has 60 or more.
// - swimlanes: `corners` breaks no hard rule. The lanes touch each other, so an edge between two lanes needs no space between them.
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
run("pinwheel", "pinwheel", seeds);
run("butterfly", "butterfly", seeds);
run("swimlanes", "swimlanes", seeds);

for (const row of rows) console.log(JSON.stringify(row));
const of = (arm: string, strategy: string): Row[] => rows.filter((r) => r.arm === arm && r.strategy === strategy);
const sum = (list: readonly Row[], key: "crossings" | "through" | "hard"): number => list.reduce((s, r) => s + r[key], 0);
const totals = (arm: string): Record<string, number[]> => Object.fromEntries(["straight", "corners", "shared"].map((s) => [s, [sum(of(arm, s), "crossings"), sum(of(arm, s), "through"), sum(of(arm, s), "hard")]]));
console.log(
  JSON.stringify({
    "pinwheel-no-breaks": sum(of("pinwheel", "corners"), "hard") + sum(of("pinwheel", "shared"), "hard") === 0,
    "pinwheel-detour-below-1.5": of("pinwheel", "corners").every((r) => r.detour < 1.5),
    "butterfly-straight-60": of("butterfly", "straight").every((r) => r.crossings === 60),
    "butterfly-corners-60-or-more": of("butterfly", "corners").every((r) => r.crossings >= 60),
    "swimlanes-corners-no-breaks": sum(of("swimlanes", "corners"), "hard") === 0,
    // Each list has the crossings, the boxes that a route goes through and the breaks of the hard rules, over all seeds.
    totals: Object.fromEntries(["pinwheel", "butterfly", "swimlanes"].map((arm) => [arm, totals(arm)])),
  }),
);
