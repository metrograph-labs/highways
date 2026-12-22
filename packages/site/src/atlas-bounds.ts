// The bound rule of the atlas (SOLVED-ATLAS). A region is solved when its leader is at the proven bound of its measure, within the smallest change that counts.
// The script `packages/core/scripts/atlas-bounds.ts` writes the record of the bounds. This module has no access to the file system.
import { compareMeasure, measureByName } from "@mark1russell7/highways";
import { regionKey, type RegionBound, type WeekRegion } from "./atlas-data.ts";

/** The format of the record of the bounds. */
export const ATLAS_BOUNDS_FORMAT = "atlas-bounds/1";

/** One row of the record: the mean of the base of a step on one family of boards, and the proven bound of that mean. */
export interface BoundRow {
  readonly set: string;
  readonly step: string;
  readonly base: string;
  readonly guard: string;
  readonly measure: string;
  readonly family: string;
  readonly n: number;
  readonly mean: number;
  /** The limit of each routing on the same boards: a lower limit when lower is better, else an upper limit. */
  readonly bound: number;
}

/** The record `docs/research/atlas/bounds.json`. */
export interface AtlasBounds {
  readonly format: typeof ATLAS_BOUNDS_FORMAT;
  /** The proof of the bound of each measure, in one line. */
  readonly why: Readonly<Record<string, string>>;
  readonly rows: readonly BoundRow[];
}

/** This function reads the JSON text of the record of the bounds. It throws an error when the format or a row is not valid. */
export function parseBounds(text: string): AtlasBounds {
  const value = JSON.parse(text) as Partial<AtlasBounds>;
  if (value.format !== ATLAS_BOUNDS_FORMAT) throw new Error(`The record of the bounds has no format "${ATLAS_BOUNDS_FORMAT}".`);
  if (!Array.isArray(value.rows)) throw new Error("The record of the bounds has no rows.");
  for (const r of value.rows as BoundRow[]) if (!Number.isFinite(r.mean) || !Number.isFinite(r.bound)) throw new Error(`The bound of ${regionKey(r)} is not a number.`);
  return value as AtlasBounds;
}

/**
 * This function gives the bound of a region from the record, or `undefined` when no row has the region.
 * A weekly record keeps only the difference of the leader against the base. So the value of the leader is the mean of the base and that difference.
 * A row of another base or of another count of boards does not apply, because its mean is not the mean that the difference reads.
 * The region is at its bound when `compareMeasure` calls the bound and the leader a tie. Then no strategy can have a better verdict on the region.
 */
export function boundOf(bounds: AtlasBounds): (region: WeekRegion) => RegionBound | undefined {
  const rows = new Map(bounds.rows.map((r) => [regionKey(r), r] as const));
  return (region) => {
    const row = rows.get(regionKey(region));
    const info = measureByName(region.measure);
    if (row === undefined || info === undefined || row.base !== region.base || row.n !== region.leader.n) return undefined;
    const lower = info.better === "lower";
    const value = lower ? row.mean - region.leader.mean : row.mean + region.leader.mean;
    const gap = lower ? value - row.bound : row.bound - value;
    const spec = info.minEffect === undefined ? { direction: info.better } : { direction: info.better, minEffect: info.minEffect };
    return { value, bound: row.bound, gap, at: compareMeasure(row.bound, value, spec) !== "better", why: bounds.why[region.measure] ?? "" };
  };
}
