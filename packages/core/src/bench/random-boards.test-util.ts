import fc from "fast-check";
import type { Graph } from "../model.ts";
import type { AnyOption } from "../strategies/options.ts";

/** The width and the height of a cell of a random board. Each box stays in its own cell, so no two boxes overlap. */
const CELL = { w: 120, h: 80 } as const;

/** The count of columns and of rows of a random board. */
const SIDE = 4;

/** The smallest gap between two boxes. */
const GAP = 8;

/** This function gives an arbitrary of one box in the cell at `col` and `row`. */
const boxIn = (col: number, row: number): fc.Arbitrary<{ x: number; y: number; w: number; h: number }> =>
  fc
    .record({ w: fc.integer({ min: 4, max: CELL.w - GAP }), h: fc.integer({ min: 4, max: CELL.h - GAP }), dx: fc.nat(1000), dy: fc.nat(1000) })
    .map(({ w, h, dx, dy }) => ({ x: col * CELL.w + ((CELL.w - GAP - w) * dx) / 1000, y: row * CELL.h + ((CELL.h - GAP - h) * dy) / 1000, w, h }));

/**
 * This arbitrary gives a board with 2 to 16 boxes and 0 to 20 edges, each between two different boxes.
 * Two edges can have the same ends, and each edge has one of three keys.
 * All boxes have a gap between them, so each edge has a way that goes through no box.
 */
export const randomBoard: fc.Arbitrary<Graph> = fc
  .uniqueArray(fc.nat(SIDE * SIDE - 1), { minLength: 2, maxLength: SIDE * SIDE })
  .chain((cells) =>
    fc.record({
      boxes: fc.tuple(...cells.map((c) => boxIn(c % SIDE, Math.floor(c / SIDE)))),
      edges: fc.array(fc.record({ from: fc.nat(cells.length - 1), step: fc.integer({ min: 1, max: cells.length - 1 }), key: fc.constantFrom("p", "q", "r") }), { maxLength: 20 }),
    }),
  )
  .map(({ boxes, edges }) => ({
    nodes: boxes.map((box, i) => ({ id: `n${i}`, box })),
    edges: edges.map(({ from, step, key }, i) => ({ id: `e${i}`, source: { node: `n${from}` }, target: { node: `n${(from + step) % boxes.length}` }, data: { collection: key } })),
  }));

/**
 * This function gives an arbitrary of the values of one option. A number is a whole number or one of 101 places of its range, or a special value.
 * An option of another type gives `undefined`.
 */
function valueOf(d: AnyOption): fc.Arbitrary<unknown> | undefined {
  if (d.type === "boolean") return fc.boolean();
  if (d.type === "enum") return fc.constantFrom(...(d.values as readonly unknown[]));
  if (d.type !== "number" && d.type !== "integer") return undefined;
  const { min, max } = d;
  const step = d.type === "integer" ? 1 : (max - min) / 100;
  const inRange = fc.nat(Math.floor((max - min) / step + 1e-9)).map((k) => Math.min(max, Number((min + k * step).toFixed(9))));
  const special: readonly number[] = d.special ?? [];
  return special.length === 0 ? inRange : fc.oneof({ weight: 4, arbitrary: inRange }, { weight: 1, arbitrary: fc.constantFrom(...special) });
}

/**
 * This function gives an arbitrary of the options of a strategy, from its schema.
 * Each option with a range or a list of values gets a value or stays at its default. The options of `fixed` keep their value.
 */
export function randomOptions(schema: object | undefined, fixed: object = {}): fc.Arbitrary<object> {
  const values = Object.entries((schema ?? {}) as Readonly<Record<string, AnyOption>>).flatMap(([key, d]) => {
    const value = key in fixed ? undefined : valueOf(d);
    return value === undefined ? [] : [[key, value] as const];
  });
  return fc.record(Object.fromEntries(values), { requiredKeys: [] }).map((o) => ({ ...o, ...fixed }));
}
