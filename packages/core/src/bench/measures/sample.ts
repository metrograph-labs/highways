import { rng } from "../../fixtures.ts";

/** Up to this number of drawn segments, the count of the crossings always reads all segments. Above it, `readCrossings` selects a full count or a sample. */
export const EXACT_CROSSINGS = 20_000;

/** The largest number of nodes for a full `ambiguity`. Above it, a sample of the nodes gives an estimate. */
const EXACT_NODES = 1000;

/** The options of `nodePick`. They are the options of `ambiguity`. */
interface NodePickOptions {
  readonly exact?: number;
  readonly sample?: number;
  readonly seed?: number;
}

/** This function tells if `ambiguity` examines each of `n` nodes. */
export function picksAll(n: number, options: NodePickOptions = {}): boolean {
  return n <= (options.exact ?? EXACT_NODES);
}

/** This function gives the nodes that `ambiguity` examines on a graph of `n` nodes: each node, or a seeded sample. A sample can hold a node more than one time. */
export function nodePick(n: number, options: NodePickOptions = {}): number[] {
  if (picksAll(n, options)) return Array.from({ length: n }, (_, i) => i);
  const R = rng(options.seed ?? 1);
  return Array.from({ length: options.sample ?? 2000 }, () => Math.floor(R() * n));
}
