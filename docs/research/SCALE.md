# The routes of a large board

This note is the result of the item ROUTE-SCALE of the [roadmap](../ROADMAP.md). It finds why `shared` takes minutes on a dense board, and it makes the routers fast there. No output changes.

## The dense board (ROUTE-SCALE)

The joint bench of layout-contract routes a board of 1000 boxes and 4000 edges. One route of `shared` took approximately 318 s, and the cell of `shared-all` took 27 min. This item finds the cause and removes it. Each byte of each route stays the same.

- The folder `packages/core/scripts/data/scale` keeps the board. Its `README.md` tells where the board comes from.
- The script `packages/core/scripts/scale.ts` routes the board with one router. It writes the time of each route and of each step of the bench after the route.
- With `--profile`, the script also keeps a CPU profile of the first route and of the steps.
- The workflow `Scale` runs the script for `shared`, `shared-all`, `sections`, `portfolio` and `corners`, on `ubuntu-latest` with node 26.
- The job `screen` of `Scale` runs the router screen of `main` and of the head in turn on one runner, 5 rounds each. The script `packages/core/scripts/scale-screen.ts` compares the records and the times.

### The cause

`shared` finds the runs of each walk with a signature of each link. The signature is the sorted list of the edges that use the link.

- Before this item, the function `sig` sorted and joined the list again at each call. On a dense board, a busy link has hundreds of users, and each walk calls `sig` for each link.
- Thus the time of `sig` grew with the walks, the links and the users together.
- `sharedStretches` of `highways/stretches.ts` had the same pattern. It also looked for each member of a stretch with a scan of the members.

### The changes

Each change keeps each result. The tests of the digests and the hashes below show it.

- `routers/shared.ts`: each sorted list of users gets a number one time. Two links get the same number only when they have the same list. The id of a run keeps its form.
- `highways/stretches.ts`: the same numbers, and a set of the members of each stretch in place of the scan.
- `lane-order.ts`: `partAfter` and `partBefore` skip the distance when the two points are the same object. A point is at the distance 0 from itself, so the result does not change.
- `segments.ts`: `lanePaths` gets the spacing of each segment one time, not one time for each path.
- `bench/exact/index.ts`: `distancesTo` gets the guide of each node one time. A node can go in the heap more than one time, and the guide loops over all the targets.
- `bench/properties.ts`: the run check makes the reverse of each run one time, and `holds` uses a plain loop.

### The times

The times are wall times in ms on `ubuntu-latest` with node 26. Each cell routes 3 times: the first route is cold, and "warm" is the median of the next 2 routes.
The CPU of the runner is not the same in each cell, so compare the large changes only. The last column names the CPU.

| Router | Commit | Cold | Warm | `checkProperties` | `measureQuality` | `exactStretches.use` | CPU |
|---|---|---:|---:|---:|---:|---:|---|
| `shared` | `main` | 301 906 | 302 719 | 7 153 | 4 039 | 8 218 | EPYC 7763 |
| `shared` | `18095dc`, the signatures | 27 966 | 27 956 | 6 685 | 3 710 | 8 582 | Xeon 8573C |
| `shared` | `e387f66`, the lane order | 18 392 | 18 445 | 4 166 | 2 847 | 7 791 | Xeon 6973P-C |
| `shared` | `418dc3a`, the head | 21 199 | 20 934 | 2 511 | 3 089 | 6 630 | EPYC 9V74 |
| `portfolio` | `main` | 299 885 | 298 220 | 6 883 | 4 008 | 8 243 | EPYC 7763 |
| `portfolio` | `418dc3a` | 27 732 | 27 061 | 3 472 | 3 994 | 9 314 | EPYC 7763 |
| `shared-all` | `418dc3a` | 36 217 | 35 797 | 3 331 | 3 682 | 7 734 | Xeon 6973P-C |
| `corners` | `main` | 4 004 | 3 794 | 69 | 1 004 | 12 222 | EPYC 7763 |
| `corners` | `418dc3a` | 3 751 | 3 678 | 62 | 874 | 9 084 | Xeon 8573C |
| `sections` | `main` | 2 741 | 2 540 | 158 | 906 | 8 294 | EPYC 7763 |
| `sections` | `418dc3a` | 2 550 | 2 328 | 116 | 680 | 8 487 | Xeon 8573C |

