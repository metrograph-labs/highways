# A selector for each input

This note is the result of the item SELECT of the [roadmap](../ROADMAP.md). It asks if the features of an input can pick the members of the portfolio.

- The module [`scripts/select-rows.ts`](../../packages/core/scripts/select-rows.ts) routes the boards and makes the comparison. The script [`scripts/select.ts`](../../packages/core/scripts/select.ts) writes the record and the tables.
- The predictions of this note were in the repository before the record. A trial run on 5 boards gave the time of a board. It read the largest ink saved of those boards only.

## The method

- **The question.** A selector has a use only when it beats the portfolio at the same budget. [`PORTFOLIO.md`](PORTFOLIO.md) has the portfolio: `shared` runs first, then a set of members, and the best output inside the guard wins.
- **The arms.** Each arm runs `shared` first and has the guard of the portfolio router, with the stretch cap 1.5.
  - `flat` is the greedy set of all the train boards.
  - `band` is the greedy set of the train boards of the size band. It is the method of the portfolio router.
  - `rule` is the best rule with one feature and one threshold. Each side of the threshold has its greedy set.
  - `near` is the greedy set of the 7 train boards with the nearest features. It is the selector.
  - `oracle` is the best member of the board itself. It is a bound.
- **The same choice.** Each arm uses the same greedy choice. Only the train boards of the choice differ.
- **The features.** There are 17 features, and all of them come from the input: 9 from the strategy `choice` and 8 new ones. The new ones measure the edge keys, the density, the clustering, the grid and the hub. The name of the family is not a feature.
- **The boards.** The 150 boards of `screen-v3` are the known boards. The unseen boards are 3 boards of each of the 13 families that are in no screen set.
- **The splits.**
  - `held-out` trains on the members 0 to 6 of each known family, and tests on the members 7 to 9.
  - `family-out` trains on 14 known families, and tests on the family that is left. Each known family is the test family one time.
  - `unseen` trains as `held-out`, and tests on the unseen families.
- **The budgets.** A budget is a count of members, or a time in ms. The time of a member comes from the CI record of the portfolio. A member that does not fit the time gives its place to the next one.
- **The interval.** The interval draws whole families, because the boards of one family are alike.

## The predictions

1. On `held-out`, `near` beats `band` with 1 member, by 0.01 of ink saved or more.
2. On `unseen` and `family-out`, the gain of `near` over `band` is less than half of the gain on `held-out`. The interval holds 0.
3. More than 80% of the nearest boards have the family of the test board. Then the features find the generator, and `held-out` flatters the selector.
4. Each hypothesis of the table below holds on the held-out members. Fewer than half of them hold on the unseen families.

A hypothesis tells the side of a threshold where an arm beats `shared`. The side comes from the family results of the earlier screens. The threshold comes from the train boards, and the fit cannot turn the side.

| Arms | Measure | The arm wins | Why |
|---|---|---|---|
| `corridors` | B1 | below a share of the edges in dense groups | `shared` bundles much on dense groups |
| `select`, `p-hub`, `flow-clusters` | B1 | below a median size of the edge groups | They lost on the families with large keys |
| `corridors`, `nested`, `quickbundles` | the q95 of the stretch | above a nearest-neighbour ratio | They lost on groups of cards |
| `cubu`, `mlseb`, `stubs`, `kdeeb` | crossings | above a count of edges for each node | They lost on the chain of hubs |
