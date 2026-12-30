/**
 * The corner graph as a network of resistors, for the strategies that send a current through it: `current-corridors` and `physarum`.
 */
import { dist } from "../geom.ts";
import type { CornerGraph } from "../visibility.ts";

/** The largest number of steps of one solve. */
const SOLVE_STEPS = 200;

/** A solve stops when the size of its rest falls to this share of the size of its right side. */
const SOLVE_TOLERANCE = 1e-5;

/** The small conductance from each corner to the ground. A corner graph can have parts with no link between them, and this term keeps each solve defined. */
const GROUND = 1e-6;

/** The links of a corner graph as resistors, each one time, with `a < b`. */
export interface Network {
  readonly a: Int32Array;
  readonly b: Int32Array;
  /** The length of each link. */
  readonly length: Float64Array;
  /** The conductance of each link: 1 over its length in a new network. */
  readonly c: Float64Array;
  /** The sum of the conductances at each corner, with the ground. */
  readonly diagonal: Float64Array;
}

/** This function gives the network of the corner graph. */
export function networkOf(corners: CornerGraph): Network {
  const a: number[] = [];
  const b: number[] = [];
  const length: number[] = [];
  const c: number[] = [];
  const n = corners.points.length;
  const diagonal = new Float64Array(n).fill(GROUND);
  for (let i = 0; i < n; i++) {
    for (const j of corners.neighbours(i)) {
      if (j <= i) continue;
      const d = Math.max(1e-9, dist(corners.points[i]!, corners.points[j]!));
      const g = 1 / d;
      a.push(i);
      b.push(j);
      length.push(d);
      c.push(g);
      diagonal[i] = diagonal[i]! + g;
      diagonal[j] = diagonal[j]! + g;
    }
  }
  return { a: Int32Array.from(a), b: Int32Array.from(b), length: Float64Array.from(length), c: Float64Array.from(c), diagonal };
}

/** This function gives the conjugate gradient solve of `(L + GROUND) p = rhs`, with the diagonal as its preconditioner. */
export function solve(net: Network, rhs: Float64Array): Float64Array {
  const n = rhs.length;
  const times = (v: Float64Array, out: Float64Array): void => {
    for (let i = 0; i < n; i++) out[i] = GROUND * v[i]!;
    for (let l = 0; l < net.a.length; l++) {
      const i = net.a[l]!;
      const j = net.b[l]!;
      const flow = net.c[l]! * (v[i]! - v[j]!);
      out[i] = out[i]! + flow;
      out[j] = out[j]! - flow;
    }
  };
  const p = new Float64Array(n);
  const rest = Float64Array.from(rhs);
  const z = new Float64Array(n);
  const hit = new Float64Array(n);
  let rz = 0;
  let size = 0;
  for (let i = 0; i < n; i++) {
    z[i] = rest[i]! / net.diagonal[i]!;
    rz += rest[i]! * z[i]!;
    size += rest[i]! * rest[i]!;
  }
  const stop = SOLVE_TOLERANCE * SOLVE_TOLERANCE * size;
  const d = Float64Array.from(z);
  for (let step = 0; step < SOLVE_STEPS && size > stop; step++) {
    times(d, hit);
    let dHit = 0;
    for (let i = 0; i < n; i++) dHit += d[i]! * hit[i]!;
    if (dHit <= 0) break;
    const alpha = rz / dHit;
    let nextRz = 0;
    size = 0;
    for (let i = 0; i < n; i++) {
      p[i] = p[i]! + alpha * d[i]!;
      rest[i] = rest[i]! - alpha * hit[i]!;
      z[i] = rest[i]! / net.diagonal[i]!;
      nextRz += rest[i]! * z[i]!;
      size += rest[i]! * rest[i]!;
    }
    const beta = nextRz / rz;
    rz = nextRz;
    for (let i = 0; i < n; i++) d[i] = z[i]! + beta * d[i]!;
  }
  return p;
}

/** This function sets the conductance of each link, and the sum at each corner. */
export function setConductance(net: Network, of: (link: number) => number): void {
  net.diagonal.fill(GROUND);
  for (let l = 0; l < net.c.length; l++) {
    const g = of(l);
    net.c[l] = g;
    net.diagonal[net.a[l]!] = net.diagonal[net.a[l]!]! + g;
    net.diagonal[net.b[l]!] = net.diagonal[net.b[l]!]! + g;
  }
}