- The rows come from the CI runs 40716219239 (`main`), 40716722637, 40717696580 and 40728475746 of the workflow `Scale`.
- The cells of `portfolio` ran on the same CPU. A route falls from 299.9 s to 27.7 s, 10.8 times faster. The remeasure below gives 0.091 to 0.092 on that CPU model.
- On this board, `portfolio` runs only its base member `shared`. The key of the pick takes approximately 340 ms.
- On `main`, the joint bench needed 27 min for the cell of `shared-all`. On the head, one route takes 36 s.

The profile of a route of `shared`, by self time:

| `main` | After the signatures | The head |
|---|---|---|
| `sig` 72.3% | `dist` 40.1% | `partBefore` 43.3% |
| `byText` 12.8% | `partBefore` 21.1% | `partAfter` 12.1% |
| `dist` 6.5% | `partAfter` 6.5% | `dist` 10.3% |
| `(program)` 2.2% | `mergeSort` 6.1% | `indexOf` 6.7% |
| `partBefore` 2.0% | `indexOf` 4.9% | `mergeSort` 4.8% |

- On `main`, `sig` and `byText` take 85% of the self time. After the signatures, `sig` takes 0.3%.
- After the signatures, the lane order takes 83% of a route of `shared`.

### The remeasure (MEASURE-ISOLATE)

The times above are from separate jobs, so their speed claim was void. The workflow `Remeasure` (run 41382862417) timed 0.8.0 and the workspace in one job, with an A/A arm.
Each of the 5 jobs runs each arm in a fresh process in each round. The [record](verdicts/remeasure/route-scale.json) keeps each job.

The ratio is the time of the workspace over the time of 0.8.0. The interval is over the 4 jobs that count, and the columns give each CPU model.

| Router | Old claim | Interval | EPYC 7763, 3 jobs | EPYC 9V74, 1 job | 0.8.0 | Workspace | Verdict |
|---|---:|---|---|---:|---:|---:|---|
| `shared` | 0.070 | 0.089 to 0.105 | 0.089 to 0.090 | 0.105 | 297.1 s | 26.5 s | The gain is smaller than the old claim. |
| `shared-all` | 0.100 | 0.035 to 0.037 | 0.035 to 0.036 | 0.037 | 1443.2 s | 50.4 s | The claim holds. |
| `portfolio` | 0.093 | 0.091 to 0.108 | 0.091 to 0.092 | 0.108 | 297.3 s | 27.1 s | The gain is smaller than the old claim. |

- The interval is the claim. The spread of a ratio is between the CPU models, not inside a job.
- The A/A band of job 4 (EPYC 9V45) is 1.001 to 1.009. It does not contain 1, so job 4 does not count. Its ratios are 0.083, 0.029 and 0.084.
- The claim of `shared-all` holds in the 4 jobs that count. A fifth job does not change it: its worst job, 0.037, is far below the limit 0.067 of 15 times.
- The CPU models of the users are not known. A future limit on these measures has one value for each CPU model.

### The output does not change

- The route hash and the exact hash of each router on the board stay the same: `corners` `f3ccfe6861f93ffa`, `sections` `d8e7efc8f64bd7ca`, and `shared` and `portfolio` `a624d2afe8f7ea08`.
- The route hash of `shared-all` on `main` is `97ac38e738551e6b`, and the head gives the same hash. One route on `main` takes 1455 s.
- The workflow `Xplat` gives the same 51 route hashes and exact hashes as `main`, in each of the 4 cells. The runs are 40716110206 and 40728475149.
- The router screen gives 126 of 126 records equal to `main`, except `ms` and `commit`. The highway screen gives 784 of 784. The runs are 40716114094, 40716118524 and 40728475194.
- The tests of the digests pass in the CI of the pull request #132.

The job `screen` of `Scale` runs the router screen of `main` and of the head in turn on one runner, 5 rounds each. The times are the median ms of the records of each router.

| Router | `main` | Head | Change |
|---|---:|---:|---:|
| `straight` | 0.08 | 0.09 | +7.1% |
| `plugs` | 0.68 | 0.68 | +0.1% |
| `corners` | 8.60 | 8.50 | -1.2% |
| `corners-smooth` | 9.08 | 9.23 | +1.6% |
| `trunks` | 7.77 | 7.90 | +1.6% |
| `shared` | 11.08 | 10.86 | -2.0% |
| `shared-all` | 13.55 | 10.39 | -23.3% |
| `sections` | 13.82 | 14.00 | +1.3% |
| `sections-tree` | 13.45 | 14.21 | +5.7% |

- The data comes from the run 40728475746 at `418dc3a`. An earlier run, 40718111347, gave changes from -20.1% to +8.5%.
- The router screen uses small boards, so most changes are in the noise of one runner. Only `shared-all` is clearly faster.

