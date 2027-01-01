// The search for a control of the compare page that changes nothing. It draws each board many times.
// So two test files share the strategies, and each file has a half of them.
import { COMPARE_STEPS, createRegistry, getStrategy, listStrategies, STRATEGIES, type AnyStrategy, type Registry, type Step, type Strategy } from "@mark1russell7/highways";
import { COMPARE_BOARDS, computePanels, controlOptions, CURVE_ROUTER, type ControlOption, type OptionValues, type Panel } from "./compare-data.ts";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";

/**
 * The boards of the test, from the smallest one. A control is live when it changes the output on one of them.
 * The search ends at the first such board, so the order changes the time and not the result.
 */
const BOARDS = [...COMPARE_BOARDS].sort((a, b) => a.nodes - b.nodes).map((b) => b.id);

/**
 * The controls that change nothing on each board, by `strategy.option`, with the reason. Keep this list short and true.
 * The test fails when a control on this list changes the output, or when a control off this list changes nothing.
 */
export const NO_EFFECT: Readonly<Record<string, string>> = {
  "quadtree.collapse": "No cell of these boards shrinks two times without a split.",
  "termites.collapse": "No cell of these boards shrinks two times without a split.",
  "termites.radius": "The option moves only the hubs of the sections. The panel of the step `group` draws the cells of the sections, and no hub.",
  "termites.steps": "The option moves only the hubs of the sections. The panel of the step `group` draws the cells of the sections, and no hub.",
  "termites.decay": "The option moves only the hubs of the sections. The panel of the step `group` draws the cells of the sections, and no hub.",
  "termites.cell": "The option moves only the hubs of the sections. The panel of the step `group` draws the cells of the sections, and no hub.",
  "keys.nest": "The keys of these boards have no `/`, so each key is one group with and without `nest`.",
  "sections.collapse": "No cell of these boards shrinks two times without a split.",
  "sections-tree.collapse": "No cell of these boards shrinks two times without a split.",
  "sections.tightMargin": "Only a level link whose plugs at the middle of a side find no way uses the second corner graph. No link of these boards does.",
  "sections-tree.tightMargin": "Only a level link whose plugs at the middle of a side find no way uses the second corner graph. No link of these boards does.",
  "trunks.laneOrder": "On these boards, the trunks give each shared way the same lane order with `bundle` and with `run`.",
  "portfolio.hashes": "The option changes only the output hashes of the trace of the router. The page reads the routes.",
  "tight.penalty": "The slack of a way orders the ways. On these boards, no value of `penalty` changes a route.",
  "hobby.curl": "Each route of these boards has a normal at each end. The curl acts only at an end without a normal.",
  "adam.crossingCount": "The two counts send the same boards back to `shared`, so no route of these boards changes.",
  "rules.crossingCount": "The two counts send the same boards back to `shared`, so no route of these boards changes.",
  "rules.samples": "The default rule file `elastic` has no term that reads a sample of other legs.",
  "rules.seed": "The seed draws only the samples, and the default rule file `elastic` has no term that reads them.",
  "canals.steps": "The updates of `canals` stop when the ways do not change for 3 updates. On these boards, they stop before the lowest limit of 30.",
  "levels.collapse": "No cell of these boards shrinks two times without a split.",
  "routes.lanes": "Each pair of boxes of these boards has one edge or none. So a link takes one lane with `link` and with `count`.",
  "lines.lanes": "Each pair of boxes of these boards has one edge or none. So a link takes one lane with `link` and with `count`.",
  "levels.board": "The room strategy `levels` gives the gaps of the board of the nodes. The option `board` changes only the boards of the far levels. This is a gap of the core.",
  "corners.outside": "The boards of the compare page have no frames (INTERIOR-ROUTE), so no box is outside its frame.",
  "corners-smooth.outside": "The boards of the compare page have no frames (INTERIOR-ROUTE), so no box is outside its frame.",
  "corners.frameInset": "The boards of the compare page have no frames (INTERIOR-ROUTE), so they have no inner routes.",
  "corners-smooth.frameInset": "The boards of the compare page have no frames (INTERIOR-ROUTE), so they have no inner routes.",
  "corners.inner": "The boards of the compare page have no frames (INTERIOR-ROUTE), so they have no inner routes.",
  "corners-smooth.inner": "The boards of the compare page have no frames (INTERIOR-ROUTE), so they have no inner routes.",
  "corners.bendCost": "The boards of the compare page have no frames (INTERIOR-ROUTE), so they have no inner routes.",
  "corners-smooth.bendCost": "The boards of the compare page have no frames (INTERIOR-ROUTE), so they have no inner routes.",
  "corners.trueShapes": "Each node of the boards of the compare page is its box, so no true shape differs from a box.",
  "corners-smooth.trueShapes": "Each node of the boards of the compare page is its box, so no true shape differs from a box.",
  "corners.joinWork": "A route of these boards takes no link of the join (CORNER-REACH), so its limit changes no drawing.",
  "corners-smooth.joinWork": "A route of these boards takes no link of the join (CORNER-REACH), so its limit changes no drawing.",
  "corners.joinRegions": "The regions (JOIN-COST) skip only pairs that cannot link, so the drawing stays the same.",
  "corners-smooth.joinRegions": "The regions (JOIN-COST) skip only pairs that cannot link, so the drawing stays the same.",
  "sections.levelJoinWork": "The level graphs of these boards have no part that the join can link (JOIN-COST), so its limit changes no drawing.",
  "sections-tree.levelJoinWork": "The level graphs of these boards have no part that the join can link (JOIN-COST), so its limit changes no drawing.",
  "corners-smooth.turnHooks": "The round corners split a hook into small legs, and the option reads the angle of the first two legs.",
};

