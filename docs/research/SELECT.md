# A selector for each input

This note is the result of the item SELECT of the [roadmap](../ROADMAP.md). It asks if the features of an input can pick the members of the portfolio.

- The module [`scripts/select-rows.ts`](../../packages/core/scripts/select-rows.ts) routes the boards and makes the comparison. The script [`scripts/select.ts`](../../packages/core/scripts/select.ts) writes the record and the tables.
- The predictions of this note were in the repository before the record. A trial run on 5 boards gave the time of a board. It read the largest ink saved of those boards only.
- The tables come from the record [`scripts/data/select/record.json.gz`](../../packages/core/scripts/data/select/record.json.gz). The file [`select/report.json`](select/report.json) has each row.

## Summary

- **The selector does not beat the portfolio on families that it did not see.** The mean gain over the size bands is 0.004 to 0.044 on the unseen families, and each interval holds 0. When one known family is left out, `near` is 0.025 to 0.060 below `band` under the rule `all`.
- **On seeds of the known families, the selector wins.** With 1 member under the rule `all`, it adds 0.069 of ink saved (0.007 to 0.172).
- **That win is a win of the generator.** 99% of the nearest train boards have the family of the test board. The features find the family, and a real input has no family.
- **No default changes.** The selector stays a study, and the core does not get it.
- **The size bands have the same fault.** On the unseen families, one set for all sizes beats the set of each band. The gain is 0.048 to 0.091 with 3 members or a time budget. This result was not predicted, so it needs a test on new families.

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

## The results

The values are the mean ink saved over the test boards: 45 for `held-out`, 150 for `family-out` and 39 for `unseen`. The table has two budgets for the rule `collection`, because the other three tell the same.

| split | rule | budget | `shared` | `flat` | `band` | `rule` | `near` | `oracle` | `near` - `band` | interval | families for / against |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---:|
| held-out | `collection` | 1 member | 0.088 | 0.099 | 0.100 | 0.101 | 0.102 | 0.109 | 0.002 | 0.000 to 0.004 | 2 / 0 |
| held-out | `collection` | 100 ms | 0.088 | 0.103 | 0.103 | 0.102 | 0.105 | 0.109 | 0.002 | 0.000 to 0.005 | 2 / 0 |
| held-out | `all` | 1 member | 0.088 | 0.313 | 0.367 | 0.346 | 0.436 | 0.508 | 0.069 | 0.007 to 0.172 | 5 / 3 |
| held-out | `all` | 3 members | 0.088 | 0.426 | 0.459 | 0.429 | 0.475 | 0.508 | 0.017 | -0.001 to 0.036 | 7 / 3 |
| held-out | `all` | 50 ms | 0.088 | 0.360 | 0.363 | 0.358 | 0.420 | 0.508 | 0.058 | -0.003 to 0.162 | 6 / 4 |
| held-out | `all` | 100 ms | 0.088 | 0.458 | 0.435 | 0.423 | 0.461 | 0.508 | 0.026 | 0.006 to 0.048 | 7 / 1 |
| held-out | `all` | 200 ms | 0.088 | 0.487 | 0.488 | 0.429 | 0.479 | 0.508 | -0.009 | -0.049 to 0.021 | 6 / 4 |
| family-out | `collection` | 1 member | 0.088 | 0.102 | 0.102 | 0.102 | 0.104 | 0.110 | 0.002 | 0.000 to 0.006 | 2 / 0 |
| family-out | `collection` | 100 ms | 0.088 | 0.102 | 0.103 | 0.103 | 0.104 | 0.110 | 0.001 | -0.000 to 0.003 | 2 / 1 |
| family-out | `all` | 1 member | 0.088 | 0.328 | 0.362 | 0.334 | 0.302 | 0.504 | -0.060 | -0.130 to 0.004 | 4 / 7 |
| family-out | `all` | 3 members | 0.088 | 0.403 | 0.386 | 0.393 | 0.360 | 0.504 | -0.025 | -0.084 to 0.030 | 6 / 7 |
| family-out | `all` | 50 ms | 0.088 | 0.366 | 0.369 | 0.339 | 0.316 | 0.504 | -0.054 | -0.109 to -0.006 | 4 / 9 |
| family-out | `all` | 100 ms | 0.088 | 0.416 | 0.387 | 0.385 | 0.358 | 0.504 | -0.029 | -0.084 to 0.021 | 6 / 8 |
| family-out | `all` | 200 ms | 0.088 | 0.483 | 0.423 | 0.393 | 0.377 | 0.504 | -0.046 | -0.091 to -0.006 | 3 / 11 |
| unseen | `collection` | 1 member | 0.262 | 0.292 | 0.292 | 0.292 | 0.292 | 0.292 | 0.000 | 0.000 to 0.000 | 0 / 0 |
| unseen | `collection` | 100 ms | 0.262 | 0.292 | 0.292 | 0.292 | 0.292 | 0.292 | 0.000 | 0.000 to 0.000 | 0 / 0 |
| unseen | `all` | 1 member | 0.262 | 0.445 | 0.450 | 0.438 | 0.455 | 0.586 | 0.005 | -0.116 to 0.100 | 9 / 4 |
| unseen | `all` | 3 members | 0.262 | 0.541 | 0.493 | 0.543 | 0.512 | 0.586 | 0.018 | -0.097 to 0.102 | 10 / 3 |
| unseen | `all` | 50 ms | 0.262 | 0.551 | 0.461 | 0.535 | 0.482 | 0.586 | 0.021 | -0.098 to 0.114 | 8 / 5 |
| unseen | `all` | 100 ms | 0.262 | 0.556 | 0.466 | 0.535 | 0.509 | 0.586 | 0.044 | -0.083 to 0.144 | 9 / 4 |
| unseen | `all` | 200 ms | 0.262 | 0.572 | 0.509 | 0.543 | 0.513 | 0.586 | 0.004 | -0.110 to 0.089 | 8 / 4 |

