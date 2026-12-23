// The targets of the measures of `kpi.json`. The two modules of the measures read them.

/** One planned value of a measure, with the date for it as YYYY-MM-DD. */
export interface SiteTarget {
  readonly value: number;
  readonly by: string;
}

/** The dates of the targets. `docs/research/kpi-targets.md` gives each target. */
export const TARGET_DATES = Object.freeze({
  /** The measures that must read their target at each build: the live pages and the lag of the results. */
  held: "2026-12-31",
  /** The gaps that a read or a sweep closes. */
  runs: "2027-01-31",
  /** The first power of ten above the value of 2026-12-22. */
  rung: "2027-03-31",
});

/** This function gives a list with one target. */
export const target = (value: number, by: string): SiteTarget[] => [{ value, by }];

/** The largest count of minor releases from the read of a snapshot to the engine (STAMP-ON-RELEASE). */
export const LAG_TARGET = 1;