/** The options that act only with another option. The test sets the other option in the base state and in the changed state. */
const WITH: Readonly<Record<string, Readonly<Record<string, number | boolean | string>>>> = {
  "highway.jogPieces": { jog: "quintic" },
  // Only the image rule reads the zoom levels, and the option `ink` starts that rule.
  "energy.levels": { ink: 3 },
  // Only the passes of `refine` read the band.
  "cut.band": { refine: 2 },
  // At the radius 12, one cubic piece of a clothoid is in each tolerance. A long clothoid of a large radius needs more pieces.
  "clothoid.tolerance": { radius: 48, spiral: 1 },
  // The router `sections-tree` has no hub limit (`stretch` is `Infinity`), so the pad of the hub limit acts only with a finite `stretch`.
  "sections-tree.stretchPad": { stretch: 2 },
  // The exponent of the flow cost acts only with the cost `flow` (EDA-029).
  "shared.alpha": { cost: "flow" },
  "shared-all.alpha": { cost: "flow" },
  "shared-stretch.alpha": { cost: "flow" },
  // The reuse discount (HWY-005) acts only from the second pass. Its exponent acts only with a discount.
  "shared.reuse": { passes: 2 },
  "shared-all.reuse": { passes: 2 },
  "shared-stretch.reuse": { passes: 2 },
  "shared.reuseExponent": { passes: 2, reuse: 1 },
  "shared-all.reuseExponent": { passes: 2, reuse: 1 },
  "shared-stretch.reuseExponent": { passes: 2, reuse: 1 },
  // The lane width acts only with the channel capacity (HWY-016).
  "shared.laneWidth": { capacity: 1 },
  "shared-all.laneWidth": { capacity: 1 },
  "shared-stretch.laneWidth": { capacity: 1 },
  // The passes of the sifting act only with the stretch order `sifting` (LANE-STRETCH).
  "shared.siftPasses": { stretchOrder: "sifting" },
  "shared-all.siftPasses": { stretchOrder: "sifting" },
  // The exponent of the trunks acts only with the Gilbert split (EDA-030), and the balancing factor only with the fan `tree` (NAT-017).
  "trunks.alpha": { splitAt: "gilbert" },
  "trunks.bf": { fan: "tree" },
};

