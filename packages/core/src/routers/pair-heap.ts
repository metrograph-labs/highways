/** A binary min-heap of (cost, state) pairs. Equal costs come out by the state, so the order is deterministic. It has the order of `MinHeap`, with less code. */
export class PairHeap {
  readonly #pairs: (readonly [cost: number, state: number])[] = [];

  get size(): number {
    return this.#pairs.length;
  }

  #less(i: number, j: number): boolean {
    const [a, b] = [this.#pairs[i]!, this.#pairs[j]!];
    return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  }

  #swap(i: number, j: number): void {
    const pair = this.#pairs[i]!;
    this.#pairs[i] = this.#pairs[j]!;
    this.#pairs[j] = pair;
  }

  push(cost: number, state: number): void {
    let i = this.#pairs.push([cost, state]) - 1;
    for (let p = (i - 1) >> 1; i > 0 && this.#less(i, p); p = (i - 1) >> 1) {
      this.#swap(i, p);
      i = p;
    }
  }

  /** This method removes the first pair and gives it. The heap must not be empty. */
  pop(): readonly [cost: number, state: number] {
    this.#swap(0, this.size - 1);
    const top = this.#pairs.pop()!;
    for (let i = 0, m = 0; ; i = m) {
      const left = 2 * i + 1;
      if (left < this.size && this.#less(left, m)) m = left;
      if (left + 1 < this.size && this.#less(left + 1, m)) m = left + 1;
      if (m === i) return top;
      this.#swap(i, m);
    }
  }
}
