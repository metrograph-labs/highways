// The faults of the flip test of the heap gate. `NODE_OPTIONS=--import=<this file>` loads them before the script of a process.
// - `FLIP_ALLOCATE_MB`: the process fills this size and holds it until it stops, so its peak RSS rises by that size.
// - `FLIP_CHURN_MB`: the process allocates this size in small arrays and drops each one, so only its allocation count rises.
import { performance } from "node:perf_hooks";

const sizeOf = (name: string): number | undefined => {
  const text = process.env[name];
  if (text === undefined || text === "") return undefined;
  const size = Number(text);
  if (!Number.isFinite(size) || size <= 0) throw new Error(`The fault needs a size in ${name}, not "${text}".`);
  return size;
};
const held = sizeOf("FLIP_ALLOCATE_MB");
const churned = sizeOf("FLIP_CHURN_MB");
if (held === undefined && churned === undefined) throw new Error("The fault needs a size in FLIP_ALLOCATE_MB or FLIP_CHURN_MB.");
if (held !== undefined) (globalThis as { flipHeld?: Buffer }).flipHeld = Buffer.alloc(held * 2 ** 20, 1);
if (churned !== undefined) {
  // The gate reads the count, then the clock, then it routes. So the first read of the clock puts the churn into the count of the route.
  const now = performance.now.bind(performance);
  performance.now = () => {
    performance.now = now;
    let last: number[] = [];
    // An array of 128 numbers has 1 KB of elements.
    for (let i = 0; i < churned * 1024; i++) last = new Array<number>(128).fill(i);
    (globalThis as { flipLast?: number }).flipLast = last.length;
    return now();
  };
}
