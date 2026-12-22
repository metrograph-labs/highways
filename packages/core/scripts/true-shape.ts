// The study of the true shapes (`docs/research/SHAPES.md`): `node packages/core/scripts/true-shape.ts [<out file>]`.
// It routes the made-up packs of circles with `corners`, one time on the boxes and one time on the discs. It prints a table, and it writes the rows to the file.
// It measures no time. The whole run takes a few seconds.
import { writeFileSync } from "node:fs";
import { PACKS, shapeRow, type PackName, type ShapeRead, type ShapeRow } from "./true-shape-rows.ts";

const SEEDS = [1, 2, 3, 4, 5];
const rows: ShapeRow[] = (Object.keys(PACKS) as PackName[]).flatMap((pack) => SEEDS.map((seed) => shapeRow(pack, seed)));

const ratio = (row: ShapeRow, key: keyof ShapeRead): string => (row.disc[key] / row.box[key]).toFixed(3);
console.log("| Pack | Seed | Routes moved | Ink ratio | Detour, box | Detour, disc | Crossings, box | Crossings, disc | Through, box | Through, disc | Corner work ratio | Sight work ratio |");
console.log("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const row of rows) {
  const { box, disc } = row;
  console.log(
    `| ${row.pack} | ${row.seed} | ${row.moved} | ${ratio(row, "ink")} | ${box.detour.toFixed(3)} | ${disc.detour.toFixed(3)} | ${box.crossings} | ${disc.crossings} | ${box.through} | ${disc.through} | ${ratio(row, "corners")} | ${ratio(row, "sight")} |`,
  );
}
const out = process.argv[2];
if (out !== undefined) writeFileSync(out, `${JSON.stringify({ schema: "true-shape/1", rows }, null, 1)}\n`);