- Under the rule `collection`, there is little to select. The oracle is 0.021 above `shared` on the held-out boards, and one member keeps more than half of it. On the unseen families, one member (`corners-side`) reaches the oracle.
- Under the rule `all`, the oracle is 0.32 to 0.42 above `shared`. There a better choice has a large value.
- The best rule with one feature reads the count of the nodes for the rule `all`. Below 77 nodes it takes `w3b:growth-s0.7`, else `w3a:diffusion-g2`. For the rule `collection`, it reads the share of the edges in dense groups.

## The hypotheses

Each cell has three values: the share of the boards where the rule names the winner, the same share for the constant choice, and the count of the boards. A board without a winner does not count.

| hypothesis: the arm beats `shared` | side | threshold | held-out: rule / constant | unseen: rule / constant | holds |
|---|---|---:|---:|---:|---|
| `corridors` on B1 | below `denseShare` | 0.16665 | 100% / 77% (31) | 90% / 90% (30) | no |
| `select` on B1 | below `groupMedian` | 4.5 | 100% / 84% (37) | 94% / 94% (34) | no |
| `p-hub` on B1 | below `groupMedian` | 4.5 | 100% / 84% (37) | 100% / 100% (34) | no |
| `flow-clusters` on B1 | below `groupMedian` | 1 | 100% / 80% (35) | 100% / 100% (28) | no |
| `corridors` on stretch | above `neighbourRatio` | 1.7755 | 64% / 64% (22) | 73% / 80% (15) | no |
| `nested` on stretch | above `neighbourRatio` | 1.8781 | 65% / 65% (20) | 80% / 100% (15) | no |
| `quickbundles` on stretch | above `neighbourRatio` | 1.8781 | 62% / 67% (21) | 75% / 100% (16) | no |
| `cubu` on R1 | above `edgesPerNode` | 0.52775 | 88% / 88% (42) | 79% / 55% (38) | no |
| `mlseb` on R1 | above `edgesPerNode` | 0.52775 | 93% / 93% (42) | 82% / 64% (39) | no |
| `stubs` on R1 | above `edgesPerNode` | 0.52775 | 83% / 83% (35) | 68% / 41% (22) | no |
| `kdeeb` on R1 | above `edgesPerNode` | 0.52775 | 90% / 90% (42) | 78% / 59% (37) | no |

