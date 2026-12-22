/** The numbers of pairs of coordinates. Two equal pairs get the same number. The numbers start at 0, in the order of the first call. */
export class PairIds {
  readonly #byX = new Map<number, Map<number, number>>();
  #size = 0;

  /** This method gives the number of the pair (`x`, `y`). */
  id(x: number, y: number): number {
    let column = this.#byX.get(x);
    if (column === undefined) this.#byX.set(x, (column = new Map()));
    let id = column.get(y);
    if (id === undefined) column.set(y, (id = this.#size++));
    return id;
  }
}

/** The key `a * PAIR_BASE + b` of two numbers of `PairIds` is exact below this number of pairs. */
export const PAIR_BASE: number = 2 ** 26;
