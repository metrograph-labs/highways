# The best setting of each strategy

The file `settings.json` tells the best setting of each strategy under an objective. The strategies page and the atlas page rank the strategies with it.
The file `reads.json` has the input: six measures of each setting on each board. So a new objective needs no new sweep.

## The objective

An objective puts one measure first: the ink, the crossings or the clearance of the boxes.

- The clearance reads the share of the routes that is near a box. Lower is better.
- Each value is a ratio to the reference strategy of the step at its defaults, on the same board.
- Two settings are equal on the first measure when their ratios are in one band of 5 %. Then the other measures decide.
- A target gap adds the distance of the median lane gap from that target. The targets are 4, 8 and 16 units.
- A setting with more routes through a box than the reference comes last.

A weighted sum of all the measures does not put one measure first. A ratio of crossings moves much more than a ratio of ink, so the sum follows the crossings.

## The rules

- The first half of the boards chooses the setting. The setting stays only when it also beats the defaults on the other half.
- When a setting of two options does not stay, the best setting of one option gets the same check.
- The field `ratios` has the mean logarithm of each ratio. The field `percents` has the same change in whole percent, and a page shows it.
- The field `front` names the settings that no other setting of the strategy dominates.
- The field `noRead` names each strategy with no value on some board. A strategy with no sweep is not in the record. A baseline and a control of the screens are not in it, because no chooser offers them.
- The time is not in an objective, because it changes from one computer to the next.

The module `packages/core/scripts/tune-rows.ts` has the rules. The site imports them, so the two pages have no rule of their own.

## The runs

The sweeps are from local computers, with seed 1. The families are `tiny-uniform` and `small-clustered`.

| step | boards | strategies | a setting beats the defaults on ink | on crossings | on clearance |
|---|---:|---:|---:|---:|---:|
| `router` | 20 | 26 | 15 | 14 | 16 |
| `plugs` | 20 | 12 | 7 | 5 | 4 |
| `levels` | 20 | 8 | 0 | 0 | 0 |
| `highway` | 12 | 77 | 58 | 55 | 53 |
| `room` | 12 | 14 | 12 | 8 | 9 |
| `whole` | 12 | 10 | 6 | 7 | 3 |

A sweep changes one option at a time. The routers `repel`, `image` and `rip-up` have a read at their defaults only (`--options no`), because their sweeps passed the limit of 15 minutes.
The patch `notes/sweep-pairs.patch` gives the workflow `Sweep` the inputs `pairs` and `options`. With it, CI can sweep these routers with a higher limit:

```bash
gh workflow run Sweep -f step=router -f strategies=repel -f draw=10 -f pairs=2 -f minutes=340
```

### Two options together

With `--pairs <n>`, a sweep also changes each pair of options, with `n` values of each option. The record has the pairs of 28 strategies: each room strategy, eight highway strategies, three routers, two plug strategies and `anchor`.
A pair is the best setting in 32 of the 84 cases of a strategy and an objective, for 18 of the strategies. Three examples, each against the reference of its step:

| strategy | pair | ink | crossings |
|---|---|---:|---:|
| `nested` | `ratio` 4 and `level` 5 | 8 % to -14 % | 17 % to -35 % |
| `current-corridors` | `k` 2 and `discount` 0.8 | -16 % to -25 % | -36 % to -52 % |
| `nudge` | `lane` 0 and `spacing` 0 | 4 % to 2 % | 13 % to 6 % |

### The reads and the code

The measures are deterministic, so a new sweep of an old setting must give the same numbers. The command `tune.ts --in` stops when a number is different.

The command `tune.ts --check <folder>` names each strategy with a different number. A sweep at the defaults (`--options no`) is sufficient for it.
On 2026-12-24 it named 27 of the 131 strategies of the first record, from core 0.20.0:

- The router `shared` had other routes on two boards, and 16 other routers changed too. The router `shared` is the reference, so each ratio of the step changed.
- Each strategy of the step `room` had another clearance. The first sweep measured the routes against the boxes before the move.
- Four highway strategies had other routes.

All 27 have a new sweep, so the record is correct for core 0.23.0. The check then named no strategy.

