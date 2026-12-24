/**
 * This module holds the 24 functions that the duplication atlas labels as copies of a function of a home package (HOME-COPIES-2).
 * The test `home-copies.test.ts` reads the code and the installed home packages, and it fails when a row of this table is not true.
 */

/**
 * The state of one label.
 * `home`: the code uses the home function, or it exports the home function.
 * `differs`: the home has a function for the same task, and its result is different. The test shows one input with two results.
 * `none`: no home package that highways installs has the function. The test fails when the function comes to a home.
 */
export type CopyState = "home" | "differs" | "none";

/** One function that the atlas labels. */
export interface HomeCopy {
  /** The name of the function. */
  readonly name: string;
  /** The file of the function, from the root of the repository. */
  readonly file: string;
  /** The home package. A row with the state `none` has the package that the atlas names. */
  readonly home: string;
  readonly state: CopyState;
  /** The names of the home package that the code uses, or the nearest name of the home. A row with the state `none` has no name. */
  readonly uses: readonly string[];
  /** The reason in one sentence. */
  readonly reason: string;
}

const STATISTICS = "@mark1russell7/rigor-statistics";
const CONTRACT = "@mark1russell7/layout-contract";
const GENERATORS = "@mark1russell7/rigor-generators";

/** The 24 labels, in the order of the item. */
export const HOME_COPIES: readonly HomeCopy[] = Object.freeze([
  { name: "quantileOf", file: "packages/core/scripts/gates/paired.ts", home: STATISTICS, state: "differs", uses: ["quantile"], reason: "The home throws for an empty list, and this copy gives NaN." },
  { name: "bootstrap", file: "packages/core/scripts/queue.ts", home: STATISTICS, state: "differs", uses: ["bootstrap"], reason: "The home interpolates between two ranks, and the queue takes the nearest rank." },
  { name: "spearman", file: "packages/core/scripts/search-objective.ts", home: STATISTICS, state: "home", uses: ["spearman"], reason: "A wrapper of the home gives NaN for a list with no spread." },
  { name: "bootstrapMedian", file: "packages/core/src/bench/screen/gap.ts", home: STATISTICS, state: "home", uses: ["bootstrapMedian"], reason: "A wrapper of the home gives NaN for an empty list." },
  { name: "quantile", file: "packages/core/src/bench/measures/stats.ts", home: STATISTICS, state: "differs", uses: ["quantile"], reason: "The home throws for an empty list, and this copy gives NaN." },
  { name: "signTestPower", file: "packages/core/src/bench/screen/set.ts", home: STATISTICS, state: "home", uses: ["signTestPower"], reason: "The file exports the home function." },
  { name: "kendallTau", file: "packages/core/src/bench/measures/stats.ts", home: STATISTICS, state: "home", uses: ["kendallTau"], reason: "A wrapper of the home cuts the longer list." },
  { name: "summarize", file: "packages/core/src/bench/measures/stats.ts", home: STATISTICS, state: "differs", uses: ["summarize"], reason: "The home throws for a NaN, and this copy leaves it out." },
  { name: "spreadOf", file: "packages/core/scripts/case-order-verdict.ts", home: STATISTICS, state: "home", uses: ["median", "sd"], reason: "The function is the quotient of two home functions." },
  { name: "timeRows", file: "packages/core/scripts/portfolio-api-report.ts", home: STATISTICS, state: "none", uses: [], reason: "The function makes the rows of one report of highways." },
  { name: "siteDataStamps", file: "packages/site/src/stamps.ts", home: "@mark1russell7/conventions", state: "none", uses: [], reason: "The function reads the record headers of the highways site." },
  { name: "countOverlaps", file: "packages/core/src/bench/links.ts", home: CONTRACT, state: "differs", uses: ["countOverlaps"], reason: "The home counts an overlap below the tolerance of the links." },
  { name: "freeSpace", file: "packages/core/src/free-space.ts", home: CONTRACT, state: "none", uses: [], reason: "The free space between boxes has no function in the home." },
  { name: "simplify", file: "packages/core/src/routers/physics.ts", home: CONTRACT, state: "none", uses: [], reason: "The home has no function that removes points by a tolerance." },
  { name: "inflate", file: "packages/core/src/geom.ts", home: CONTRACT, state: "differs", uses: ["grow"], reason: "This copy stops at a size of 0, and the home gives a negative size." },
  { name: "samplesOf", file: "packages/core/src/highways/frechet/index.ts", home: CONTRACT, state: "none", uses: [], reason: "The home samples a curved path, and not each leg of a polyline." },
  { name: "crossingPoint", file: "packages/core/src/geom.ts", home: CONTRACT, state: "differs", uses: ["crossingPoint"], reason: "This copy refuses a crossing within 1e-9 of an end." },
  { name: "polylineLength", file: "packages/core/src/geom.ts", home: CONTRACT, state: "differs", uses: ["polylineLength"], reason: "The home uses `Math.hypot`, so the last bit can differ." },
  { name: "resample", file: "packages/core/src/routers/physics.ts", home: CONTRACT, state: "none", uses: [], reason: "The home has no function that cuts a polyline into legs of equal length." },
  { name: "regionBounds", file: "packages/core/src/bench/screen/forms.ts", home: CONTRACT, state: "home", uses: ["boundsOf"], reason: "The function calls the home." },
  { name: "utf8", file: "packages/core/src/bench/screen/hash.ts", home: GENERATORS, state: "none", uses: [], reason: "The home has the function in its source and does not export it." },
  { name: "sweepValues", file: "packages/core/src/strategies/options.ts", home: "@mark1russell7/strategy-space", state: "home", uses: ["sweepValues"], reason: "The file exports the home function." },
  { name: "crossing", file: "packages/core/src/highways/mesh/index.ts", home: "@mark1russell7/expression", state: "none", uses: [], reason: "The function gives two shares along two segments. The atlas label names a home of expressions, so the label is not correct." },
  { name: "verdictFiles", file: "packages/site/src/atlas-files.ts", home: "@procedures/fs", state: "none", uses: [], reason: "The function lists the verdict snapshots of this repository." },
]);