/** This function gives the values off the default that the test tries: the other values of a list, or the ends of a range. */
function offValues(d: ControlOption, value: unknown): (number | boolean | string)[] {
  if (d.type === "boolean") return [value !== true];
  if (d.type === "enum") return d.values.filter((v) => v !== value);
  return [d.min, d.max].filter((v) => v !== value);
}

/** This function gives the output of a panel without the times: the drawing and each measure except `ms`. */
export function outputOf(p: Panel): string {
  const measures = p.measures.filter((m) => m.key !== "ms").map((m) => `${m.key}=${String(m.value)}`);
  return JSON.stringify({ drawing: p.drawing, measures, violations: p.violations, skipped: p.skipped ?? "" });
}

/**
 * The steps whose controls the test runs: the steps of `compareStep` and the step `room`.
 * The step `highway` has more than 300 controls, and each run routes the board with `follow`. So this test does not run them. The test of `steps.test.ts` checks that each of them has a control.
 */
const LIVE_STEPS: readonly Step[] = [...COMPARE_STEPS, "room"];

/** This function gives a registry with one strategy, and the router of the step `curve` when the step needs it. */
function registryOf(step: Step, strategy: AnyStrategy): Registry {
  return createRegistry(step === "curve" ? [getStrategy(STRATEGIES, "router", CURVE_ROUTER), strategy] : [strategy]);
}

/** This function gives the panel of one strategy with the options of the state. */
export function panelOf(step: Step, strategy: AnyStrategy, options: OptionValues, board: string = COMPARE_BOARDS[0]!.id): Panel {
  const data = computePanels({ step, board, options }, { registry: registryOf(step, strategy) });
  return data.panels.find((p) => p.strategy === strategy.name)!;
}

/** This function gives each strategy that the search reads, with its step. */
export const searched = (): { readonly step: Step; readonly strategy: Strategy<Step, object> & AnyStrategy }[] =>
  LIVE_STEPS.flatMap((step) => (listStrategies(COMPARE_STRATEGIES, step) as readonly (Strategy<Step, object> & AnyStrategy)[]).map((strategy) => ({ step, strategy })));

/** The result of the search over one part of the strategies. */
export interface ControlSearch {
  /** The names of the strategies of the part. */
  readonly strategies: ReadonlySet<string>;
  /** The controls that change nothing on each board, by `strategy.option`. */
  readonly dead: readonly string[];
  readonly checked: number;
}

/**
 * This function tries each control of one part of the strategies on the boards.
 *
 * @param part - The number of the part, from 0. A strategy is in the part of its index modulo `parts`.
 */
export function searchControls(part: number, parts: number): ControlSearch {
  const mine = searched().filter((_, i) => i % parts === part);
  let checked = 0;
  const dead: string[] = [];
  for (const { step, strategy } of mine) {
    // Most controls of a strategy start from the same state, so its panel is computed one time for each board.
    const starts = new Map<string, string>();
    const startOf = (base: OptionValues[string], board: string): string => {
      const key = JSON.stringify([board, base]);
      const known = starts.get(key) ?? outputOf(panelOf(step, strategy, { [strategy.name]: base }, board));
      starts.set(key, known);
      return known;
    };
    for (const o of controlOptions(strategy)) {
      const id = `${strategy.name}.${o.key}`;
      const base = WITH[id] ?? {};
      const live = BOARDS.some((board) => offValues(o.declaration, o.value).some((v) => outputOf(panelOf(step, strategy, { [strategy.name]: { ...base, [o.key]: v } }, board)) !== startOf(base, board)));
      checked++;
      if (!live) dead.push(id);
    }
  }
  return { strategies: new Set(mine.map((m) => m.strategy.name)), dead: dead.sort(), checked };
}

/** This function gives the entries of the short list for the strategies of one part. */
export const shortListOf = (strategies: ReadonlySet<string>): string[] => Object.keys(NO_EFFECT).filter((id) => strategies.has(id.slice(0, id.lastIndexOf(".")))).sort();
