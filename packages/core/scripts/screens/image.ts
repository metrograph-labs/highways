// The routers of the screen of the image losses: the ink (RULE-027), the direction clutter (RULE-029) and the sum over the zoom levels (RULE-031).
// Start: `pnpm screen --step router --strategy shared --module scripts/screens/image.ts`. The baseline is `shared`.
import type { Graph, Result } from "../../src/model.ts";
import { IMAGE_DEFAULTS, imageRouter, imageStrategy, type ImageOptions } from "../../src/routers/image/index.ts";
import { byCollection } from "../../src/routers/trunks.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";

/** This function makes a router strategy of `image` with the name `name` and the options `options`. */
function image(name: string, options: Partial<ImageOptions>): Strategy<"router", object> {
  const o = { ...IMAGE_DEFAULTS, ...options };
  const run = (graph: Graph): Result => imageRouter({ ...o, rule: byCollection, name }).route(graph);
  return defineStrategy({ step: "router", name, describe: `The router \`image\` with ${JSON.stringify(options)}.`, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

// The default: the ink over a cap and over the boxes, at one level (RULE-027).
export const imageDefault = imageStrategy;

// The direction clutter alone, with the two symmetries (RULE-029).
export const imageClutter = image("image-clutter", { density: 0, boxInk: 1, clutter: 1 });
export const imageClutter4 = image("image-clutter-4", { density: 0, boxInk: 1, clutter: 1, symmetry: 4 });

// The ink over three zoom levels (RULE-031).
export const imageZoom = image("image-zoom", { levels: 3 });