On 2026-12-25 the nearest point of a segment moved to its home package. Six highway strategies use it with another last bit, and each one got a sweep.
The check named two of them: `meet` on 4 boards and `frechet` on 1 board. The other four keep each number.
The 192 runs of `meet` then have 0.002% less ink and 1 more crossing of 61,653. The 240 runs of `frechet` have 0.002% more ink. No route goes through a box.
The two strategies have a new sweep, so the record is correct for the code of that day.

The move makes no strategy slower by more than 5%. The script `keyed-time.ts` timed the code before and after the move in turn, with 24 rounds and a fresh process for each route.
The claim is "not slower by more than 5%":

| strategy | parent ms | commit ms | ratio | A/A band | claim |
|---|---:|---:|---:|---|---|
| `highway/areas` | 809 | 811 | 1.003 | 0.948 to 1.052 | not slower |
| `highway/crossbars` | 415 | 406 | 0.978 | 0.932 to 1.068 | not slower |
| `highway/frechet` | 1579 | 1587 | 1.006 | 0.932 to 1.068 | not slower |
| `highway/interchanges` | 448 | 459 | 1.024 | 0.918 to 1.082 | not slower |
| `highway/meet` | 281 | 286 | 1.018 | 0.935 to 1.065 | not slower |
| `highway/sbeb` | 2492 | 2511 | 1.008 | 0.948 to 1.052 | not slower |
| `highway/search` | 999 | 992 | 0.993 | 0.913 to 1.087 | not slower |
| `highway/select` | 837 | 842 | 1.006 | 0.945 to 1.055 | not slower |
| `highway/traclus` | 314 | 321 | 1.021 | 0.895 to 1.105 | no read |
| `highway/vascular` | 357 | 348 | 0.975 | 0.925 to 1.075 | not slower |
| `highway/zipper` | 418 | 413 | 0.987 | 0.895 to 1.105 | not slower |
| `router/image` | 1349 | 1331 | 0.986 | 0.910 to 1.090 | not slower |

- `traclus` had no read at 24 rounds, and a no read is not a pass. A second run with 48 rounds gives 1.009, and it reads "not slower".
- The times come from one shared computer, so they are only a guide. No CI run confirms them yet.
- [The records](../../../packages/core/scripts/data/keyed-time/) have each time of the two runs.

## Make the record again

The first command makes one sweep. The second command puts each sweep of the folder into the reads, and it writes the two files:

```bash
cd packages/core
node scripts/sweep.ts --step router --strategy corners --families tiny-uniform,small-clustered --draw 10 --fit no --pairs 2 --out sweeps/router-corners.json
node scripts/tune.ts --in sweeps
```

- The other strategies keep their reads, so a sweep of one strategy is sufficient after a change of that strategy.
- After a change of a router, its old settings are not correct. Then add `--replace yes`: the strategies of the folder lose their old settings.
- After a new sweep of all the strategies, add `--core <version>` with the version of the package.
- The workflow `Sweep` makes the same record in CI. Download its artifact into the folder. The workflow has no input for the pairs.

A test makes `settings.json` again from `reads.json` and compares the bytes. Thus an edit of one file alone does not pass.

To print the order of one step, add the step and the objective:

```bash
node scripts/tune.ts --step router --objective ink --gap 8
```

An objective of your own is a file of the format `layout-objective/1`, as in `scripts/objective-spec.ts`. With `--spec`, the command tunes and ranks under it, and it writes no file.
The function `objectiveProblems` of `layout-contract` checks the file first, so a file with a fault stops the command and the text names the fault.
The harness reads a part of the format: three tiers, no interaction state and no worst term. It refuses the other forms.
Its order also differs from `rankByObjective` of the contract. The bands of the harness start at the reference strategy, and the bands of the contract start at the best loss:

```bash
node scripts/tune.ts --spec my-objective.json --step router
```

## The limits

- The boards come from two small families. Their order can differ from the order on a dense board.
- The pairs have two values of each option, and 119 strategies have no pairs yet.
- The steps `group` and `curve` have no record. A sweep of `curve` has no ink, so its strategies get no rank.
- The check reads the defaults only. A change that shows at another setting alone needs a new sweep to see it.
