# The best setting of each strategy

The file `settings.json` tells the best setting of each strategy under an objective. The strategies page and the atlas page rank the strategies with it.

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
- The field `ratios` has the mean logarithm of each ratio. The field `percents` has the same change in whole percent, and a page shows it.
- The field `front` names the settings that no other setting of the strategy dominates.
- The field `noRead` names each strategy with no value on some board. A strategy with no sweep is not in the record. A baseline and a control of the screens are not in it, because no chooser offers them.
- The time is not in an objective, because it changes from one computer to the next.

The module `packages/core/scripts/tune-rows.ts` has the rules. The site imports them, so the two pages have no rule of their own.

## The runs

The record of 2026-12-22 is from one local computer, with seed 1. The families are `tiny-uniform` and `small-clustered`.

| step | boards | strategies | a setting beats the defaults on ink | on crossings | on clearance |
|---|---:|---:|---:|---:|---:|
| `router` | 20 | 26 | 15 | 13 | 16 |
| `plugs` | 20 | 11 | 6 | 5 | 4 |
| `levels` | 20 | 5 | 0 | 0 | 0 |
| `highway` | 12 | 73 | 56 | 54 | 49 |
| `room` | 12 | 6 | 4 | 3 | 4 |
| `whole` | 12 | 10 | 6 | 7 | 3 |

The sweep changes one option at a time. The routers `repel`, `image` and `rip-up` have a read at their defaults only (`--options no`), because their sweeps passed the limit of 15 minutes.

Make the record again after a change of a router or of an option:

```bash
cd packages/core
node scripts/sweep.ts --step router --strategy corners --families tiny-uniform,small-clustered --draw 10 --fit no --out sweeps/router-corners.json
node scripts/tune.ts --in sweeps
```

Repeat the first command for each strategy, or start the workflow `Sweep` for each step. The second command reads each file of the folder.

To print the order of one step, add the step and the objective:

```bash
node scripts/tune.ts --in sweeps --step router --objective ink --gap 8
```

## The limits

- The boards come from two small families. Their order can differ from the order on a dense board.
- The sweep changes one option at a time, so a gain of two options together is not in the record.