### The lane order with no walk for each compare

The merge sort of a run compares pairs of lanes. Each compare walked the common points of the two routes past the run. On a dense run, that walk is long.

- `lane-tails.ts` gives a name to each piece of 2, 4, 8 and more points of each route and of its reverse (Karp, Miller and Rosenberg, 1972). Two pieces have the same name only when they have the same points.
- Thus a compare finds the length of the common part in a few reads of the table. It reads the points only where the two routes part.
- `shared` keeps the place of each run in each route from its walk. The order does not look for the run again.
- The merge sort uses one buffer. It gives the same pairs to the compare, in the same sequence, so each order stays the same.
- `shared-stretch` reads the side of each pair of lanes from the same table.
- A set of small runs does not pay for the table. When each run has fewer than 64 lanes, the order walks as before.
- The table takes approximately 85 MB on the dense board, only for the time of the route.
- The work count `lane` keeps the value of the full walk, because `search` stops at a budget of that count.

On one shared workstation, a route of `shared` falls from 14.5 to 15.5 s to 6.6 to 7.7 s. These times are an indication only. A run of the workflow `Scale` gives the claim.

### The steps of the bench after the route

After the lane order, the three steps after a route cost more than the route. Each step gives the same values with less work.

| Step | Cost before | Change |
|---|---|---|
| `exactStretches.use` | 3999 searches open 4096 of 16 507 nodes each. The straight distance is a weak guide between packed boxes. | `PairSearch` adds the bound of up to 16 landmarks (ALT). Each search reads the best 4. The links are in flat arrays. |
| `measureQuality` | The clearance measures each segment of each route, and many routes share a segment. | The near boxes of a shared segment are found one time. Each route then drops its own ends. |
| `checkProperties` | The check of a run looks at each place of each of its routes. | The check first looks at the place of the first point of the run. |

The table gives the times in ms on one shared workstation, for the route of `shared`. They are an indication only.

| Step | Before | After |
|---|---:|---:|
| `exactStretches.use` | 9147 to 15 282 | 1870 to 3703 |
| `measureQuality` | 2136 to 2612 | 333 to 828 |
| `checkProperties` | 2321 to 3508 | 639 to 709 |

- Two ways of the same length can have different last digits. The guide of `PairSearch` stays below the true distance by more than the rounding error. Thus each distance is the least sum from the start, the value of Dijkstra.
- On the dense board, the hashes of the stretches, the quality and the violations are equal to `main`. The check used the routes of `shared` and of `corners`.
- The hash covers each digit of each value.
- A run with a predicate sink measures each segment of each route as before. So the counts of the predicate dump do not change.

#### The memory of the near boxes (BENCH-HEAP)

The first version of `measureQuality` kept the near boxes of each segment, also of a segment that one route draws. On the nightly board of 100 000 nodes, that list used all of the heap of 4 GB in the router `plugs`.

