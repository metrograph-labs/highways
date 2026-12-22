// The study of polygons, holes and ellipses (`docs/research/SHAPES.md`): `node packages/core/scripts/outline.ts [<out file>]`.
// It routes each pack with `corners`, one time on the boxes and one time on the shapes. It prints a table, and it writes the rows to the file.
// It measures no time. The whole run takes a few seconds.
import { writeFileSync } from "node:fs";
import { OUTLINE_PACKS, outlineRow } from "./outline-rows.ts";

const rows = OUTLINE_PACKS.flatMap((pack) => [1, 2, 3, 4, 5].map((seed) => outlineRow(pack, seed)));
console.log("| Pack | Seed | Edges | Routes moved | Ink ratio | Detour, box | Detour, shape | Crossings, box | Crossings, shape | Through, box | Through, shape | Corner work ratio |");
console.log("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const { pack, seed, edges, moved, box, shape } of rows) {
  const cells = [pack, seed, edges, moved, (shape.ink / box.ink).toFixed(3), box.detour.toFixed(3), shape.detour.toFixed(3), box.crossings, shape.crossings, box.through, shape.through, box.corners === 0 ? "-" : (shape.corners / box.corners).toFixed(2)];
  console.log(`| ${cells.join(" | ")} |`);
}
const out = process.argv[2];
if (out !== undefined) writeFileSync(out, `${JSON.stringify({ schema: "true-shape-outlines/1", rows }, null, 1)}\n`);
