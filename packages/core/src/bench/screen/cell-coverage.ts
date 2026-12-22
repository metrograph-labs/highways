import type { LayoutCell } from "./forms.ts";
import { SCREEN_SETS, type ScreenSet } from "./set.ts";

/** The dimensions of the cell that a router reads, with their values in the order of the taxonomy. The packer reads the other dimensions. */
export const ROUTING_CELLS: Readonly<Record<"edgeDensity" | "edgeShape" | "groups" | "ports" | "obstacles" | "itemShape" | "count" | "sizes" | "mode", readonly string[]>> = Object.freeze({
  edgeDensity: ["sparse", "medium", "dense"],
  edgeShape: ["random", "clustered", "hubChain", "longRange", "tree", "bundled"],
  groups: ["none", "flat", "nested"],
  ports: ["free", "sides", "fixed"],
  obstacles: ["none", "center", "scattered", "wall", "corridors", "touching", "edge"],
  itemShape: ["rect", "polygon", "circle", "mixed"],
  count: ["1", "10", "100", "1k", "10k"],
  sizes: ["identical", "uniform", "heavyTail", "bimodal", "extremeAspect", "nearIdentical"],
  mode: ["offline", "online", "incremental"],
});

/** The count of the inputs of one value of one dimension of the cells. */
export interface CellCount {
  readonly dimension: keyof typeof ROUTING_CELLS;
  readonly value: string;
  /** The number of inputs of the sets with this value. */
  readonly inputs: number;
  /** The ids of the sets with an input of this value, in the order of the sets. */
  readonly sets: readonly string[];
}

/** This function gives the value of a dimension of a cell. A cell without `itemShape` has rectangles. Another missing value gives `undefined`. */
function valueOf(cell: LayoutCell, dimension: keyof typeof ROUTING_CELLS): string | undefined {
  return cell[dimension] ?? (dimension === "itemShape" ? "rect" : undefined);
}

/**
 * This function counts the inputs of each value of `ROUTING_CELLS` over screen sets. A value with 0 inputs is a gap of the corpus.
 * It reads the cells that the families declare, and it makes no board. A family that does not declare a dimension does not count for it.
 */
export function cellCoverage(sets: readonly Pick<ScreenSet, "id" | "families">[] = Object.values(SCREEN_SETS)): CellCount[] {
  return (Object.keys(ROUTING_CELLS) as (keyof typeof ROUTING_CELLS)[]).flatMap((dimension) =>
    ROUTING_CELLS[dimension].map((value): CellCount => {
      const count = (s: Pick<ScreenSet, "families">): number => s.families.reduce((n, f) => n + (valueOf(f.cell, dimension) === value ? f.seeds : 0), 0);
      return { dimension, value, inputs: sets.reduce((n, s) => n + count(s), 0), sets: sets.filter((s) => count(s) > 0).map((s) => s.id) };
    }),
  );
}