- [Bench 51317039628](https://github.com/metrograph-labs/highways/actions/runs/51317039628) stopped with an error of memory after 1130 seconds. The three nightly runs before the change passed the same part.
- Each of the segments that `plugs` draws is different. So the kept lists had no second use, and they grew with the board.
- The lists of `plugs` took 129, 274, 567 and 1220 MB at 5000, 10 000, 20 000 and 40 000 nodes. A straight line through the last two values gives approximately 3 GB at 100 000 nodes.

After the repair, `measureQuality` keeps the near boxes only for a segment that two or more routes draw. The kept lists also have a limit of 1 000 000 entries (`KEPT_MAX`). Above it, each route measures its own segments, with the same values.

| Cell at 10 000 nodes | Least heap before | Least heap after |
|---|---:|---:|
| `plugs`, the routes, the hard rules and the quality | 478 MB | 239 MB |
| `straight`, the same part | 100 MB | 50 MB |

The least heap is the smallest heap cap that the cell passes, to 5%. The gate `scripts/bench-heap.ts` holds the least heap of each router of the nightly board ([its caps](../../packages/core/scripts/data/bench-heap/README.md)).

### The time of the predicate dump (DENSE-DUMP)

The workflow `Predicate dump` records each test of the predicates on the dense board. Three jobs hit their limit of 4 hours, and each left an empty file.

- The runs: [41470089660](https://github.com/metrograph-labs/highways/actions/runs/41470089660) after 14444 s, [46574703251](https://github.com/metrograph-labs/highways/actions/runs/46574703251) after 14398 s, [46730410439](https://github.com/metrograph-labs/highways/actions/runs/46730410439) after 14393 s. The full time is larger than each of these times.
- After those runs, the script got a deadline and the job got 8 cells. No later run has read the dense board.
- The script writes the part of the board in work: before each strategy, and after each 5 minutes. A job that dies keeps the last part, and the total line names the strategy in work.
- The deadline is a question after each 100 000 predicate tests. A local probe of the 82 strategies on the dense board found four that were still silent at 75 s. They are `highway/growth`, `highway/ridges`, `highway/frechet` and `highway/corridors+ambiguity`.
- So a dump with a deadline runs in a child process. Its parent stops a strategy after 60 minutes, and a new process does the strategies that are left. It stops the whole dump 5 minutes after the deadline.
- The file keeps the part of each stopped strategy, with its name. Such a dump is not complete, so its job is red.

The table has the time of all seven steps on each board of the set `fixtures`, from the four runs of the workflow in CI. A law over the edges fits the medians.

| Board | Boxes | Edges | Median seconds | Least to most | Measured over the law without the board |
|---|---:|---:|---:|---:|---:|
| `tiny-uniform` | 10 | 15 | 2.2 | 1.8 to 3.0 | 4.14 |
| `case-hub-chain` | 96 | 119 | 20.3 | 17.9 to 27.2 | 0.77 |
| `case-many-groups` | 128 | 187 | 39.8 | 37.9 to 55.6 | 0.78 |
| `small-clustered` | 100 | 200 | 40.8 | 37.4 to 58.2 | 0.72 |
| `case-dense-groups` | 150 | 300 | 71.7 | 64.4 to 95.9 | 0.69 |
| `grid-400` | 400 | 800 | 219 | 217 to 321 | 0.47 |
| `mid-fanout` | 1000 | 2000 | 4531 | 4000 to 5995 | 3.45 |
| `mid-hubs` | 1000 | 2000 | 1614 | 1451 to 2200 | 0.97 |
| `mid-uniform` | 1000 | 2000 | 1542 | 1457 to 2176 | 0.92 |
| `mid-clustered` | 1000 | 3000 | 3570 | 3199 to 4905 | 1.25 |

The law is `seconds = 0.0211 * edges ^ 1.48`. At 4000 edges it gives 4621 s, with a 95 % prediction interval of 1184 to 18037 s.

- The law does not hold for the dense board. The three cut jobs took more than 3 times its value, and they had only the two steps `router` and `highway`.
- The count of the edges is not enough. Three boards have 2000 edges and 1000 boxes, and `mid-fanout` takes 2.9 times as long as `mid-uniform`.
- The 8 cells have 153 600 s together. That is 8.5 times the high end of the interval, so the plan has room. Only a full run can show it.
- For a law of the dense board, the sets `dense-board-500`, `dense-board-1000` and `dense-board-2000` keep the boxes and take fewer edges.
- The workflow does not have these sets yet. The patch `notes/dense-dump-ladder.patch` adds them. A run of them needs its name, because the monthly run does not take them.

To add a run to the record, start `node packages/core/scripts/predicate-dump-time.ts --record <run>=<job log>`. Give one log for each cell.

## The route time at each size (ROUTER-BUDGET step 1)

An earlier run of the layout cover took 4 to 38 minutes for one route at 1000 nodes on six routers. This run times the same six routers on the released core at five sizes. It also times one packed board of 1000 nodes.

- The run: [Scale 42135842178](https://github.com/metrograph-labs/highways/actions/runs/42135842178), on one runner model (AMD EPYC 9V74), Node 26.13.0.
- The boards: `makeFixture` uniform boards with 4 edges for each node, at 125, 250, 500, 1000 and 2000 nodes. The packed board is `joint-v2/rect-grid.freeHeight.holes.none.bimodal.n1000.e-dense.hubs.none.free.sp-gap/s2`, with 1000 nodes and 4000 edges.
- The method: 2 rounds, and two arms `a` and `b` in fresh processes for each size. The A/A ratio is `b ÷ a`. The order of the sizes turns each round. The limit is 10 minutes for one route.
- The records: [`budget/2026-11-06/rows.jsonl`](budget/2026-11-06/rows.jsonl) and its table [`scale.md`](budget/2026-11-06/scale.md).

| router | 125 nodes (s) | 1000 nodes (s) | 2000 nodes (s) | exponent, 1000 to 2000 | packed board (s) | packed ÷ uniform at 1000 |
|---|---:|---:|---:|---:|---:|---:|
| `growth` | 0.15 | 1.57 | 4.97 | 1.66 | over 600 | over 380 |
| `hough` | 0.09 | 0.57 | 1.36 | 1.25 | 72 | 126 |
| `hub-arcs` | 0.54 | 6.52 | 17.33 | 1.41 | 214 | 33 |
| `mlseb` | 1.92 | 38.25 | 90.74 | 1.25 | 260 | 6.8 |
| `ridges` | 0.12 | 0.80 | 1.76 | 1.13 | 385 | 482 |
| `search` | 1.03 | 12.06 | 32.47 | 1.43 | 594 | 49 |

The times are medians of 4 routes. The A/A ratios are 0.93 to 1.03, except `hough` at 2000 nodes (0.84).

- On the uniform boards, each router stays under the budget of 5 minutes at 2000 nodes. The slowest is `mlseb`, at 91 seconds.
- The exponent of a doubling grows with the size on five routers. `growth` goes from 0.89 to 1.66.
- The packed board costs 7 to 480 times the uniform board of the same size. `growth` stops at the limit. `search` and `ridges` are over the budget.
- So the cost comes from the packed layout, not from the count of nodes or edges. The packed board has one route for each router and no A/A arm. Step 2 profiles each router on it.

## The profile of the packed board, and the waste that it shows (ROUTER-BUDGET steps 2 and 3)

[Scale 42172538370](https://github.com/metrograph-labs/highways/actions/runs/42172538370) profiled five of the six routers on the packed board. The rows are on the branch `measure/probes-2026-11-06`.
`growth` stopped at the limit of that run. Its profile is a local read on a window of 500 boxes of the same board.

| Router | Where the time goes | Label |
|---|---|---|
| `growth` | 70% in the compare of two lanes | waste |
| `ridges` | 80% in the compare of two lanes and in the search for a run in a route | waste |
| `search` | 60% in the compare of two lanes | waste |
| `hub-arcs` | 57% in the compare of two lanes | waste |
| `hough` | 64% in the span of a peak, which was cubic in the lines of the peak | waste |
| `mlseb` | 74% in the pairs of samples inside the radius | real growth |

- Each compare of two lanes walked their common points past the run. The table of the section on the lane order removed that walk, but only for `shared` and the lane order `stretch`. The highway routers did not use it.
- A peak of `hough` gave up one line at a time. After each line, it measured the span of all lines again.
- `mlseb` reads each pair of near samples, and a dense board has many of them. Only the constant can fall. A lower order needs a new method, for example a coarser grid of samples.

### The change

- The table of the common points serves each highway plan and each set of shared stretches. One plan has one table for all its runs.
- The search for a run in a route compares the two axes first. Only a near pair needs the distance.
- A peak of `hough` gives up its lines in one pass, and it reads each sine and cosine one time.
- `mlseb` keeps its samples in one flat list, cell after cell. It finds the near cells one time for each cell, and it calculates each distance in place.

Each route keeps its bytes. The hash of the routes and each count of work are equal before and after, for the six routers on windows of the packed board. The 107 fingerprints of the core also stay the same.

### The local reads

The table gives seconds of one route on one shared computer. They are an indication only. The claim needs a new run of the workflow `Scale`.

| Router | 500 boxes, before | 500 boxes, after | The full packed board, after | The full packed board in step 1 (CI) |
|---|---:|---:|---:|---:|
| `growth` | 23.6 | 7.5 | 152 | over 600 |
| `hough` | 3.4 | 0.4 | 1.7 | 72 |
| `hub-arcs` | 9.2 | 8.4 | 74 | 214 |
| `mlseb` | 19.1 (250 boxes) | 5.3 (250 boxes) | 56 | 260 |
| `ridges` | 36.4 | 11.5 | 86 | 385 |
| `search` | 8.0 | 8.0 | 58 | 594 |

- The last column comes from a different computer. Compare it with the other columns only for the order of size.
- `search` does not change on the window of 500 boxes, because the runs of that window are too small for the table.
- The target of each router on the packed board is less than 5 minutes, the budget of step 1. The next run of `Scale` reads it.
- `growth`, `ridges` and `search` were above it. Each one has a row in the [roadmap](../ROADMAP.md#open), and `scripts/router-budget.test.ts` fails when a slow router has none.

The gates count calls, not time. `follow.test.ts` and `stretches.test.ts` fail when a dense plan does not use the table. `hough/index.test.ts` fails when a peak calculates its cosines again. `mlseb/index.test.ts` fails when a sample reads the map of the cells again, and it compares each fit with the plain rule, bit for bit.

## Why `search` is slow on some placements

On placements of the packer `maxrects-cp`, `search` took a median of 10.1 times the time of the median other packer. That read had 25 inputs, which were picked because they were slow. The record `search-placement/1` reads the cause on the packed board of the section above.

The packed board is one column. 977 of its 1000 boxes stand at the left wall, because the packer has a free height and its rule rewards contact with a wall. The record takes a window of 250 boxes and 620 edges, and each arm changes one property of the window. The cost is the count of units of work, so it is the same on each machine.

| Arm | Units of work (millions) | Most routes on one segment of the start plan | Points of the routes of the start plan |
|---|---:|---:|---:|
| The placement of the packer | 1253 | 172 | 45,336 |
| One column, pitch 33 | 1404 | 260 | 59,162 |
| One column, each box moved by up to 1 unit | 1297 | 277 | 59,462 |
| One column, pitch 66 | 1461 | 341 | 59,378 |
| 2 columns | 1234 | 277 | 45,736 |
| 4 columns | 728 | 161 | 21,631 |
| 16 columns (a square) | 504 | 35 | 8,284 |
| The square, each box moved by up to 1 unit | 508 | 32 | 8,486 |
| One column, edges between near boxes | 409 | 8 | 3,739 |

The predictions were written before the first run. The column `First read` has the values with the unit of work of that time. The unit changed on 2026-12-24, when the lane order became faster ([the second fit](CATALOG.md#the-second-fit-of-the-weights)). The other columns have the unit of today.

| Prediction | Limit | First read | Read | Answer |
|---|---|---:|---:|---|
| The one column drives the work. | square ÷ column < 0.333 | 0.219 | 0.359 | not met |
| Ties do not drive the work. | moved ÷ column in 0.75 to 1.25 | 0.867 | 0.924 | met |
| The gap does not drive the work. | wide ÷ column in 0.75 to 1.25 | 1.136 | 1.041 | met |
| The length of the edges carries the column. | near ÷ column < 0.333 | 0.173 | 0.292 | met |
| The squares of the counts on the segments of `corners` follow the work. | rank correlation ≥ 0.9 | 0.65 | 0.75 | not met |

- With the new unit, the square needs 36% of the work of the column. So the column is still the largest cause, but its cost is smaller than before.
- The cause is a column of boxes with long edges. Such edges have only one corridor, so the start plan puts 28 % to 55 % of the routes on one segment. Each of them passes each box between its ends.
- The lane order and the measures of the score read each point of each route, and the pairs of routes on a segment. So their work grows with both.
- The same sum over the start plan has a rank correlation of 0.917 with the work (0.883 with the first unit). This read was chosen after the first run, so it is not a prediction.
- Near-equal costs, ties and a dense grid are not the cause. The packed board covers 1 % of its area with boxes.

**A real input can reach it.** A list or a file tree is one column of boxes, and its cross links are long edges. The option `work` of `search` limits the cost of such a board. A host that can place the boxes in 4 columns or more also removes most of the cost.

The read has one board and one window size. It says nothing about the quality of the routes.

## The tree of sections at 10 000 nodes (H3)

H3 made each router faster at 10 000 nodes with a profile fix. Its old claim, 2 to 2.5 times faster, came from separate jobs.
The workflow `Remeasure` (run 41369331158) timed the core before `fa1dd82` and the workspace in one job, with an A/A arm. Each of the 5 jobs runs each arm in a fresh process in each round.
The board is the fixture `large-clustered` of 10 000 nodes. The [record](verdicts/remeasure/h3.json) keeps each job. The A/A band of each job contains 1, so each job counts.

The ratio is the time of the workspace over the old time. The columns give each CPU model.

| Router | Interval | Xeon 6973P-C, 2 jobs | Xeon 8573C, 1 job | EPYC 9V45, 2 jobs | Verdict |
|---|---|---|---:|---|---|
| `corners` | 0.339 to 0.471 | 0.380 to 0.390 | 0.460 | 0.339 to 0.471 | The claim holds. |
| `corners-smooth` | 0.370 to 0.502 | 0.389 to 0.475 | 0.468 | 0.370 to 0.502 | The gain is smaller than the claim. |
| `trunks` | 0.382 to 0.506 | 0.382 to 0.423 | 0.449 | 0.400 to 0.506 | The gain is smaller than the claim. |
| `shared` | 0.335 to 0.435 | 0.359 to 0.361 | 0.381 | 0.335 to 0.435 | The claim holds. |
| `shared-all` | 0.170 to 0.231 | 0.188 | 0.200 | 0.170 to 0.231 | The claim holds. |
| `sections` | 1.147 to 1.332 | 1.173 to 1.243 | 1.290 | 1.147 to 1.332 | The workspace is slower. |
| `sections-tree` | 2.667 to 3.211 | 2.671 to 2.744 | 2.667 | 2.828 to 3.211 | The workspace is slower. |

- The old arm is the core before `fa1dd82`. So the ratio also contains each change after `fa1dd82`.
- On this board, the 2 jobs on EPYC 9V45 differ more than the CPU models. So the CPU model does not explain all of the spread here.
- The item SECTIONS-SLOW found the changes that made `sections` and `sections-tree` slower. The sections below give its steps.

### The profile of `sections-tree` and the second fix (SECTIONS-SLOW step 2)

The workflow `Profile` (run 41505173044) profiled `sections-tree` on `large-clustered` at `bce22a5`, the commit before SEARCH-SPEED (#259).
The run keeps one profile, the profile of `bce22a5`. It has no profile of `c6af859`.
A function that `c6af859` does not have gets the share 0 % at `c6af859`.

| Function | Self time at `bce22a5` | Total time at `bce22a5` | At `c6af859` | Changed by #259 |
|---|---:|---:|---|---|
| `CornerGraph.#search` | 20.8 % | 58.2 % | not there | yes |
| `MinHeap.#down` | 11.1 % | | there | yes, 8.3 % of it is in `#search` |
| `dist` | 10.1 % | | there | yes, 6.7 % of it is in `#search` |
| `SoftGraph.path` | 8.7 % | 14.5 % | not there, 0 % | no |
| `Grid.#walk` | 8.3 % | 17.6 % | there | no |
| `CornerGraph.#nearestVisible` | 7.1 % | 13.8 % | there | only the table of buckets |

The largest cost that #259 did not change is `SoftGraph.path`. Only `fewerFar` uses it, and `fewerFar` came after `c6af859` (#33).
The search is a feature: it finds a way through fewer far boxes. But much of its time is waste, and a change can remove that waste:

- One line takes 4.5 % of all the time. It gets the cost of each box of each link from a function, with a look-up in a set.
- Each search makes three new arrays over all the vertices, and a new heap.

The fix keeps the costs of the boxes in a typed array with a stamp, so the search uses `cost` one time for each box.
The links, their lengths and their boxes are in flat typed arrays. The arrays of the search and the heap stay from one search to the next.
The search adds the same box costs in the same order, so each path and each cost stays the same to the last bit.
A new test compares the search with a copy of the search of version 0.11.0, with a new cost function in each search.
The `Sections gate` run 41691623211 of #276 timed the fix. The A/A spread of the run is 0.025, below the noise cap 0.058.
The head takes 0.943 times the time of its parent (41.4 s against 43.9 s), and 0.928 times the time of the fixed base `25a2be4`.
The interval of the head over the A/A arm is 0.930 to 0.950. So the fix is faster, and the gain is 5 % to 7 %.

### The walk of the grid (SECTIONS-SLOW step 3)

The same profile gives `Grid.#walk` 8.3 % self time and 17.6 % total time. No fix changed it.
Most of its time comes from the legs of `square` in `levels.ts`, through `Obstacles.clear`. Each leg is a different segment, so the fix is in the walk.
The line data of the profile shows two costs in the walk:

- The look-up of each bucket takes 2.0 % of all the time. The key of a bucket is not a small integer, so the map hashes a boxed number.
- `Math.hypot` takes 1.8 % of all the time. It gives the number of steps of each segment.

The fix ([#280](https://github.com/metrograph-labs/highways/pull/280)) keeps the buckets in a table with open addressing, by the same keys. Each key gives the same list of items.

A segment parallel to an axis uses its other side as its length. `Math.hypot` gives the same value.
For a different segment, a square root gives the length. The square root and `Math.hypot` differ by a few units in the last place.
Far from a whole number of steps, the two lengths round up to the same number. Near a whole number, the walk uses `Math.hypot`.

So the walk has the same steps, the same buckets, the same items in the same order and the same work counts.
A new test compares the grid with a copy of the grid of version 0.11.0, on seeded scripts of adds and queries.

The gate run 41712051689 finds the head faster against its parent: ratio 0.964, interval over the A/A arm 0.950 to 0.988, A/A spread 0.019. The head is 0.904 times the fixed base `25a2be4`.

### The H3 remeasure after the fixes (SECTIONS-SLOW step 4)

The workflow `Remeasure` (run 42114442742) timed H3 again on `ad00fff` of `main`. This commit has SEARCH-SPEED (#259), the fix of `SoftGraph.path` (#276) and the fix of the walk (#280).
The plan is the plan of run 41369331158: the core before `fa1dd82`, the board `large-clustered`, 5 jobs, fresh processes, 3 rounds and an A/A arm.
The [record](verdicts/remeasure/h3-2026-11-05.json) keeps each job. The A/A band of each job contains 1, so each job counts.

The ratio is the time of the workspace over the old time. The CPU models are EPYC 7763 (2 jobs), Xeon 8370C (1 job) and EPYC 9V74 (2 jobs).

| Router | Interval of the 5 jobs | Old time | Time of `ad00fff` | Before the fixes | Verdict |
|---|---|---:|---:|---|---|
| `corners` | 0.264 to 0.287 | 56.9 s | 15.0 s | 0.339 to 0.471 | The claim holds. |
| `corners-smooth` | 0.291 to 0.314 | 56.2 s | 17.1 s | 0.370 to 0.502 | The claim holds. |
| `trunks` | 0.294 to 0.315 | 48.3 s | 15.0 s | 0.382 to 0.506 | The claim holds. |
| `shared` | 0.263 to 0.296 | 123.9 s | 35.0 s | 0.335 to 0.435 | The claim holds. |
| `shared-all` | 0.149 to 0.173 | 242.6 s | 37.4 s | 0.170 to 0.231 | The claim holds. |
| `sections` | 0.857 to 0.971 | 39.4 s | 38.1 s | 1.147 to 1.332 | The workspace is not slower. |
| `sections-tree` | 1.930 to 2.307 | 17.8 s | 37.8 s | 2.667 to 3.211 | The workspace is slower. |

- The times are the medians over the jobs. Each router has a different old time, so compare the ratios, not the times.
- `sections` is below the A/A band in 4 jobs of 5, and in the band in job 1. So the regression of `sections` is gone.
- `sections-tree` is slower in each job. Its ratio is near the ratio of 1.92 at `c6af859` in the bisect.
- So most of the rest comes from the step at `e55dde1` (#7). That change routes the links of a level from box to box around the other items.
- [Step 5](#the-price-of-the-links-from-box-to-box-sections-slow-step-5) prices #7 with a profile of `e55dde1` and its parent.

### The price of the links from box to box (SECTIONS-SLOW step 5)

The workflow `Profile` (run 42172523936) timed `e55dde1` (#7), its parent and `c5ee4b7` of `main` in one job. The board is `large-clustered`, with 5 rounds in fresh processes.
The router is the router of the example boards: `sections-tree` with `margin` 20, `stretch` 3 and `cap` 6.

| Commit | Route | Level links alone | Route over the parent of #7 | Route over #7 |
|---|---:|---:|---|---|
| The parent of `e55dde1` | 107.9 s | no such function | 1 | |
| `e55dde1` (#7) | 146.4 s | 62.3 s | 1.357, slower (A/A band 0.940 to 1.060) | 1 |
| `c5ee4b7` | 59.7 s | 37.0 s | 0.554, faster (A/A band 0.940 to 1.060) | 0.594, faster (A/A band 0.932 to 1.068) |

- #7 made the route 1.357 times slower. The later fixes took more than that back: `main` takes 0.554 times the time before #7.
- The level links take 62 % of the route on `c5ee4b7`. The other parts take 22.7 s.
- The step 4 remeasure gives 37.8 s for `sections-tree` and 17.8 s for the old core. With the same share, the parts without the links take approximately 14 s. This is an estimate, not a measure.
- So the links from box to box explain the rest of the ratio of 1.93 to 2.31. The old core drew no such links.

The profile of the level links has no single waste any more:

| Part | Self time |
|---|---:|
| The search of the corner graph and its heap (`#search`, `#down`, `set`, `estimate`) | 41.9 % |
| `Grid.#walk` | 16.3 % |
| The search of the soft graph and its heap (`path`, `#down`) | 11.3 % |
| `square` | 3.3 % |
| `hitsRect` | 3.0 % |

Two more changes with the same output were tried on one local machine, and neither is in the code:

- A list of the last 4 boxes that stopped a leg of `square` cuts the sight tests by 14 % to 27 %. The local times show no gain.
- A quick test of the bounding box in `hitsRect` was slower in each local run.

**Decision:** the rest of the cost is the price of the feature. The links of a level go around the other items, and the old core drew no such links.
The `Sections gate` keeps this price: it times each change of the route against its parent and against a fixed base.