- **The dense groups tell the winner of B1 on the known families.** The 4 rules name the winner on each held-out board, against 77% to 84% for the constant choice.
- **The unseen families cannot test those 4 rules.** On their boards, the rule and the constant choice name the same winner. No board that `shared` wins is on its side of the threshold. A new family with large keys is the next test.
- The nearest-neighbour ratio does not tell the winner of the stretch. The count of edges for each node does not tell the winner of the crossings on the known families.
- On the unseen families, the 4 rules of the crossings beat the constant choice by 18% to 27%. They do not beat it on the held-out members, so they do not hold.

## The size bands

This comparison came after the record, so it is a lead and not a result.

| split | budget | `flat` - `band` | interval | families for / against | p |
|---|---|---:|---|---:|---:|
| held-out | 1 member | -0.054 | -0.115 to 0.002 | 5 / 9 | 0.424 |
| held-out | 3 members | -0.032 | -0.074 to -0.003 | 0 / 4 | 0.125 |
| held-out | 50 ms | -0.003 | -0.044 to 0.033 | 6 / 4 | 0.754 |
| held-out | 100 ms | 0.023 | -0.001 to 0.055 | 4 / 3 | 1.000 |
| held-out | 200 ms | -0.001 | -0.024 to 0.023 | 4 / 5 | 1.000 |
| family-out | 1 member | -0.035 | -0.099 to 0.028 | 3 / 9 | 0.146 |
| family-out | 3 members | 0.017 | -0.004 to 0.053 | 2 / 1 | 1.000 |
| family-out | 50 ms | -0.003 | -0.051 to 0.048 | 4 / 6 | 0.754 |
| family-out | 100 ms | 0.028 | 0.003 to 0.066 | 4 / 2 | 0.688 |
| family-out | 200 ms | 0.060 | 0.005 to 0.158 | 6 / 1 | 0.125 |
| unseen | 1 member | -0.005 | -0.051 to 0.037 | 3 / 6 | 0.508 |
| unseen | 3 members | 0.048 | 0.008 to 0.095 | 8 / 2 | 0.109 |
| unseen | 50 ms | 0.091 | 0.038 to 0.150 | 9 / 0 | 0.004 |
| unseen | 100 ms | 0.090 | 0.034 to 0.153 | 10 / 2 | 0.039 |
| unseen | 200 ms | 0.063 | 0.027 to 0.106 | 10 / 1 | 0.012 |

- Three of the four bands with train boards have 1 or 2 families: `n1-12` has `tiny-uniform`, `n41-64` has `frame-rows`, and `n25-40` has `sparse-long` and `bipartite`. A set of such a band learns its families.
- The set of all sizes for the rule `all` starts with `w3b:growth-s0.7`, `w3a:diffusion-g2` and `w3f:territories-r2`.
- The fit of the portfolio router is empty above 40 nodes for `all` at the cap 1.5. Its default gives the output of `shared` there. Those are the boards where this pool has the largest gain.

## The predictions and the results

| Prediction | Result | Met |
|---|---|---|
| 1. On `held-out`, `near` beats `band` with 1 member by 0.01 or more. | 0.069 for `all`, and 0.002 for `collection`. | Partly |
| 2. On `unseen` and `family-out`, the gain is less than half, and the interval holds 0. | 0.005 and -0.060 for `all` with 1 member. Both intervals hold 0. | Yes |
| 3. More than 80% of the nearest boards have the family of the test board. | 99%. | Yes |
| 4. Each hypothesis holds on the held-out members, and fewer than half hold on the unseen families. | 4 of 11 beat the constant choice on the held-out members. None of the 11 beats it on both parts. | Partly |

## What this means

- A split by seeds is not a test of a selector. Each later selector needs the split `family-out` and families that no choice saw.
- The gap to the oracle stays open. A selector needs more families for each region of the features, not more seeds of the same families.
- The time budgets use the CI times of the members. The study does not time the features. A selector that goes to the core needs a paired time of the features in CI.
