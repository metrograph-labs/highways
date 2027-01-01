/** The tag of an opt-in router on the demo and on the compare page. */
export const OPT_IN_TAG = "Opt-in, not promoted";

/** The note of one opt-in router on the compare page. Its numbers are recorded numbers, so they stay the same on each board. */
export interface OptInNote {
  /** The file of the repository that has the numbers of `text`. */
  readonly source: "docs/research/CATALOG.md" | "docs/research/PORTFOLIO.md" | "docs/research/XPLAT.md";
  /** The stage of the idea in its source. */
  readonly stage: "built" | "kept" | "screened";
  /** The recorded numbers. A word in backticks is code. */
  readonly text: string;
  /** The page does not run the router on a board with more nodes. The panel keeps the recorded numbers of `text`. */
  readonly limit?: number;
}

/**
 * The notes of the opt-in routers, one for each router of `OPT_IN_STRATEGIES`.
 * A ratio compares a router with `shared`. A test finds each decimal number in the file `source`.
 */
export const OPT_IN_NOTES: Readonly<Record<string, OptInNote>> = {
  adam: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v2`: crossings (R1) are `better` with 0 families against, and 3 of 6 families tie. The time is 7.17 times `shared`. This screen does not read the partner `route.crossings.pairs`, so it is no win.",
  },
  annealing: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v2`: the median ink saved (B1) is 0.754 times `shared`. Crossings (R1) are `worse`, with 3 of 6 families against. The time is 3.77 times `shared`.",
  },
  attraction: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v2`: ink saved (B1) and crossings (R1) are `better`, with 0 families against. The B1 gain is 0.003. The run count (B8) is `worse`. The time is 2.76 times `shared`. This screen does not read the partner `route.crossings.pairs`, so it is no win.",
  },
  canals: {
    source: "docs/research/CATALOG.md",
    stage: "kept",
    text: "Recorded on `screen-v2`: crossings (R1) and ink saved (B1) are `better`, with 0 families against. The detour spread (R5) is `worse`. The time is 0.83 times `shared`. This screen does not read the partner `route.crossings.pairs`, so it is no win.",
  },
  energy: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v3`: the mean turn of a route (R4) is 0.470, and `shared` has 0.603. Crossings (R1) stay the same. The mean clearance (R8) is 17.12 px, and `shared` has 17.33 px. In one run of CI on `screen-v2`, the median time is 12.15 times `shared`.",
  },
  nudge: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v3`: the lane balance (R16.cv) is 0.954, and `shared` has 1.012. Crossings (R1) are 1.127 times `shared`, so the router fails that guard. The time is 1.18 times `shared`.",
  },
  portfolio: {
    source: "docs/research/PORTFOLIO.md",
    stage: "kept",
    text: "Recorded on `screen-v1`: `shared` and 3 more strategies keep 72% of the oracle gain, at most 4.3% over the best single strategy on each board. At 40 nodes, a run takes 51 to 176 ms.",
    limit: 500,
  },
  repel: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v3`: close parallel legs (R12) are 0.613 times `shared`. Crossings (R1) are 1.384 times `shared`, so the router fails that guard. The time is 52.1 times `shared`, so it also fails the time test.",
    limit: 500,
  },
  reroute: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v2`: close parallel legs (R12) are `better`, but crossings (R1) and the bundled share (B2) are `worse`. The median ink saved (B1) is 0.933 times `shared`. The time is 2.13 times `shared`.",
  },
  rules: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "A rule file as data compiles to one energy. On `screen-v3`, a local screen gives 0.1% fewer crossings (R1) and 0.4% more turn (R4) than `shared`. The file `adam` gives the routes of the router `adam`, so its time is 7.17 times `shared`.",
  },
  seams: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on the 10 boards of `screen-v2` with boxes that touch: 0 routes go through a box, against 783 for `shared`. The median detour (R5) is 1.31 there. Routes on one seam share one line. In 6 nightly runs of CI to 2026-12-31, the time is 1.74 times `shared` on 10 boxes (slower), 1.15 times on 100 boxes (slower) and 0.75 times on 400 boxes (faster). The boxes of these three graphs do not touch. The router then made a second corner graph that they do not use, and now it makes that graph only for an edge that needs it. The time on boxes that touch has no read.",
  },
  "shared-stretch": {
    source: "docs/research/XPLAT.md",
    stage: "kept",
    text: "Recorded: the order `sifting` cuts `B5` plus the broken pairs by 24%. On the board of 1000 boxes, the time is 25.4 times `shared`, so the router is for small and medium boards.",
    limit: 500,
  },
  springs: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v3`: the total turn (R4) is 0.451 times `shared`. Crossings (R1) are 1.804 times `shared`, so the router fails that guard. The time is 6.6 times `shared`.",
  },
  tight: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v2`: the detour spread (R5 q95) is `better` with 0 families against, and 4 of 6 families tie. The time is 1.21 times `shared`. This note does not state the partner `route.through`, so it is no win.",
  },
  xpbd: {
    source: "docs/research/CATALOG.md",
    stage: "screened",
    text: "Recorded on `screen-v3`: the mean turn of a route (R4) is 0.550, and `shared` has 0.603. Crossings (R1) stay the same, and the detour spread (R5) is `worse`. In one run of CI on `screen-v2`, the median time is 4.98 times `shared`.",
  },
};
