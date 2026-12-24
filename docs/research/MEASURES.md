# The measures of a good result

This note is the research item MEAS0 of the [roadmap](../ROADMAP.md). It gives the measures of a good route, bundle, curve, group, zoom level and board.

Each measure has a formula, a scale, a cost class and a source. The later items use this note:

- MEAS1 puts the measures in the bench, with seeds, medians and spread. It gives the Pareto front of each step.
- MEAS2 compares each router to an exact optimum on small boards.
- CURV-R and GRP-R use the measures of the curves and of the groups.
- TUNE sweeps the options of each strategy against the measures.

## Summary

- The note gives 59 measures in six areas. Routes have 15, bundles 9, curves 11, groups 9, zoom levels 10 and room 5. Three more measures belong to the layout of the host.
- The bench measures 15 of the 59 today, and 9 in part. The other 35 are new.
- The new measures include the crossing angle, the plug spacing (the angular resolution of a box) and the bending energy of a curve. The stability across zoom levels is also new, and so is the ratio of the ink that bundles save.
- The note proposes 6 new hard rules. Four are for curves, one is for levels and one is for room.
- The [short list](#the-short-list-for-meas1) gives the order in which MEAS1 adds the measures.

## How to read an entry

Each area has one table. The columns are:

| Column | Meaning |
|---|---|
| Id | The id of the measure. MEAS1 uses it in the names of its columns. |
| Measure | The name of the measure. |
| Rewards | The property of a good result. |
| Formula | The math, in code font. The notation is in the next section. |
| Scale | The unit or the range. The sign `↓` means "lower is better". The sign `↑` means "higher is better". |
| Cost | The cost class. Refer to [Cost classes](#cost-classes). |
| Kind | `rule`, `fault` or `score`. Refer to [Kinds](#kinds). |
| Today | `yes`: the bench measures it. `part`: the bench measures a part of it or a near value. `no`: the bench does not measure it. |
| Source | The study or the design that the measure comes from. "Own" means a measure of this library, with the item that added it. |

### Notation

- `n` is the number of nodes, and `m` is the number of edges.
- `r_e` is the route of the edge `e`. It is a polyline with the points `p_0 .. p_k`.
- `L(r)` is the length of a polyline. `span(e) = dist(p_0, p_k)` is the distance between its ends.
- `φ_i` is the turn of a polyline at the vertex `i`, in radians from `-π` to `π`.
- `P` is the number of points of all routes.
- `S` is the set of drawn segments. A segment that several routes share counts one time, as in `measureQuality`.
- `X` is the set of crossings of `S`. `θ_x` is the angle of the crossing `x`, in degrees from 0 to 90.
- `κ(s)` is the curvature of a curve at the arc length `s`.
- `u` is the unit of length of a board: the median of the short sides of the boxes. A length divided by `u` has no unit, so boards of different sizes compare.
- `q_p(x)` is the `p` quantile of the values `x`. `q_0.5` is the median.

### Cost classes

MEAS1 measures fixtures with up to 100 000 nodes. The cost class tells the largest fixture for each measure.

| Class | Time | At 100 000 nodes |
|---|---|---|
| `linear` | `O(P + n + m)` | Yes, on each run. |
| `n log n` | A sort, or a query of the bucket grid of the bench (`Grid`). The grid is linear when the density of the boxes and the segments is even. | Yes, on each run. |
| `quadratic` | `O(n^2)` or `O(m^2)` for all pairs, or `O(p q)` for a pair of polylines with `p` and `q` points. | Only to 1 000 nodes. Above that, a seeded sample of 2 000 items gives an estimate, as `crossings` does today. |
| `extra run` | The measure routes a second input, or routes with a second router. | Twice the time. The workflow `Bench` starts it in CI. |

### Kinds

- A `rule` is a hard rule. A correct result has no violation. A strategy with a violation does not enter a Pareto front.
- A `fault` counts links with a known defect. A good result has 0. A fault is not a rule, because some boards have no result without the defect.
- A `score` is a value to make better. Scores make the axes of the Pareto fronts and the weights of TUNE.

## The state of today

### The hard rules of today

`checkProperties` in [`properties.ts`](../../packages/core/src/bench/properties.ts) checks 8 rules. `benchOne` in [`run.ts`](../../packages/core/src/bench/run.ts) checks a ninth rule: the same input gives the same result.

| Rule | What it checks |
|---|---|
| `complete` | Each edge has one route with two points or more. |
| `ends-at-plugs` | Each route starts and ends on the boxes of its nodes, within `TOLERANCE` (0.5 units). |
| `fixed-plugs` | The route of an edge with a fixed plug starts or ends at that plug. |
| `no-pass-through` | No segment of a route goes through a node that is not one of its ends. |
| `counts-sum` | At each level, the items hold each node one time. The counts of the links add up to the edges between the items. |
| `link-ends` | Each link of a level starts and ends on the boundaries of its items. |
| `bundle-trunk` | Each route of a bundle starts with its trunk. An edge is in one bundle at most. |
| `run-shared` | Each run has two edges or more. Each route of a run holds the points of the run in a row. |
| same twice | Two routes of the same input give the same data (`sameData`). |

### The values of today

The bench gives these values. The tables of these values use one seed of each fixture. Since MEAS1, the measure suite examines several seeds of each fixture family and gives the spread.

| Values | Function | File |
|---|---|---|
| `ink`, `crossings`, `bends`, `inflections`, `clearance`, `tight`, `detour`, `plugAngle` | `measureQuality` | [`quality.ts`](../../packages/core/src/bench/quality.ts) |
| `through`, `backtrack` (out and back), `worstDetour`, `outside` | `measureLinks` | [`links.ts`](../../packages/core/src/bench/links.ts) |
| `overlaps`, `items`, `groups` of each level | `measureLevel` | [`links.ts`](../../packages/core/src/bench/links.ts) |
| `through` (polyline, free and clamped), `length`, `ms` of each curve type | `benchCurveStrategies` | [`curves.ts`](../../packages/core/src/bench/curves.ts) |
| `area`, `laneThrough` and the faults of the far view | `benchRoom`, `sweepRoom` | [`room.ts`](../../packages/core/src/bench/room.ts) |
| `hubRoutes`, `runs`, `levels`, `farItems` | `sweepSections` | [`sections.ts`](../../packages/core/src/bench/sections.ts) |
| `mean`, `max` and `moved` of the Fréchet distance | `measureStability` | [`quality.ts`](../../packages/core/src/bench/quality.ts). No table of the bench uses it. |
| `ms`, `deterministic`, `violations` | `benchOne` | [`run.ts`](../../packages/core/src/bench/run.ts) |
| The short list below, the counts of the proposed hard rules, the spread over the seeds and the Pareto fronts (MEAS1) | `runSuite` | [`suite.ts`](../../packages/core/src/bench/suite.ts) and [`measures/`](../../packages/core/src/bench/measures/) |

### The gaps of the list of 2026-11-05

Each gap has a date or a reason. A gap with a reason has a measure in the screen, and the name of that measure is here.

| Gap | State | Date or reason |
|---|---|---|
| `bends` counts each vertex of a polyline, and it ignores the angle of each turn. | closed | `route.turn.mean` and `route.turn.max` (R4) read the angle, and `route.inflections` (R15) reads the changes of side. `route.bends` stays as a count. |
| `detour` is a mean, and `worstDetour` is a maximum, so one bad route hides in the mean. | closed | `route.detour.median`, `route.detour.q95` (R5) and `route.detour.max` (R6) read the spread. |
| `crossings` counts each crossing of two shared stretches one time. | closed by ROUTE-PAIRS | `route.crossings.pairs` counts the pairs of routes that cross. R1 stays, because a bundle can want few ink crossings. Each one has a partner measure: read them together across routers that share segments. |
| The crossing count with open lanes is different. | closed by PAINT-TIE | `crossingPairs` is the one count of lines, and `routePairCrossings` is the one count of routes. They read one grid. `route.bundle.lane-crossings` (B5) stays a different question, and the record `paint-tie/1` reads it beside the count. |
| No value gives the angle of a crossing. | closed | `route.crossing-angle.mean` and `route.crossing-angle.min` (R2). |
| No value gives the space between plugs. | closed | `route.plug-spacing.min` and `route.plug-spacing.q05` (R11). |
| No value gives the shape of a curve. | closed | C1 to C4 and C8 of the suite read the joints, the energy and the deviation. C5 has no code, and the table below states this. |
| No value gives the quality of a group. | open | 2026-12-22: a random key has a larger gain than a key with a meaning on R1 and B1 ([the read](KEY-ARMS.md)), so the guards do not read it. AMBIGUITY-FLAT read `route.bundle.ambiguity` (B4) on keyed inputs: it keeps a range over routers, and it hides a large change at its top. `route.bundle.reach` (B4) joins it. Neither reads if a group has a meaning. `route.overlap.share` and `route.overlap.peak` (B11) stay. |
| No value compares two zoom levels. | closed | Z6 to Z9 read the nesting, the positions, the order and the agreement of the levels. |
| No value compares two results of inputs with a small change. | open | No measure of the bench reads a shift. `route.stability.edits.mean` and `route.stability.seed.mean` (Z10, Z12) read an edit and a seed. The record `route-tie/1` gives the floor of each route measure of 6 routers under 5 shifts of 1e-12. [The read of a tiny shift](#why-a-route-moves-under-a-tiny-shift) gives the cause of each move. |

### The read of the painted count

The record `paint-tie/1` reads 3 routers on 102 boards, with 5 drawn vectors for each move. The read of the figures below had 84 boards. `node packages/core/scripts/paint-tie.ts` writes it. Each figure of this section is of counter version 2, the value of `PAINT_COUNTER`. The figures are the read of PAINT-TIE, on 2026-11-05. The record follows the routes of today, so its counts differ a little.

**The shared run in R1.** A route can join another route on a segment, go along it and leave it. The end of the route then lies on the segment, so its float sign is 0 or comes from rounding.

- The rule: R1 compares the side where the route joins the run with the side where it leaves. Different sides are one crossing. The same side is no crossing.
- The case: on the board `exact-v1/clustered/s4`, the edges e3 and e7 of `ridges` share a run. The float sign gave 12 crossings, and the drawing has 13. Turns and shifts of these two routes give a sign of 0 or 1. The rule gives 1 on each of 60.
- The effect: [`shared-run.json`](shared-run.json) has each count by the sign and by the rule. `exact-v1` goes from 36,280 to 38,370, and `screen-v1` from 606,379 to 633,509.
- On `screen-v1`, no label of R1 moves for the routers. For the highways, 7 labels move: `stubs` and `streets` become better. `spiral`, `divided`, `fdeb`, `mesh` and `areas` get no verdict.
- An estimate above 20,000 segments keeps the sign. A run where the two routes share both end vertices stays in the pair count only.

**The one count.** `crossingPairs` reads lines, and `routePairCrossings` reads routes. Both read each point on the grid `EPS_STEPS`, which comes from `EPS` of the contract. A property test pins equal counts on lines with no shared vertex. These counts answer other questions and keep their own rules: R1 of `measureQuality`, `measureHighways`, `drawnSegments`, `tracing` and `curriculum`. `route.bundle.lane-crossings` (B5) reads the order of lanes in a bundle.

**An exact predicate does not end the tie.** An exact predicate decides the bits that it gets. A shift changes those bits, so the answer can change. The grid changes the bits before the test. The exact arm adds 3, 83 and 99 points over the float arm on `shared-all`, `sections` and `sections-site`. That is the size of what float rounding hides.

**What a shift moves.** Each cell is the sum over the 3 routers, 2 kinds of line and 5 vectors. A moved point is one crossing more or fewer for a pair of edges.

| Shift | Move | Grid at origin 0 | Float | Grid at the low corner of the lines | Grid at the low corner of the boxes |
|---|---|---:|---:|---:|---:|
| All lines | 1e-12 | 0 | 786 | 0 | 0 |
| All lines | 1e-10 | 21 | 838 | 0 | 0 |
| All lines | 1e-8 | 1,073 | 553 | 0 | 0 |
| All lines | 1e-7 | 11,056 | 722 | 0 | 0 |
| All lines | 0.3 | 29,254 | 497 | 0 | 0 |
| All lines | 0.5 | 30,927 | 21 | 0 | 0 |
| All lines | 7 | 61 | 424 | 0 | 0 |
| Rooms | 1e-12 | 0 | 10,332 | 0 | 0 |
| Rooms | 1e-10 | 0 | 10,326 | 0 | 0 |
| Rooms | 1e-8 | 121 | 10,506 | 147 | 109 |
| Rooms | 1e-7 | 1,019 | 10,844 | 1,089 | 995 |
| One line added at the low corner | 0.3 | 0 | 0 | 30,737 | 0 |
| One box added at the low corner | 0.3 | 0 | 0 | 0 | 29,171 |

- The move 0.5 gives a shift that float addition does not round. So the float cell 21 is no control for the grid at that move. The move 0.3 is the fair control.
- A form with its origin at a low corner passes each row of a shift of all lines, because the origin moves with them.
- The form at the low corner of the lines fails the rule of one grid for each board. Two routers on one board read different grids, on 43 to 71 of the 84 boards.
- The form at the low corner of the boxes keeps one grid for each board. But one box that moves that corner moves 29,171 points, the same size as a shift of the grid at origin 0.

**The choice.** The grid at origin 0 stays. Each form moves near 1.4 % of the points under one stated change, so the frame does not remove the noise. The frame needs the boxes in each count, and a change at one corner reads the whole board again. With origin 0, a change moves the count only where the lines moved. A shift by a multiple of the grid moves nothing beyond rounding: the move 7 reads 61 points of near 2.08 million.

**The floor of a claim.** A gain on this count that is smaller than the moved share of the largest vector is no gain. This table reads the move 0.3. The mean is over the 5 vectors, and the field `floors` of the record holds each vector.

| Router | Kind | Mean moved points | Largest moved points | Points | Mean share | Largest share |
|---|---|---:|---:|---:|---:|---:|
| `shared-all` | painted | 32 | 47 | 43,627 | 0.07 % | 0.11 % |
| `shared-all` | polyline | 1,928 | 2,606 | 78,768 | 2.45 % | 3.31 % |
| `sections` | painted | 923 | 1,244 | 54,074 | 1.71 % | 2.30 % |
| `sections` | polyline | 628 | 846 | 58,315 | 1.08 % | 1.45 % |
| `sections-site` | painted | 1,221 | 1,608 | 84,011 | 1.45 % | 1.91 % |
| `sections-site` | polyline | 1,119 | 1,443 | 96,842 | 1.16 % | 1.49 % |

These floors are sums of moved pairs, and they count both directions. So a floor divided by the boards is not a value for `resolution` of `checkMeasures`, which reads a median net change on one board. The read of joint wins reads that net change on each board.

**Two routers on one board.** This direct read compares each router on the frame of the boxes and on its own low corner. It answers how far a shared frame matters. The moved pairs of a router are 0.04 % to 2.50 % of its pairs on the frame. On 2 of 504 boards of a pair of routers, the sign of the gap between them changes. Both are in one row of polylines.

**What the grid removes.** On painted lines, the totals fall by 41, 285 and 276 points against float, or 0.09 %, 0.52 % and 0.33 %. On polylines the totals rise by 218, 113 and 102.

- Each point that the grid removes has its touch under the grid. The count over the grid is 0 on each row.
- 3, 483 and 571 removed painted points have a crossing point over 1e-6 from the nearest end, and up to 224 units from it. Their sine is at most 4.3e-13, so these are parallel lines with a touch. No removed point has a real angle.
- One point that the grid adds has a real angle, with sine 0.073, on `sections`. A hand read shows an end of a segment 2.8e-7 from the other segment. The crossing point is 3.8e-6 from that end only because the angle is small.

**The rate of a flip.** The estimate 2 x move / grid reads low by 4.2 to 5.6 times. The rate here is the moved points over the crossings with a touch under the grid. On painted lines it is 63.3 % at move 1e-7, and the estimate is 15.1 %. At move 1e-8 it is 6.7 %, and the estimate is 1.6 %. Over all pairs with a touch under the grid, the same moved points are 5.3 % and 0.56 %. An inference names the cause: a pair has 4 ends with 2 coordinates each, and any of them can round to another place. No shift of 1e-12 moved a point, with a high limit of 0.052 % for a flip.

### Why a route moves under a tiny shift

A shift of a whole board carries no meaning. The record `graph-shift/2` moves each of 93 boards by five vectors of approximately 1e-12, and it reads each route of `corners` that moves. `node packages/core/scripts/graph-shift.ts` writes it in approximately 100 s. The causes have the date 2026-12-22, and the read of the grid has the date 2026-12-24.

The five shifts give 266 moves, on 145 of 6,589 routes. For each move, the read finds the first step that differs between the two runs:

| First step that differs | Moves | Boards | Largest gap of the comparison |
|---|---|---|---|
| The side of a plug: `\|dx\|` against `\|dy\|` between two boxes | 118 | 10 | 0 |
| The nearest corners of a corner: two distances | 112 | 18 | 1.7e-13 |
| The path of the search: two lengths | 17 | 7 | 4.5e-13 |
| A corner that exists in one run only: its distance to a box against a margin | 14 | 3 | 0 |
| A route inside a frame: two lengths | 5 | 2 | 1.4e-14 |

- Each move is a tie. The two sides of the comparison are equal, and rounding decides between them. No test of sight changes its answer.
- The nearest corners come first by boards. The side of a plug comes first by moves, but 99 of its 118 moves are on one family, `lattice-x`.
- A tie rule in the search alone can reach the 17 moves of the search and the 5 moves inside a frame. The other 244 moves need a rule in three more comparisons.

**One rule for all of them.** The function `withBoardGrid(router)` puts each side of each box on a grid of 2^-20 units before the router reads the board. No route of the seven routers moves then:

| Router | Moves, whole numbers | With the grid | Moves, boards smaller by 3 | With the grid | Routes that the grid changes there |
|---|---|---|---|---|---|
| `corners` | 266 | 0 | 407 | 0 | 118 |
| `trunks` | 261 | 0 | 413 | 0 | 117 |
| `shared` | 345 | 0 | 535 | 0 | 143 |
| `shared-all` | 836 | 0 | 750 | 0 | 306 |
| `sections` | 1,578 | 0 | 1,825 | 0 | 367 |
| `sections-tree` | 1,987 | 0 | 2,965 | 0 | 571 |
| `seams` | 332 | 0 | 806 | 0 | 202 |

- The boards of the families have whole numbers, so they are on the grid. There, the grid changes no route.
- On the same boards made smaller by 3, the grid also decides the ties with no shift. Thus it changes 2 % to 9 % of the 6,589 routes.
- A place in the middle between two lines of the grid can still go to each of the two lines. A board from a calculation has such a place by accident only.

The grid is opt-in. A router with no grid still has routes that depend on a shift with no meaning.

### What rests on `route.crossings`

`route.crossings` keeps one segment for each pair of ends, and a touch at an end does not count. So a router that shares more segments can lower it with no fewer crossings between routes. This list names each use of the measure. The words of a page change only by the rule of PAINT-TIE and of the Results refresh.

**Verdicts.** The record `packages/core/scripts/data/route-pairs/claims.json` names each verdict row.

- 315 verdict rows read `route.crossings`: 130 `better`, 103 `worse`, 78 with no verdict and 4 that depend on the mix.
- In 128 of the 130 `better` rows, the strategy also saves more ink than its base. These rows cover 51 strategies. The 2 other rows are `adam` on `screen-v2` and `screen-v3`.
- 78 of the 103 `worse` rows have no more ink saved. A router that shares less can read `worse` by the same count.
- These counts show a risk and do not show a cause. A Screen with `route.crossings.pairs` tells which verdicts move.

**Code that chooses by the measure.**

| Place | Use | State |
|---|---|---|
| `src/whole/portfolio/index.ts:93` | The rank share of the measure, with the detour and the ink, chooses a setting of `board-portfolio`. | On, weight 1. |
| `src/whole/crops/index.ts:146` | The same three rank shares choose a setting of `crops`. | On. |
| `src/whole/fireflies/index.ts:95` | `swarmScore` adds the measure for each edge. | On. |
| `src/routers/adam/index.ts:265` | `adam` keeps the routes of `shared` when its own routes read more. | On. |
| `src/highways/search/index.ts:147` | The term `crossingWeight` of `search`. | Off by default. The value 0.3 is a variant. |
| `scripts/promotion.ts:50` | A floor of 0, and a guard on the steps `router`, `highway` and `whole`. | A gate. |
| `scripts/screen-verdict.ts:25` | A guard of the verdicts of the steps `router` and `highway`. | A gate. |

`scripts/portfolio.ts` does not read the measure: its values are B10 and B1. `tracing` and `curriculum` count `segmentsCross` for each pair of routes, so a shared stretch does not hide a pair. A touch at a shared vertex stays out of those two counts.

**Lines of the pages that compare routers that share segments.**

| Place | Claim | State on the record `route-pairs/2` |
|---|---|---|
| `README.md:61` | `shared` and `shared-all`: the crossings go down by 4 to 30 times. | The line states the limit of the count. `shared-all` reads 1.008 of `corners` in pairs. |
| `README.md:71` | `sections-tree`: 3.4 to 5.1 times fewer crossings. | The line states no limit. This router is not in the record. |
| `README.md:73` | `sections`: 2.2 to 3 times fewer crossings. | The line states no limit. `sections` reads 1.170 of `corners` in pairs. |
| `README.md:57` | `trunks`: 10% fewer crossings on `mid-fanout`. | The line states no limit. This router is not in the record. |
| `packages/core/README.md:334` | `passes: 3`: crossings fall up to 28%. | The two arms share segments. Not read. |
| `packages/site/src/opt-in.ts:26` | `adam`: R1 `better`. | Not read. |
| `packages/site/src/opt-in.ts:36` | `attraction`: B1 and R1 `better`. | Not read. |
| `packages/site/src/opt-in.ts:41` | `canals`: R1 and B1 `better`. | Not read. |
| `docs/research/CATALOG.md:1537` | `canals` removes 6% of the crossings. | Not read. |
| `docs/research/CATALOG.md:1539` | `preferences` removes 2% to 3% of the crossings. | Not read. |
| `docs/research/CATALOG.md:1730` | `crossingWeight` 0.3 gains on R1. | Not read. |
| `docs/research/CATALOG.md:1876` | `approval`: 1.288 crossings for each edge, against 2.079 of `shared`. | Not read. |
| `packages/site/src/compare-data.ts:119` | The row `R1.crossings` of the compare page. | A measure with no claim. It needs a partner row. |

### The relation of the two crossing counts

`route.crossings` counts each crossing of two painted segments one time. `route.crossings.pairs` counts each crossing of two different routes. So the pair count is usually the larger count. The relation is this bound, for one result with no sample:

`crossings - self - touch <= pairs`

- `self` counts the crossings of two segments that one route alone draws. The pair count leaves out a route that crosses itself.
- `touch` counts the other crossings that are not strict on the grid `EPS`: the segments touch, or an end of one lies on the other. The float test can read such a place as a strict crossing.

The class `touch` is 0 on each row of the record. Before the rule of a shared run, 3 rows of `packed-grid` had one such crossing each. The float sign counted a touch where no two routes cross. The rule removed the three.

The function `paintedOutsidePairs` reads the two classes, and the record `route-pairs/2` holds them on each of its 420 rows. A test holds the relation on each row. A later row outside the relation is a finding, and it is not noise.

Two limits apply to this check:

- **It is not an identity.** Real functions can read outside it. The painted count joins two segments when their ends round to one key on a grid of 1/8. So a second route that nearly draws a segment takes the crossing out of `self`. The pair count reads the exact points, and it leaves that crossing out. A test in `src/bench/route-pairs.test.ts` builds this case on two made-up routes, and it reads 1 painted crossing outside the relation against 0 pairs. No row of the record reads this.
- **It is a one-sided bound with room.** The room of a row is `pairs - (crossings - self - touch)`. The median room is 26 over the 420 rows, and the room is 0 on 78 rows. A fault that lowers the pair count by less than the room of a row reads no fault. So this check holds the classes, and it does not hold the size of either count.

The pair count is under the painted count on 6 of the 420 rows:

| Board | Router | `crossings` | `pairs` | Class |
|---|---|---:|---:|---|
| `pipeline`, seed 0 | `sections-site` | 14 | 13 | `self` 1 |
| `local-mesh`, seed 0 | `sections-site` | 920 | 908 | `self` 73 |
| `local-mesh`, seed 1 | `sections-site` | 857 | 824 | `self` 82 |
| `lattice-x`, seed 0 | `sections-site` | 19 | 18 | `self` 2 |
| `lattice-x`, seed 1 | `sections-site` | 17 | 15 | `self` 3 |
| `lattice-x`, seed 2 | `sections-site` | 12 | 11 | `self` 1 |

### The sample above 20,000 segments

Up to 20,000 segments, `route.crossings` is a full count. Above that size, it is a full count while the board has at most 20,000,000 crossings (`CROSSING_BUDGET`).

A sample of 2,000 segments runs first. When the low end of its interval is above the budget, the measure gives that estimate. Otherwise the full count runs, and it stops when it passes the budget.

The budget counts crossings and not time, so each machine reads the same value. Each estimate has an interval at 95%, in `route.crossings.low` and `route.crossings.high`.

| Work | Segments | Crossings | Time of the full count |
| --- | --- | --- | --- |
| 9 rows of `grid-400` and the mid boards | at most 80,000 | at most 293,383 | at most 181 ms |
| `large-clustered`, 9 routers | 30,000 to 720,000 | at most approximately 15,500,000 | at most 13.5 s |
| `huge-clustered`, `straight` | 200,000 | 617,000,000 | 410 s |
| `huge-clustered`, `plugs` | not recorded | not recorded | 485 s |

The times come from one CI run. So a sample stays only for `straight` and `plugs` on `huge-clustered`, where the full count takes minutes. The page has a budget of 1,000,000 crossings (`PAGE_BUDGET`), so its worker stays quick.

The record `packages/core/scripts/data/crossings-sample/record.json` reads the estimate of a sample against the full count of the same segments. The sample is forced with the option `limit`.

| Board | Router | Segments | Full count | Estimate | Error | 5 other draws | Worst draw | Full count in the range |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `grid-400` | `corners-smooth` | 20,789 | 12,614 | 12,364 | 1.98% | 10,997 to 12,551 | 12.82% | no |
| `mid-uniform` | `plugs` | 48,000 | 80,360 | 80,616 | 0.32% | 77,712 to 81,804 | 3.30% | yes |
| `mid-uniform` | `corners-smooth` | 56,083 | 44,028 | 42,960 | 2.43% | 41,067 to 46,002 | 6.73% | yes |
| `mid-clustered` | `plugs` | 72,000 | 198,801 | 193,986 | 2.42% | 192,114 to 209,034 | 5.15% | yes |
| `mid-clustered` | `corners-smooth` | 79,750 | 79,789 | 75,962 | 4.80% | 69,442 to 89,041 | 12.97% | yes |
| `mid-hubs` | `plugs` | 48,000 | 74,680 | 76,464 | 2.39% | 72,840 to 76,200 | 2.46% | yes |
| `mid-hubs` | `corners-smooth` | 54,946 | 37,090 | 35,083 | 5.41% | 35,770 to 40,385 | 8.88% | yes |
| `mid-fanout` | `plugs` | 48,000 | 293,383 | 294,084 | 0.24% | 292,356 to 296,652 | 1.11% | yes |
| `mid-fanout` | `corners-smooth` | 56,396 | 72,057 | 83,607 | 16.03% | 67,436 to 72,441 | 6.41% | yes |
| `large-clustered` | `straight` | 30,000 | 14,975,599 | 15,579,705 | 4.03% | 14,048,933 to 15,634,478 | 6.19% | yes |
| `large-clustered` | `plugs` | 719,999 | 15,471,129 | 16,364,137 | 5.77% | 14,987,499 to 16,128,338 | 4.25% | yes |

- **The error reaches 16.03%.** So a ratio that mixes an estimate with a full count can move by more than 5%. Do not read such a ratio as a difference of routers.
- **The error of one draw is not stable.** On `mid-fanout`, `corners-smooth` reads 16.03% off with the seed of the measure, and at most 6.41% off with the 5 other draws.
- **The curves read worse.** On each mid board, `corners-smooth` has a larger worst draw than `plugs`. This is a read of 4 boards, and the cause is a hypothesis: short segments put the crossings on few segments.
- **The interval holds its rate.** Over 11 rows with 40 seeds each, the interval holds the full count in 418 of 440 draws. The least row holds it in 36 of 40. The draw of the measure on `mid-fanout` with `corners-smooth` is one of the misses.
- **The committed benchmark still holds estimates.** 22 of 136 rows of `docs/research/bench/bench.json` read `quality.crossingsEstimated`, from the old limit. The next CI run of the workflow `Bench` gives full counts for 20 of them. The 2 rows of `straight` and `plugs` on `huge-clustered` stay estimates. Until then, a row of `plugs` or `corners-smooth` on a mid board compares an estimate with full counts.
- **The page marks an estimate.** The benchmark table and the playground show `≈` on the value. The percent against straight lines on the playground says `near` when either side is an estimate.
- **The verdicts read no estimate.** The largest board of `screen-v1`, `screen-v2` and `screen-v3` has 300 edges. No route set of them gets near the budget.
- **Choosers read full counts.** `portfolio`, `crops`, `fireflies`, `adam` and `search` choose by a crossing count. They read an estimate only when the board has more than 20,000,000 crossings.
- **No win across the two methods.** No text calls a win on a row that compares an estimate with a full count. A win between two estimates needs two intervals with no overlap.

### What each control buys

A control reads no route quality. So a measure that a control wins cannot call a win alone. Three routers are controls: `straight`, `one-trunk` and `perimeter`. The record `packages/core/scripts/data/control-wins/record.json` reads each measure of `routeMeasures` on 84 boards of 28 families. It reads the controls and 5 routers. A win is the best median, with no router that is not a control at that median. The test `control-wins.test.ts` holds that each win has a partner, and that the control reads worse than `corners` on that partner.

| Measure | Control that wins it, median | `corners`, median | Partner | Control, median | `corners`, median |
|---|---|---|---|---|---|
| `route.crossings` | `one-trunk` 0 | 81.5 | `route.crossings.pairs` | 120.5 | 103.5 |
| `route.crossing-angle.mean` | `one-trunk` 1, `perimeter` 1 | 0.584 | `route.crossings.pairs` | 120.5, 177.5 | 103.5 |
| `route.crossing-angle.min` | `one-trunk` 90, `perimeter` 90 | 3.445 | `route.crossings.pairs` | 120.5, 177.5 | 103.5 |
| `route.plug-spacing.min` | `one-trunk` 1, `perimeter` 1 | 0.158 | `route.overlap.peak` | 18.5, 14 | 4 |
| `route.bundle.ink-saved` | `one-trunk` 0.741 | 0.066 | `route.detour.median` | 1.411 | 1.023 |
| `route.crossings.pairs` | `straight` 84.5 | 103.5 | `route.through` | 15.5 | 0 |
| `route.detour.median` | `straight` 1 | 1.023 | `route.through` | 15.5 | 0 |
| `route.overlap.share` | `straight` 0 | 0.035 | `route.through` | 15.5 | 0 |

The record lists each win. These results are the ones to keep in mind:

- `route.crossings.pairs` needs `route.through` beside it. In sum, `straight` reads 24,837 pairs, and `corners` reads 32,433. For that count, 3,084 of the routes of `straight` go through a box.
- `perimeter` does not win `route.crossings`. Two routes on the frame cross when their ends come in turn along it. Before the rule of a shared run, the median was 0. The rule gives 63.
- The crossing angle reads its best value when a router has no crossing of ink, or only right angles. The plug spacing reads its best value with one plug on each side of a box. So these values tell nothing on a router that shares much.
- The controls `straight`, `one-trunk` and `perimeter` do not buy `route.through`. [Two walkers](#the-floor-of-routethrough) do. This measure counts routes that go through a box. Of 6,307 routes, `perimeter` reads 3,943 and `straight` reads 3,084. `perimeter` reads less than `straight` in 11 of the 28 families, and it reads 0 only on `tiny-uniform` and `arc-row`. On these boards, a straight way out of a box usually crosses another box. `corners` reads a median of 0 at a median detour of 1.023, and all of its 292 are on `packed-grid`.

### The floor of `route.through`

`route.through` makes each box smaller by 0.5. So a route that goes over the corners of the boxes reads 0, and the count alone holds no win. Two controls show this floor. `border-walk` prefers the sides of the boxes, and `border-walk-short` takes the shortest way over the corners. Both have no clearance.

A claim on `route.through` on a family needs a win over a walker on that family, on `route.clearance.tight` or on `route.length`, after correction. The whole read does not stand in for a family. A family where a walker loses neither has no through win. The records `packages/core/scripts/data/through-floor/record.json` and `packages/core/scripts/data/control-wins/record.json` hold these reads.

| Read of 75 boards | `corners` | `border-walk` | `border-walk-short` |
|---|---|---|---|
| `route.through`, sum | 292 | 0 | 0 |
| `route.clearance.tight`, median | 7.358 | 45.63 | 45.24 |
| `route.length`, sum | 2,249,123 | 2,215,736 | 2,074,782 |

| Family | `route.clearance.tight` of `corners` | Of `border-walk-short` | `route.length` of `border-walk-short` over `corners` | Read |
|---|---|---|---|---|
| `packed-grid` | 0.87 | 0.87 | 1.318 | The only family with `route.through` on `corners`, and the walker loses length to it |
| `local-mesh` | 0 | 0 | 0.907 | `corners` reads 0 through, so no through claim exists here. It prints a tie. |
| `spiral` | 0 | 0.929 | 0.318 | The walker is shorter by a factor of 3, with no clearance |
| `comb` | 0 | 0.923 | 0.481 | The same form |
| `rings` | 0 | 0.923 | 0.459 | The same form |
| `maze` | 0.067 | 0.867 | 0.406 | The same form |
| `walled-level` | 0.4 | 0.923 | 0.476 | The same form |

- **The 292 of `corners`.** All are on `packed-grid`. `corners`, `shared`, `shared-all` and `sections` read the same 292. The end boxes of each one do not touch, and the router itself marks each one with the field `through`.
- **The target on `packed-grid`.** On the new seeds 3 to 23, with 2,784 links, `seams` reads 0 through at a length of 859,220.33. `border-walk-short` reads the same length. `corners` reads 663,901.35, so the ratio is 1.2942. The seen seeds 0 to 2 read 1.3176, and they carry no claim.
- **`seams` has no through win on `packed-grid`.** A read by hand on seeds 0 and 1 gives the same bytes for `seams` and `border-walk-short` on each route, with `packages/core/scripts/_walk-equal.ts`. So on that family the real router is the control. This read is local, and only the sum of lengths comes from the record.
- **The 4 of `sections-site`.** `sections-site` reads 296, and 4 of them are off `packed-grid`: 2 on `thin-bars` and 2 on `comb`. Each step of the ladder finds no way, so the router draws a straight piece through the box. These are real faults. The item SITE-LADDER-END holds them.
- **The read of 93 boards.** The record of 2026-12-22 also has the families `nested`, `tree` and `geometric`. The routers read 246 on `packed-grid`, because more routes go around the board. The 4 of `sections-site` are gone.
- **The family `nested`.** Here a box can hold other boxes. Each walker reads 21, `corners` reads 0, and `shared` reads 25. So the floor of 0 does not apply to this family.
- **A long way in narrow rooms.** On `maze`, `comb`, `spiral`, `rings` and `walled-level`, a walk with no clearance reads 0.32 to 0.54 of the length of `corners`. So the length of `corners` on these families is partly the price of its clearance. The item MAZE-WAYS reads the ways on `maze`.

### The joint win

A control wins almost each measure alone, so a win on one measure tells nothing. A joint win reads a set of measures together. A router has a joint win when these three conditions hold:

1. No control dominates it. A control dominates a router when the router beats it on no measure, and it beats the router on one or more.
2. It beats one or more controls on each measure of the set.
3. No control ties it on each measure. A copy of a control beats the other controls, but it earned nothing.

The set has six measures: `route.through`, `route.crossings.pairs`, `route.detour.q95`, `route.overlap.peak`, `route.clearance.tight` and `route.length`. The function `jointClaim` of rigor-bench gives the verdict, with a correction over all tests. The record `packages/core/scripts/data/joint-win/record.json` holds each value. It reads 6 routers and 5 controls on 25 families, on the seeds 3 to 23. The seeds 0 to 2 helped to choose the set, so they carry no claim.

| Router | Whole read, 525 boards | Families with a joint win, of 25 |
|---|---|---|
| `corners` | Wins | 14 |
| `shared` | Wins | 14 |
| `shared-all` | Wins | 11 |
| `seams` | Wins | 13 |
| `sections` | No win: it beats no control on `route.crossings.pairs` | 9 |
| `sections-site` | No win: it beats no control on `route.crossings.pairs` | 5 |

- **Eleven families have no joint win at all.** They are `tiny-uniform`, `hub-chain`, `local-mesh`, `bipartite`, `bottleneck`, `maze`, `channel`, `comb`, `spiral`, `rings` and `walled-level`. A win on the whole read tells nothing about these families.
- **`local-mesh` is the one family where controls dominate each router.** The controls are `straight`, `border-walk` and `border-walk-short`. The links there join near boxes, so the straight line is a good route.
- **On `channel`, the same three controls dominate `sections`.**
- **The pair count is the usual cause.** On ten of the eleven families, most routers beat no control on `route.crossings.pairs`. In the narrow rooms, the routers also lose on detour and length to the walkers, which keep no clearance.
- **`seams` ties both walkers on `packed-grid`.** The verdict `survives` alone counts that family as a win, so the record lists it apart.
- **The set without `route.through` gives the same verdicts on the whole read.** The forecast was that `straight` dominates a real router there. It does not.
- **On the 75 boards of the seeds 0 to 2, three routers win: `corners`, `shared` and `seams`.** No control dominates a router there. The other three beat no control on `route.crossings.pairs`. These boards helped to choose the set, so this read is no claim. Three boards for each family are too few for a verdict on a family.

The study wrote its forecasts on 2026-11-05. The first read of the 525 boards was on 2026-12-22. The record holds each forecast and its answer:

| Forecast | Answer |
|---|---|
| `corners` survives on the whole read. | Yes |
| `shared-all` survives on the whole read. | Yes |
| `sections-site` fails on the whole read, with `route.crossings.pairs` as a cause. | Yes |
| No control dominates a real router on the whole read. | Yes |
| `straight` dominates a real router without `route.through`. | No |
| One or more families have no joint win. | Yes, 11 of 25 |
| `corners` has a joint win on less than half of the families. | No, on 14 of 25 |

The test `joint-win.test.ts` routes a part of the boards again, and it calculates each verdict from the stored values.

### The exact forms of MEAS3A

Since MEAS3A, the screen computes ten more measures. Some formulas below leave a choice open, so the screen uses the forms of this list. The code is in [`measures/lanes.ts`](../../packages/core/src/bench/measures/lanes.ts) and [`measures/levels.ts`](../../packages/core/src/bench/measures/levels.ts).

- R12: The legs are the drawn segments of `S`, each one time, with the set of edges that use it. Two legs count only when their sets of edges are different.
- R12: The limit `s_min` is the lane width, 4 units. The value adds the length of the near parts of each leg, without overlap, and divides it by `ink(S)`.
- R14: A leg counts when it is within 1° of an axis. A result without length gives 1.
- B5: The screen opens the lanes at the width 4. Along the route of `e`, it reads the side of each other edge `f` on each shared segment of both edges.
- B5: The side follows the direction of the route of `e`. A pair counts one time when the side changes between two consecutive shared segments of both edges.
- B5b: `breaks` reads each pair of lanes on each shared segment against the relation `bundle` of the lane order. A pair that breaks on two segments counts one time.
- B5b: `crossings` reads each common way of two routes as a list of sides. The list has the side before the way, the lane order on each shared segment, and the side after the way. Each change of the side is one crossing.
- B5b: Two routes that change sides cross one time in each lane order. Thus `crossings` has a part that no lane order removes. A comparison of two lane orders uses `crossings`, because `breaks` depends on the end that `bundle` selects.
- B7: The cells are a grid of side `u` from the origin, with `u` from `boardUnit`. The straight line of an edge joins the first and the last point of its route. An empty result gives 1.
- B8: The shared segments are the runs and the trunks of the bundles with two edges or more. In the screen, fewer runs is better, and a higher median and max are better. A result without a shared segment has no `runs`, because a count of 0 wins against each bundle.
- B9: The screen opens the lanes at the width 4. `frechet` is the discrete Fréchet distance. The screen gives the median and the max over the edges with a shared segment.
- M1: The screen does not open gaps. It divides the bounding box of the boxes and the open lanes at the width 4 by the bounding box of the boxes.
- M4: The screen counts the open lanes of the result at the width 4 that go through a box. The suite counts the lanes of `sections` after `openGaps`.
- Z2: The screen gives the count of the hard rule `link-ends` as a value. It is inactive: each correct output has 0, so no guard reads it.
- Z9: The screen reads only the levels with an item of two nodes or more. The edges of a link are the edges between its two items, in either direction.
- Z9: The screen samples each polyline at points `max(u / 4, L / 64)` apart and keeps the points outside both items. A link without such points on both sides does not count.

### The exact forms of SCREEN-MEASURES

SCREEN-MEASURES adds 11 measures to the screen: C4, C8, G4, G5, G7, H3, M2, M3, M5, Z1 and Z5. The code is in [`measures/`](../../packages/core/src/bench/measures/), and [`screen/measures.ts`](../../packages/core/src/bench/screen/measures.ts) gives the definition of each key.

- C4: Each inner sample gets the signed curvature `κ = φ / l` of C3. The sum is `L^3 · Σ (κ_(i+1) - κ_i)^2 / d_i` over the inner samples. The step `curve` gives `C4.median` and `C4.q95`.
- C8: The samples of the curve and the polyline of the route get points `u / 4` apart, or `L / 400` for a long route. The value is the discrete Fréchet distance over `u`. The step `curve` gives `C8.median` and `C8.max`.
- G4: The far view is the first level with 2 items or more. Only an item with 2 nodes or more counts, and a fill above 1 counts as 1.
- G5: The screen counts the overlaps on each level and adds the counts.
- G7: The far view gives the groups. A node alone in its group gets 0. Above 2000 nodes, two seeded samples of 2000 nodes give an estimate.
- Z1: The screen gives the count of the hard rule `counts-sum` as a value, as Z2 does. It is inactive too.
- Z5: The levels sort by depth, and a level without items does not count. The screen gives `Z5.max` and `Z5.spread`, the population standard deviation of `log(lr_d)`.
- H3: The screen reads the routes, not the edges, because the router keeps the symmetry of the boxes or loses it. The maps are the two mirrors on the axes and the half turn about the center of the boxes.
- H3: A route maps when the map sends its ends to the centers of two nodes. An edge of those nodes must have a route with the same corners. The tolerance is `u / 4`.
- M2, M3 and M5: Only the step `whole` gives them. They compare the board of the output of the strategy with the input board. A whole strategy without a room strategy gives 0.
- M5: The pairs are each box and its 4 nearest boxes on the input board.
- M2: The records use M2 in two ways. `RULE-016` uses it for the order of the edges at a station. Five records use the order of the boxes, as this file does. The screen uses the order of the boxes.

### The exact forms of the research measures

The screen has the measures that the research notes ask for: W1, W4 to W7, P1 to P4 and C11. It also adds a second form of M1 and M4. The code is in [`network.ts`](../../packages/core/src/bench/measures/network.ts), [`zoom.ts`](../../packages/core/src/bench/measures/zoom.ts), [`lanes.ts`](../../packages/core/src/bench/measures/lanes.ts) and [`curves.ts`](../../packages/core/src/bench/measures/curves.ts).

- W1: `W1.ratio = ink(S) / floor`. A disc grows around each end while a pair is not joined, and discs that touch become one component. The floor is the sum of the growth. It is the dual of the [Agrawal, Klein and Ravi](https://doi.org/10.1137/S0097539792236237) method, so no drawing has less ink.
- W1: The floor does not know the boxes, so a ratio of 1 is not always possible. Above 512 distinct ends, the measure has no value.
- W4: `W4.median` and `W4.q95` read the tracing load of `tracingLoads` with its default weights. A crossing with a small angle costs more than a right angle.
- W5: The cells have the side `4u` from the origin. The value is the 0.95 quantile of the ink in a cell, divided by the same quantile for the straight lines. Only cells with ink count.
- W6: Each leg between the plug stubs must go toward the target on both axes, with a tolerance of 0.5 units.
- W7: The smallest scale of a level is the first scale at which `pickLevel` shows it. A lane has the width 4. A link counts as thin when its lanes are narrower than one pixel there.
- W7: The first level has no smallest scale, and the last level shows the routes, so the two do not count.
- P1: Each shared segment has a square badge with a side of 16 at half of its length.
- P2: `P2.loops = pieces - junctions + parts` of the network of the shared segments. `P2.tolerance` is the share of the length on no bridge.
- P2 is good or bad only in context: a loop costs ink, and it gives a second way.
- P3: The distinct coordinates of the axis-parallel legs, divided by the count of the legs. Two coordinates nearer than 0.5 units are one.
- P4: The mean of `log(links ratio) / log(items ratio)` over each two levels in sequence, for the links of two edges or more. It ties the count of the highways to the zoom.
- C11: The local extrema of the curvature `κ` of C4, and its changes of sign. A change below 10% of the largest `κ` does not count. The step `curve` gives `C11.mean` and `C11.max`.
- M1: `M1.openGaps` opens each gap with `openGaps` to a gutter of 8 and a width of 4 for each route along it. The value is the area of the opened board over the area of the board.
- M4: `M4.laneOnly` counts the edges whose lane goes through a box although their route does not.
- W2 has no key. B10 gives the gap of the ink to the exact answer, and no other measure has an exact answer.
- The note WILD-038 names a braid lower bound for the crossings, but it gives no exact form. No measure has it.

## Routes

The evidence for routes is strong. [Purchase 1997][purchase97] found that the number of crossings has the largest effect on the understanding of a drawing. Bends and symmetry had a smaller effect. [Ware 2002][ware02] found that the path length has the largest effect on a path task, before the continuity of the path and the crossings. [Huang 2014][huang14] found that a crossing at a large angle costs less than a crossing at a small angle. [Wybrow 2009][wybrow09] routes for length and bends first, then moves the parallel legs apart.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| R1 | Crossings | Few crossings | `c = count(X)`, and `c / m` for each edge | count, `↓` | `n log n` plus the crossings, sampled only above 20,000,000 crossings, with an interval | score | yes, `crossings`, and `R1.perEdge` of the suite | [Purchase 1997][purchase97], [Purchase 2002][purchase02] |
| R1 pairs | Pairs that cross | Routes that do not cross each other | `p = Σ over pairs of routes (crossings of the two routes)`, with a crossing at a shared vertex and on a shared stretch that the two routes leave on opposite sides | count, `↓` | `n log n` on the distinct segments, sampled above 20,000,000 walks of shared stretches | score | yes, `route.crossings.pairs` of the screen | Own (ROUTE-PAIRS) |
| R2 | Crossing angle | Crossings near a right angle | `ca = mean_x(θ_x) / 90` and `ca_min = min_x(θ_x)` | 0..1 and degrees, `↑` | `n log n`, the same pass as R1 | score | yes, `R2.angle` and `R2.min` of the suite | [Huang 2014][huang14], [Huang 2008][huang08], [Dunne 2009][dunne09] |
| R3 | Bends | Few real turns | `b(r) = count(i : abs(φ_i) > 1°)`, mean over routes | count for each route, `↓` | `linear` | score | part, `bends` counts each vertex | [Purchase 1997][purchase97], [Wybrow 2009][wybrow09] |
| R4 | Total turn | Paths that go straight on | `T(r) = Σ_i abs(φ_i) / π`, and `max_i abs(φ_i)` | half turns for each route, `↓` | `linear` | score | yes, `R4.turn` and `R4.max` of the suite | [Ware 2002][ware02] |
| R5 | Detour spread | Short routes, with no bad tail | `δ(e) = L(r_e) / span(e)`. Report `q_0.5(δ)`, `q_0.95(δ)` and the mean. | ratio `≥ 1`, `↓` | `linear` | score | yes, `R5.median`, `R5.q95` and `R5.mean` of the suite | [Ware 2002][ware02], [Wybrow 2009][wybrow09] |
| R5.length | Route length | Short routes | `Σ_e L(r_e)`. A stretch that several routes share counts for each of them, so sharing earns nothing on this measure. | units, `↓` | `linear` | score | yes, `R5.length` of the suite | |
| R6 | Worst detour | No very long route | `max_e δ(e)` | ratio `≥ 1`, `↓` | `linear` | score | yes, `worstDetour` | Own (QFIX), [Ware 2002][ware02] |
| R7 | Out and back | Routes that go toward their target | `count(e : backtrackOf(r_e) > max(40, 0.25 span(e))) / m` | share 0..1, `↓` | `linear` | fault | yes, `backtrack` | Own (QFIX, ER3b) |
| R8 | Clearance | Space between a route and the other boxes | `cl(r) = min(40, min_v dist(r, box(v)))` for each node `v` that is not an end. Report the mean of `cl / u`, and `tight = share(cl < 4)`. | units, `↑`, and share, `↓` | `n log n` | score | yes, `clearance` and `tight` | [Wybrow 2009][wybrow09], [Marriott 2014][marriott14] |
| R9 | Through | No route through a box | `count(e : r_e cuts the inside of a box that is not an end)` | count, `↓` | `n log n` | rule for routes, fault for level links | yes, `through` and `no-pass-through` | [Dunne 2009][dunne09] (edge tunnels) |
| R10 | Plug angle | Routes that leave along the normal of the side | `mean(angle(p_1 - p_0, normal))` at each end | degrees 0..180, `↓` | `linear` | score | yes, `plugAngle` | Own (H1) |
| R11 | Plug spacing | Plugs that are far apart on each side | For a side with `k` plugs, `ps = min gap / (side / (k + 1))`. Report `min` and `q_0.05` over the sides. | 0..1, `↑`. A value of 1 is even spacing. | `n log n`, a sort for each side | score | yes, `R11.min` and `R11.q05` of the suite | [Formann 1993][formann93], [Dunne 2009][dunne09] |
| R12 | Lane separation | Parallel legs of two edges with space between them | For the legs of two edges within 5° of parallel, with an overlap of their projections: `ns = Σ overlap(dist < s_min) / ink(S)` | share 0..1, `↓` | `n log n` | score | yes, `R12.share` of the screen | [Wybrow 2009][wybrow09] (nudge), [Pupyrev 2016][pupyrev16] |
| R13 | Outside | Routes in the bounding box of the board | `count(e : a point of r_e is more than 24 units outside the bounding box)` | count, `↓` | `linear` | fault | yes, `outside` | Own (QFIX, ER3c) |
| R14 | Orthogonality | Legs parallel to the axes, for an orthogonal style | `orth = Σ L(legs within 1° of an axis) / Σ_e L(r_e)` | 0..1, `↑` for the orthogonal style | `linear` | score | yes, `R14.share` of the screen | [Purchase 2002][purchase02], [Kieffer 2016][kieffer16] |
| R15 | Inflections | Turns in one direction | `count(i : sign(φ_i) ≠ sign(φ_(i-1)))` for each route | count, `↓` | `linear` | score | yes, `inflections` | Own (H1), [Levien 2009][levien09] |
| R16 | Lane balance | Even gaps between parallel routes, also when each gap is wide | For each leg, the nearest leg of other edges at each side within 5° of parallel and 8 lane widths, with the overlap `w` and the gap `g`: `cv = sd_w(g) / mean_w(g)`, and `low` is the share of `w` with `g < median_w(g) / 2` | `cv` no unit and share 0..1, `↓` | `n log n` | score | yes, `R16.cv`, `R16.low` and `R16.gap` (the median gap, `route.balance.gap`) of the screen | [Wybrow 2009][wybrow09] (nudge), [Pupyrev 2016][pupyrev16] |
| R17 | Routes with no graph | Each route has a way to use | The routes with two points whose facing plugs have no way through the corner graph (`noGraphRoutes`) | count, `↓` | `extra run` | score | yes, `route.no-graph` of the screen | Own (PASS-GRID) |
| R18 | Row room | Room on the wall for the row of each port | For the plugs of each wall with `rowHeight` `h_i`, centered on the plug: `fit = count(row in its wall, with no overlap of a row or a plug) / count(rows)`, and `gap = min (a_(i+1) - a_i) / mean(h_i, h_(i+1))`. For two plugs on the two walls of a corner: `corner = count(max(dx, dy) < mean(h_i, h_j))` | `fit` 0..1, `↑`, `gap` no unit, `↑`, `corner` a count, `↓` | `n log n` | score | yes, `R18.fit`, `R18.gap` and `R18.corner` of the screen, only on a board with rows | Own (PLUG-ROW-GAP) |

### Notes on the routes

- R2 needs no extra pass. The pass of R1 finds each crossing, and the angle of the two segments is one more step.
- R11 is the angular resolution of a box. On a box, the routes of one side leave along the same normal, so the angle between them is 0. The space between their plugs takes the place of the angle.
- [Purchase 1997][purchase97] found no significant effect of the angular resolution or of the orthogonality. Thus R11 and R14 get low weights, but MEAS1 still reports them.
- R14 is a style, not a quality. A host app with an orthogonal style sets a high weight. A host app with curves sets a weight of 0.
- R12 counts the parallel ink that is too near. R16 counts uneven gaps, also when each gap is wide. On `screen-v3`, their Spearman correlation is 0.64, so they are not independent. `R16.low` against R12 is 0.22.
- R18 has no value on a board without `rowHeight`. So the corpus of today has no R18, and no gate reads it.

## Bundles

A bundle saves ink and shows the structure of the flow. It also hides the path of each edge. [Holten 2006][holten06] bundles along a hierarchy, and [Holten 2009][holten09] bundles by forces. [Gansner 2011][gansner11] bundles to minimize the ink, with a limit on the turn. [Nguyen 2017][nguyen17] and [Wallinger 2022][wallinger22] measure the false paths that a bundle shows. [Lhuillier 2017][lhuillier17] surveys the methods and their measures.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| B1 | Ink saved | Less ink for the same edges | `inkSaved = 1 - ink(S) / Σ_e L(r_e)` | 0..1, `↑` | `n log n`, a hash of the segments | score | yes, `B1.inkSaved` of the suite | [Gansner 2011][gansner11], [Lhuillier 2017][lhuillier17] |
| B2 | Bundled share | Edges that share their ways | `count(e : e is in a run or a bundle) / m` | 0..1, `↑` in context | `linear` | score | yes, `B2.share` of the screen | [Holten 2006][holten06] |
| B3 | Bundle stretch | Bundles that add little length | `st(e) = L(r_e) / L(r*_e)`, with `r*_e` the route of `corners`. Report `q_0.5` and `q_0.95`. | ratio, `↓` | `extra run` | score | yes, `B3.median` and `B3.q95` of the screen. MEAS2 adds `B3.max`, the largest stretch | [Pupyrev 2016][pupyrev16], [Wallinger 2022][wallinger22] |
| B4 | Ambiguity | No false neighbours | `N(v)` is the set of nodes whose routes share a segment with a route of `v`. `amb = Σ_v count(w in N(v) : no edge v-w) / Σ_v count(N(v))` | 0..1, `↓` | `quadratic`, sampled | score | yes, `B4.ambiguity` of the suite, sampled above 1000 nodes | [Wallinger 2022][wallinger22], [Nguyen 2017][nguyen17] |
| B4 | Reach of a false neighbour | No false neighbours | `reach = (Σ_v count(w in N(v) : no edge v-w) / count(v)) / n`, with `N(v)` as in the row above | 0..1, `↓` | `quadratic`, sampled | score | yes, `B4.reach` of the suite, sampled above 1000 nodes | this project |
| B5 | Lane crossings | Lanes that keep their order | `lc = count of pairs (e, f) whose lane order flips from one shared segment to the next` | count, `↓` | `n log n` | score | yes, `B5.crossings` of the screen. ROOM-C counts the lanes of the far view | [Pupyrev 2016][pupyrev16] |
| B5b | Lanes against their ends | Lanes that leave a run on their own side | `breaks = count of pairs (e, f) whose lane order is against the side where their routes part`. `crossings = Σ changes of the side along each common way, with its two ends` | counts, `↓` | `quadratic` in the lanes of each shared segment | score | yes, `B5b.breaks` and `B5b.crossings` of the screen. A verdict on a lane order uses `B5b.crossings` | this project |
| B6 | Merge angle | Smooth merges and splits | `ma = max angle of the turn of a lane where it joins or leaves a run` | degrees, `↓` | `linear` | score | yes, `B6.max` of the screen | [Gansner 2011][gansner11] (a limit of 40° on the turn) |
| B7 | Occupied area | Less clutter | `moa = cells that S touches / cells that the straight lines touch`, with cells of side `u` | ratio, `↓` | `n log n` | score | yes, `B7.ratio` of the screen | [Saga 2016][saga16] |
| B8 | Run profile | Bundles of a useful size | `runs`, `q_0.5` and `max` of the edges of each run | counts, in context | `linear` | score | yes, `B8.runs`, `B8.median` and `B8.max` of the screen | [Holten 2006][holten06], [Lhuillier 2017][lhuillier17] |
| B9 | Lane fidelity | Open lanes near their routes | `lf(e) = frechet(lane(e), r_e) / (laneWidth · k / 2)`, with `k` the edges of the widest shared segment of `e` | ratio, `≤ 1` is correct, `↓` | `quadratic` for each route, `linear` in `m` for short routes | score | yes, `B9.median` and `B9.max` of the screen | [Nguyen 2017][nguyen17], [Eiter 1994][eiter94] |
| B10 | Gap closed | Ink saved near the optimum | `gc = (B1(s) - B1(b)) / (B1* - B1(b))`. `b` is the baseline, and `B1*` is the optimum at the smallest cap at or above the largest stretch of `s`. | share of the gap, `↑`. 0 is the baseline, and 1 is the optimum | an exact solve for each input, kept in a file | score | yes, `gap` of the screen on `exact-v1`, with `gap.cap` and the views `gap.collection` and `gap.all` | [Magnanti and Wong 1984][magnanti84] |
| B11 | Route overlap | Routes that a reader can follow | `share`: length on a line with two routes or more, over all length. `peak`: the most routes on one piece of a line. | 0..1 and count, `↓` | `n log n` | score | yes, `B11.share` and `B11.peak` of the suite | [Holten 2006][holten06] |
| B12 | False joins | Lines that join only the edges of one group | `K(p)` is the set of the group keys of the edges with a leg through `p`, or with a leg within 5° of parallel and nearer than `s_min` whose projection covers `p`. `fj = length(p in S : count(K(p)) ≥ 2) / ink(S)` | share 0..1, `↓` | `n log n` | score | no, only the function `falseJoins`, which also gives the share of each edge | Own (JOIN-MEASURES) |
| B13 | Bundle purity | Bundles that do not mix the groups | `pur = Σ_g L(g) * max_k n_k(g) / n(g) / Σ_g L(g)` over the shared segments `g` with two edges or more with a group. `n_k(g)` is the number of the edges of the group `k` on `g`. An edge without a group does not count. | 0..1, `↑`. 1 is no mix, and no shared segment also gives 1 | linear | score | yes, `B13.purity` of the screen | Own |

### The read of `route.bundle.ambiguity`

The first report read `route.bundle.ambiguity` at 0.987 to 0.992 on 10 pairs of one input. That input has 1000 nodes, 4 edges for each node and two tight packs. The hypothesis was that the share stays near 1 at this size, whatever the router or the key. The record `packages/core/scripts/data/ambiguity-read/record.json` tests it on 9 boards, with the 3 values of the key on 2 of them.

**The rule of the read did not fire.** The rule calls a board flat when the 5 real routers (`corners`, `trunks`, `shared`, `shared-all`, `sections`) have a range under 0.05 at 1000 nodes. No board has it. The hypothesis is a miss, and the measure stays.

**The share does hide a change at its top.** The share is `false / (false + true)`. A node has few true neighbours, so each new false neighbour moves the share less. The row `route.bundle.reach` divides the false neighbours of a node by the count of the nodes, so it keeps its size.

| Board, 1000 nodes | Share, 5 routers | Range | Share, `shared`, `shared-all`, `sections` | Reach, the same 3 routers |
|---|---|---|---|---|
| `mid-uniform` | 0.8132 to 0.9874 | 0.1742 | 0.9737, 0.9874, 0.9702 | 0.1484, 0.3146, 0.1302 |
| `mid-hubs` | 0.8068 to 0.9848 | 0.1780 | 0.9692, 0.9848, 0.9643 | 0.1257, 0.2593, 0.1080 |
| `mid-fanout` | 0.9140 to 0.9915 | 0.0774 | 0.9787, 0.9915, 0.9819 | 0.1836, 0.4655, 0.2168 |
| `dense-hubs` | 0.8834 to 0.9863 | 0.1029 | 0.9798, 0.9863, 0.9755 | 0.3879, 0.5755, 0.3189 |
| `dense-clustered` | 0.9344 to 0.9888 | 0.0544 | 0.9818, 0.9888, 0.9807 | 0.4326, 0.7054, 0.4055 |

The key shows the same fault. On `mid-clustered`, `shared` with a random key reaches 0.2821 of the board, and `shared` with a cluster key reaches 0.1394. That is 2 times, and the share reads 0.9792 and 0.9587, a difference of 0.0205. With no key, `shared` reads 0.8801 and 0.0441. These are the values of `corners`, and that tie has a known cause.

**A control wins both values.** `straight` shares no segment, so it reads 0 on the share and on the reach. Neither value calls a win alone. The partner of `straight` on both values is `route.through`. `one-trunk` reads the highest values on each board, with reach 0.6183 to 0.9152 at 1000 nodes.

**Limits.** The record has no tight pack, so it does not repeat 0.987 to 0.992, and it does not say what those packs read. The 2 dense boards joined after the first read of the record, because they are nearer to that input. The key `cluster` is a grid over the corners of the boxes, by target. No value here is an estimate: the sample starts above 1000 nodes. Neither value reads if a group has a meaning.

### Notes on the bundles

- B1 and B3 pull in opposite directions. A Pareto front of B1 against B3 shows each router at its best trade.
- B4 here uses one step: two nodes are neighbours when their routes share a segment. [Wallinger 2022][wallinger22] also follows paths of two steps and more. MEAS1 starts with one step, because it is the cheapest.
- `laneRoutes` and `runKey` let a reader open each bundle. Thus a bundle of this library can hide a path only while it is closed. B4 measures the closed view.
- B10 needs a known optimum, so only the set `exact-v1` gives it. [`GAP.md`](GAP.md) ranks the strategies by B10.
- B12 reads the group key of each edge from a rule, as the routers do. An edge without a key is a group alone.
- B12 is not R12 with a filter. R12 counts two near legs of one group, and B12 does not.
- B12 counts a leg that edges of two groups share. R12 does not see that leg, because it is one leg.
- B12 reads the distance at each point of a leg. Thus two legs at a small angle count only where they are nearer than `s_min`.
- No suite and no screen reads B12, so no gate holds it.

## Curves

A curve must stay near its route, keep clear of the boxes and look smooth. G0 continuity joins the pieces. G1 continuity also joins their tangents, and G2 continuity also joins their curvatures.

[Horn 1983][horn83] gives the curve of least bending energy. [Moreton 1993][moreton93] argues that the variation of the curvature is a better measure of fairness. [Levien 2009][levien09] compares these measures and shows that the Euler spiral (clothoid) has good properties for each. [Hobby 1986][hobby86] gives smooth curves from the directions at the points. [Yuksel 2011][yuksel11] proves that only the centripetal Catmull-Rom spline has no cusp and no loop in a piece.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| C1 | G1 defect | Tangents that agree at each joint | `g1 = max_j angle(T_j^-, T_j^+)` at each joint `j` of two segments | degrees, `↓`. G1 when `g1 ≤ 0.5°`. | `linear` | rule candidate | yes, `C1.max` and `C1.share` of the suite, and the count `curve-g1` | [Levien 2009][levien09], [Hobby 1986][hobby86] |
| C2 | G2 defect | Curvature with no jump | `g2 = max_j abs(κ_j^- - κ_j^+) · u` | no unit, `↓` | `linear` | score | yes, `C2.median` and `C2.max` of the suite | [Levien 2009][levien09], [Moreton 1993][moreton93] |
| C3 | Bending energy | Curves that bend little | `E = L · ∫ κ(s)^2 ds` | no unit, `↓`. A full circle gives `4π^2`. | `linear` on the samples | score | yes, `C3.median` and `C3.q95` of the suite | [Horn 1983][horn83], [Levien 2009][levien09] |
| C4 | Curvature variation | Even change of the curvature | `V = L^3 · ∫ (dκ/ds)^2 ds` | no unit, `↓`. A circle gives 0. | `linear` on the samples | score | yes, `C4.median` and `C4.q95` of the screen | [Moreton 1993][moreton93] |
| C5 | Smallest radius | No tight kink | `rmin = 1 / max_s κ(s)`. Report `rmin / radius` and `rmin / u`. | ratio, `↑` | `linear` | score | no | [Gansner 2011][gansner11] (a limit on the curvature) |
| C6 | Length ratio | Curves that stay short | `Σ L(curve) / Σ L(polyline)` | ratio near 1, `↓` | `linear` | score | yes, `length`, and `C6.length` of the suite | Own (CURVE) |
| C7 | Curve clearance | Curves clear of the boxes | R8 on the output of `sampleCurve`, and `count(curves through a box that the polyline avoids)` | units, `↑`, and count, `↓` | `n log n` | rule candidate for the count | part, `clamped`, and the count `curve-clear` of the suite | Own (CURVE), [Wybrow 2009][wybrow09] |
| C8 | Deviation | Curves near their routes | `dev(e) = frechet(sampleCurve(c_e), r_e) / u`. Report `q_0.5` and `max`. | no unit, `↓` | `quadratic` for each route | score | yes, `C8.median` and `C8.max` of the screen | [Eiter 1994][eiter94], [Yuksel 2011][yuksel11] |
| C9 | Loops and cusps | Curves with no loop | `count(curves that cross themselves, or have a point of zero speed, where the polyline does not cross itself)` | count, `↓` | `n log n` for each curve | rule candidate | yes, the count `curve-simple` of the suite | [Yuksel 2011][yuksel11] |
| C10 | End tangent | Curves that leave and enter along the plug normal | `angle(T(0), normal)` and `angle(-T(L), normal)` | degrees, `↓` | `linear` | rule candidate for `spline` with normals | yes, the count `curve-ends` of the suite | Own (CURVE), [Hobby 1986][hobby86] |
| C11 | Curvature extrema | Few changes in the bend | `count(local extrema of κ) + count(sign changes of κ)` for each curve | count, `↓` | `linear` | score | no | [Levien 2009][levien09], [Moreton 1993][moreton93] |
| C12 | Run agreement | One line where routes share a run | For a place `x` of a shared run, `gap(x)` is the largest distance between the points of the curves of two routes of the run nearest to `x`. `share = length(x : gap(x) > apart) / length(x)`, and `max = max_x gap(x)` | share 0..1, `↓`, and units, `↓` | `n log n` | score | no, only the function `curveAgreement` | Own (JOIN-MEASURES) |

### Notes on the curves

- MEAS1 measures C2 to C5 on the samples of `sampleCurve`, from the turn of each pair of sample legs. A tolerance of 0.25 units gives a stable estimate.
- C3 and C4 multiply by powers of the length `L`. Thus the value of a curve does not change when the board changes its scale.
- The type `rounded` uses quadratic pieces, and the type `arc` uses circular arcs. Both are G1 but not G2, because the curvature jumps at the ends of each arc. A clothoid corner of CURV2 is G2. C2 shows the difference.
- A shared run of C12 is a sequence of equal points of two routes or more, in the same direction or in the opposite direction. A run ends where its set of routes changes.
- C12 gives the count of the runs. With a count of 0, the routes share no run, and the share of 0 is not a pass.
- An example has two routes that come from two sides onto a run of 200 units. It uses the defaults: `apart` is 1 unit, and the tolerance of the samples is 0.25.
- In the example, `straight` gives a gap of 0. `spline` gives a largest gap of 11.3 units, and it is apart on 43% of the run.
- In the example, `smooth` has a gap only at the corner where the routes part: 2.3 units, on 0.9% of the run. `rounded` with a radius of 18 has 6.4 units there, on 6.3%.
- The two round corners of a fork are on the two sides of the run. The option `ends` of C12 keeps the ends of each run out of the read.

## Groups

A group of the far view stands for its nodes. A good group holds many edges inside it, has few edges to other groups and has a compact shape on the board. The modularity of [Newman 2004][newman04] and the conductance of [Kannan 2004][kannan04] measure the edges. The silhouette of [Rousseeuw 1987][rousseeuw87] measures the positions. The cost of [Dasgupta 2016][dasgupta16] measures a whole tree of groups. [von Luxburg 2010][luxburg10] measures the stability of a grouping. The adjusted Rand index of [Hubert 1985][hubert85] compares two groupings.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| G1 | Modularity | Many edges inside the groups | `Q = Σ_c (e_c / m - (d_c / (2m))^2)`, with `e_c` the edges inside `c` and `d_c` the sum of the degrees in `c` | -0.5..1, `↑` | `linear` | score | yes, `G1.modularity` of the suite, on the far level | [Newman 2004][newman04] |
| G2 | Cut share | Few edges between the groups | `cut_d = Σ counts of the links of level d / m` | 0..1, `↓` | `linear` | score | yes, `G2.cut` of the suite, on the far level | [Kannan 2004][kannan04] |
| G3 | Conductance | No group that leaks | `φ(c) = cut(c) / min(vol(c), vol(V) - vol(c))`, with `vol` the sum of the degrees. Report `max` and `q_0.5`. | 0..1, `↓` | `linear` | score | no | [Kannan 2004][kannan04] |
| G4 | Fill | Compact groups | `fill(c) = Σ_(v in c) area(box(v)) / area(box(c))` | 0..1, `↑` | `linear` | score | yes, `G4.fill` of the screen | Own (ER3), [Elmqvist 2010][elmqvist10] |
| G5 | Overlaps | Groups that do not cover each other | `count(pairs of items whose boxes overlap by more than TOLERANCE)` | count, `↓` | `n log n` | fault | yes, `overlaps`, and `G5.overlaps` of the screen | [Misue 1995][misue95] |
| G6 | Balance | Groups of similar size | `bal = H(s) / log(k)`, with `s` the shares of the nodes of the `k` groups and `H` the entropy | 0..1, `↑` | `linear` | score | no | [Dasgupta 2016][dasgupta16] |
| G7 | Silhouette | Groups that are near on the board | `s(v) = (b_v - a_v) / max(a_v, b_v)`, with `a_v` the mean distance to the centers of its group and `b_v` the smallest mean distance to another group | -1..1, `↑` | `quadratic`, sampled | score | yes, `G7.silhouette` of the screen | [Rousseeuw 1987][rousseeuw87] |
| G8 | Tree cost | Edges that close low in the tree | `D = Σ_((u,v) in E) leaves(lca(u, v)) / (m n)` | 0..1, `↓` | `linear` times the depth | score | yes, `G8.treeCost` of the suite | [Dasgupta 2016][dasgupta16] |
| G9 | Group stability | The same groups after a small change | `ARI(groups(G), groups(G'))`, with `G'` the graph after one node moves by `u`, or after one edge is added or removed | -1..1, `↑`. A value of 1 is the same grouping. | `extra run`, then `linear` | score | yes, `G9.ari` of the suite, after `changeGraph` | [Hubert 1985][hubert85], [von Luxburg 2010][luxburg10] |

### Notes on the groups

- G8 fits the router `sections` well. An edge goes up to the lowest common section of its ends, so `leaves(lca(u, v))` is the size of the section that its route crosses. A low `D` means short ways through the hubs.
- G1 and G3 read the edges only. G4 and G7 read the positions only. The rule `quadtree` scores well on G4 and G7. The rule `keys` scores well on G1 when the keys follow the edges. GRP-R compares mixed rules on both sides.

## Zoom levels

A zoom level shows a group as one item, and the edges between two items as one link with a count. A reader keeps a mental map from level to level. [Misue 1995][misue95] names the parts of the mental map: the orthogonal order, the proximity and the topology. [Bridgeman 2000][bridgeman00] gives distance and order measures between two drawings. [Archambault 2011][archambault11] found that the mental map had little effect on the errors and the times in their tasks. Thus the order of the items matters more than an exact position.

[Nachmanson 2015][nachmanson15] keeps the number of shown items under a limit at each zoom. [Mondal 2018][mondal18] keeps the change of that number small from level to level. [Elmqvist 2010][elmqvist10] gives the rules of a hierarchy of aggregates. [Perlin 1993][perlin93] shows more detail at a closer zoom.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| Z1 | Counts sum | Links that stand for each edge | The items hold each node one time, and `Σ counts = edges between items` | violations, `↓` | `linear` | rule | yes, `counts-sum`, and `Z1.countsSum` of the screen | Own (H3) |
| Z2 | Link ends | Links that touch their items | Each link starts and ends on the boundary of its items | violations, `↓` | `linear` | rule | yes, `link-ends`, and `Z2.linkEnds` of the screen | Own (ER2) |
| Z3 | Level link faults | Level links with no fault | R6, R7, R9 and R13 on the links of each level | counts and ratio, `↓` | `n log n` | fault | yes, the level columns | Own (ER3a, ER3b, ER3c) |
| Z4 | Item budget | Few shown elements at each level | `eb = max_d (items_d + links_d) / B`, with `B` the budget of the host | ratio, `≤ 1` is correct, `↓` | `linear` | score | part, `farItems` and `levels` | [Nachmanson 2015][nachmanson15] |
| Z5 | Level ratio | Even steps from level to level | `lr_d = items_(d+1) / items_d`. Report `max` and the spread of `log(lr_d)`. | ratio, `↓` for the spread | `linear` | score | yes, `Z5.max` and `Z5.spread` of the screen | [Mondal 2018][mondal18] |
| Z6 | Nesting | Levels that refine each other | `count(items of level d+1 whose nodes are in more than one item of level d)` | count, `↓` | `linear` | rule candidate | yes, the count `level-nesting` of the suite | [Elmqvist 2010][elmqvist10] |
| Z7 | Position stability | Items that stay near their parts | `ps = mean_(v,d) dist(center(item_d(v)), center(item_(d+1)(v))) / size(item_d(v))` | no unit, `↓` | `linear` | score | yes, `Z7.position` of the suite | [Bridgeman 2000][bridgeman00] |
| Z8 | Order stability | The same order on each axis at each level | `τ_x` and `τ_y`: the Kendall tau between the order of the item centers and the order of the centroids of their nodes | -1..1, `↑` | `n log n` | score | yes, `Z8.order` of the suite, sampled above 1500 items | [Misue 1995][misue95], [Kendall 1938][kendall38] |
| Z9 | Link agreement | Level links that follow the routes of their edges | `la = mean over links of hausdorff(link, routes of its edges outside the two items) / u` | no unit, `↓` | `quadratic` for each link, sampled | score | yes, `Z9.mean` of the screen | [Elmqvist 2010][elmqvist10], [Perlin 1993][perlin93] |
| Z10 | Route stability | Routes that move little after a small change of the input | `measureStability(before, after)`: the mean and the max of the Fréchet distance over the width `W` of the board (`boardWidth`), and the share of the routes that move | `W` and share, `↓` | `extra run`, then `quadratic` for each route | score | yes, `Z10.mean`, `Z10.max` and `Z10.moved` of the suite, up to 1000 nodes | [Bridgeman 2000][bridgeman00], [Archambault 2011][archambault11] |
| Z11 | Move response | Routes that answer a move of one node only near that node | One node moves by one unit `u` and the edges stay: `gain = Σ_e frechet / u / max(1, degree)`, and `spill` is the share of the other routes that move more than 1 unit | `gain` no unit, 1 is local, and share 0..1, `↓` | `extra run`, then `quadratic` for each route | score | yes, `Z11.gain` and `Z11.spill` of the screen, up to 1000 nodes | [Bridgeman 2000][bridgeman00] |
| Z11b | Others stay | Routes of other nodes that stay when one node moves, and routes of the node that follow it | The change of Z11: `others` is the mean Fréchet distance of the routes with no end at the moved node over `u`, and `own` is the mean of the routes of that node over the move of its box | units, 0 is correct, and no unit, 1 or less follows the box, `↓` | `extra run`, then `quadratic` for each route | score | yes, `Z11b.others` and `Z11b.own` of the screen, up to 1000 nodes | [Bridgeman 2000][bridgeman00] |
| Z12 | Seed stability | Routes that do not change with the seed of a strategy | A strategy with the option `seed` routes again with `seed + 1`: the mean Fréchet distance over `W` and the share of the routes that move. A strategy without a seed has 0 | `W` and share, `↓` | `extra run`, then `quadratic` for each route | score | yes, `Z12.mean` and `Z12.moved` of the screen, up to 1000 nodes | [Bridgeman 2000][bridgeman00] |
| Z13 | Flicker | Edges that do not leave and join the highways again and again over small edits | Over the seeded edits of the screen option `edits`, count each edge that is in a highway before an edit and alone after it, or the reverse. `flicker = flips / edges`, over the edges of one edit or more | count for each edge, `↓` | `extra run` for each edit, then `linear` | score | yes, `Z13.flicker` of the screen and of `compareAnyStep` with `edits`, for the step `highway` | Own (SPLIT-HYSTERESIS) |

### Notes on the zoom levels

- Z7 and Z8 compare two levels of one result. Z10 compares two results of two inputs. Both kinds are stability, and the bench has neither today.
- Z8 uses the order and not the distance, because a reader keeps the order better ([Misue 1995][misue95]).
- Z11 separates two parts of Z10. The move of one node has an expected local response: the edges of that node move by approximately one unit. `Z11.gain` above 1 tells that the response is larger than the move. `Z11.spill` tells that it reaches other routes.
- On `screen-v3`, the median `Z11.gain` of `straight` is 0.96, and of `shared` 4.2. On the clustered families, the field bundlers spill most: `cubu` 0.44, `territories` 0.36 and `mlseb` 0.27.
- Z11b judges the two kinds of routes apart. A user who moves one box expects 0 for `Z11b.others`, and a value near 1 for `Z11b.own`. A board whose moved node has no edge gives no value for `own`.
- Z12 reads only the option `seed` of the strategy. A strategy that keeps a seed inside, as the fit of `preferences`, has 0. A wrapper with its own fixed options hides the seed too.
- The input change of Z10 and G9 is seeded: one node moves by `u`, one edge is added, or one edge is removed. The change is the same for each strategy.
- For the step `highway`, the screen option `edits` gives Z10 over a sequence of seeded changes, with the plan before each change. It also gives the churn of the highways and the share of the highways that keep their id (BUILD-W2A).
- Z13 counts only the joins and the leaves of an edge. A move from one highway to another highway is not a flip, because the churn of Z10 counts it. The gate `split-hysteresis` aims to lower Z13.

## Room

`openGaps` moves boxes apart, so the room step changes the layout of the host. A good change is small and keeps the order of the boxes.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| M1 | Area | Little growth of the board | `area(open) / area(packed)` | ratio `≥ 1`, `↓` | `linear` | score | yes, `area`, `M1.area` of the suite, and `M1.area` of the screen for the lanes of a route | Own (ROOM) |
| M2 | Order kept | The same rows, columns and order | `count(pairs of boxes whose order or alignment on an axis changes)` | count, `↓` | `n log n` | rule candidate | yes, the count `room-order` of the suite, and `M2.order` of the step `whole` of the screen | [Misue 1995][misue95] |
| M3 | Displacement | Boxes that move little | `mean_v dist(box_open(v), box_packed(v)) / u` | no unit, `↓` | `linear` | score | yes, `M3.displacement` of the step `whole` of the screen | [Bridgeman 2000][bridgeman00] |
| M4 | Lane routes through boxes | Room for each lane | `count(lane routes of laneRoutes that go through a box)` | count, `↓` | `n log n` | fault | yes, `laneThrough`, `M4.laneThrough` of the suite, and `M4.laneThrough` of the screen for the lanes of a route | Own (ROOM) |
| M5 | Distance distortion | Distances that keep their ratios | Kruskal stress of the centers: `σ = sqrt(Σ (α d'_ij - d_ij)^2 / Σ d_ij^2)`, with `α` the best scale and the pairs of neighbour boxes only | 0..1, `↓` | `n log n` | score | yes, `M5.stress` of the step `whole` of the screen | [Ahmed 2024][ahmed24], [Gansner 2004][gansner04] |

## The layout of the host

The host places the boxes, so these measures are not scores of this library. They help to read a fixture, and M5 uses the stress.

| Id | Measure | Rewards | Formula | Scale | Cost | Kind | Today | Source |
|---|---|---|---|---|---|---|---|---|
| H1 | Stress | Distances on the board that match the distances in the graph | `stress = Σ_(i<j) w_ij (dist(i, j) - d_ij)^2`, with `w_ij = d_ij^-2` | `↓`. Use the scale-free form of Kruskal. | `quadratic`, sampled | not a score | no | [Gansner 2004][gansner04], [Ahmed 2024][ahmed24] |
| H2 | Edge length spread | Edges of similar length | `cv = sd(span(e)) / mean(span(e))` | no unit, `↓` | `linear` | not a score | no | [Purchase 2002][purchase02], [Kobourov 2012][kobourov12] |
| H3 | Symmetry | Mirror and turn symmetry of the drawing | The share of the edges that map to an edge under the best axis of symmetry | 0..1, `↑` | `quadratic` | not a score | yes, `H3.share` of the screen, for the routes | [Purchase 1997][purchase97], [Bennett 2007][bennett07] |

## Method

### Compare like with like

- Compare two strategies of one step only. Keep the fixture, the seed and the strategies of the other steps the same.
- Start each table with a fair baseline that breaks no hard rule. The baselines are `straight` and `corners` for routers, and `straight` for curves. For room, the baseline is the board with the gutter only. For a sweep of options, it is the defaults.
- Remove each result with a rule violation from the Pareto front. Report it in its own row.
- Compare the level measures only between routers with levels.
- Measure the time only in CI. The load of a shared machine makes a local time unreliable.

### Order and normalization

- Order the kinds lexicographically: first the rules, then the faults, then the scores ([Marler 2004][marler04]). A fault of 1 is worse than any change of a score.
- Give each score without a unit. Divide a length by `u` or by the span. Divide a count by `m` or by the number of pairs.
- For a weighted sum, map each score to 0..1. Use the range from the baseline to the best value on the family of fixtures. This range is the ideal point and the nadir point of [Marler 2004][marler04].

### Pareto fronts

- A result `a` dominates a result `b` when `a` is no worse on each score and better on one score. The front is the set of results that no result dominates.
- MEAS1 gives the front of each step on two to four scores. Examples: ink saved (B1) against bundle stretch (B3), area (M1) against lane routes through boxes (M4), crossings (R1) against detour (R5).
- A weighted sum finds no point in a concave part of a front ([Das 1997][das97]). Thus TUNE first gives the whole front. Then it picks a point with the weights of the host, with the min-max (Chebyshev) form of [Marler 2004][marler04].
- The hypervolume of a front, with the baseline as the reference point, gives one number for a set of options ([Zitzler 1999][zitzler99]). A larger hypervolume is a better set.

### Statistics

- Make each fixture a family of seeded boards. MEAS1 starts with 20 seeds for each family, and CI can raise the number.
- Report the median and the interquartile range (`q_0.25` to `q_0.75`) of each measure over the seeds.
- Give a 95% confidence interval of each median with 2 000 bootstrap resamples ([Efron 1979][efron79]).
- Compare two strategies on the same seeds. Give the effect size `Â12 = P(X < Y) + 0.5 P(X = Y)` of [Vargha 2000][vargha00]. The limits 0.56, 0.64 and 0.71 mean a small, a medium and a large effect. [Arcuri 2011][arcuri11] recommends this test and this effect size for randomized algorithms.
- Accept a change as "better" only when the interval of the difference excludes 0 and `Â12` is 0.64 or more.
- Give the Kendall tau of the rankings of the strategies on two families ([Kendall 1938][kendall38]). A high tau shows a ranking that does not depend on the family.

### The gap to an optimum

MEAS2 adds small boards with a known optimum: the set `exact-v1`. The exact model is fixed-charge network design (HWY-040), solved with HiGHS. [`GAP.md`](GAP.md) gives the result for each strategy.

- The measure is the gap closed (B10): `(B1 of the strategy - B1 of the baseline) / (the optimum B1 - B1 of the baseline)`.
- The optimum is the optimum at the smallest stretch cap of 1.1, 1.25 and 1.5 at or above the largest stretch of the routes. Above 1.5, a run has no value.
- The stretch of the cap is the stretch of the exact model (`gap.stretch`). It divides the length of a route without its plug ends by the shortest way in the network of the model.
- The rule `collection` lets only the edges of one collection share a link. Its baseline is `shared`.
- The rule `all` lets each edge share a link. Its baseline is `shared-ways-all`, routed with `follow`.
- The screen takes the rule `all` for a run with a shared segment that holds edges of two collections, else `collection`.
- When the denominator is 0 or less, a run has no value.
- The summary gives the median of each class and the 95% paired bootstrap interval of the median over all inputs, with 10000 samples.
- The file `optima-exact-v1.json` keeps each optimum with the hash of its input. A screen reads the file and does not solve again. A test compares each hash with its input.

#### The size ladder

The size ladder finds the largest board that HiGHS solves to a proven optimum within 300 s. CI solved the ladder in the [run 40613531631](https://github.com/metrograph-labs/highways/actions/runs/40613531631), at the cap 1.5, with 3 seeds of each class and both rules.

| Nodes | Proven, both rules | Proven, rule `collection` | Proven, rule `all` | Largest finite MIP gap at 300 s |
|---:|---:|---:|---:|---:|
| 10 | 24 of 24 | 12 of 12 | 12 of 12 | 0 |
| 14 | 20 of 24 | 12 of 12 | 8 of 12 | 0.072 |
| 18 | 10 of 24 | 9 of 12 | 1 of 12 | 0.169 |
| 24 | 4 of 24 | 4 of 12 | 0 of 12 | 0.212 |
| 30 | 0 of 24 | 0 of 12 | 0 of 12 | 0.262 |
| 40 | 0 of 24 | 0 of 12 | 0 of 12 | 0.952 |

- The largest size proven on each class and each rule is 10 nodes. For the rule `collection` alone, it is 14 nodes.
- Thus `exact-v1` has boards of 10 nodes and 15 edges. All 240 optima of `exact-v1` are proven ([run 40616274264](https://github.com/metrograph-labs/highways/actions/runs/40616274264)). The longest solve took 223 s.
- At 30 nodes and more, HiGHS proves no optimum within 300 s. On some boards of 30 and 40 nodes, HiGHS gives no finite MIP gap.

## Proposed hard rules

Each candidate starts as a count in MEAS1. When each built-in strategy gives 0 on each fixture in CI, the count becomes a rule in `checkProperties`.

| Rule | What it checks | Measure | Why it can be a rule |
|---|---|---|---|
| `curve-clear` | With the free space, a curve goes through no box that its polyline avoids. | C7 | The README promises it. The bench counts it as `clamped`, but no rule checks it. |
| `curve-ends` | Each curve starts and ends at the ends of its polyline. A `spline` with normals leaves and enters along them, within 1°. | C10 | The rule `ends-at-plugs` checks the polylines, not the curves. A renderer draws the curves. |
| `curve-g1` | The types `rounded`, `arc` and `spline` are G1 at each joint, except at a corner that the free space keeps sharp. | C1 | Each of these types is G1 by its design. A defect shows a bug. |
| `curve-simple` | A curve does not cross itself and has no cusp where its polyline does not cross itself. | C9 | The centripetal spline has this property ([Yuksel 2011][yuksel11]). Rounded corners and arcs keep it when their radius fits the legs. |
| `level-nesting` | The nodes of each item of a level are in one item of the level before it. | Z6 | The tree of sections nests by its design. A consumer rule of the step `group` can break it, so a rule catches that. |
| `room-order` | `openGaps` keeps the order and the alignment of each pair of boxes on each axis. | M2 | The README promises it. The unit tests check it on fixed boards only. |

## The short list for MEAS1

MEAS1 first adds the seeds and the spread of the method section. Then it adds the measures in this order. MEAS1 added each of them to the bench. The order puts strong evidence and a low cost first.

| Order | Measures | Why first |
|---|---|---|
| 1 | R2 crossing angle | Strong evidence after the count of crossings. It uses the pass of R1, so it costs almost nothing. |
| 2 | B1 ink saved | One division of values of today. It makes the bundles of different boards compare. |
| 3 | R5 detour spread and R4 total turn | The path length and the continuity have the largest effect on path tasks. Both are `linear`. |
| 4 | C1, C2 and C3: G1 defect, G2 defect and bending energy | CURV-R and CURV2 need them. They are `linear` on the samples of today. |
| 5 | Z8 order stability and Z7 position stability | The bench has no stability measure across zoom levels. ROOM2 needs them. |
| 6 | Z10 route stability | The function exists. MEAS1 adds the seeded input change and a table. |
| 7 | R11 plug spacing | The angular resolution of a box. It is a sort for each side. |
| 8 | G1 modularity, G2 cut share and G8 tree cost | GRP-R and GRP2 need them. All are `linear`. |
| 9 | B4 ambiguity | The main risk of a bundle. It is `quadratic`, so it uses a sample. |
| 10 | G9 group stability | It needs an extra run for each change. |

## Sources

- <a id="ahmed24"></a>Ahmed and others, 2024. [`Size should not matter: scale-invariant stress metrics`](https://arxiv.org/abs/2408.04688).
- <a id="arcuri11"></a>Arcuri and Briand, 2011. [A practical guide for using statistical tests to assess randomized algorithms in software engineering](https://www.simula.no/publications/practical-guide-using-statistical-tests-assess-randomized-algorithms-software-0). ICSE 2011.
- <a id="archambault11"></a>Archambault, Purchase and Pinaud, 2011. [Animation, small multiples, and the effect of mental map preservation in dynamic graphs](https://doi.org/10.1109/TVCG.2010.78). IEEE TVCG 17(4).
- <a id="bennett07"></a>Bennett, Ryall, Spalteholz and Gooch, 2007. [The aesthetics of graph visualization](https://diglib.eg.org/handle/10.2312/COMPAESTH.COMPAESTH07.057-064). Computational Aesthetics 2007.
- <a id="bridgeman00"></a>Bridgeman and Tamassia, 2000. [Difference metrics for interactive orthogonal graph drawing algorithms](https://doi.org/10.7155/jgaa.00025). JGAA 4(3).
- <a id="das97"></a>Das and Dennis, 1997. [A closer look at drawbacks of minimizing weighted sums of objectives for Pareto set generation](https://doi.org/10.1007/BF01197559). Structural Optimization 14.
- <a id="dasgupta16"></a>Dasgupta, 2016. [A cost function for similarity-based hierarchical clustering](https://arxiv.org/abs/1510.05043). STOC 2016.
- <a id="dunne09"></a>Dunne and Shneiderman, 2009. [Improving graph drawing readability by incorporating readability metrics](https://www.cs.umd.edu/users/ben/papers/Dunne2009Improving.pdf). HCIL-2009-13.
- <a id="efron79"></a>Efron, 1979. [Bootstrap methods: another look at the jackknife](https://doi.org/10.1214/aos/1176344552). Annals of Statistics 7(1).
- <a id="eiter94"></a>Eiter and Mannila, 1994. [Computing discrete Fréchet distance](https://www.kr.tuwien.ac.at/staff/eiter/et-archive/files/cdtr9464.pdf). CD-TR 94/64.
- <a id="elmqvist10"></a>Elmqvist and Fekete, 2010. [Hierarchical aggregation for information visualization](https://hal.science/hal-00696751). IEEE TVCG 16(3).
- <a id="formann93"></a>Formann and others, 1993. [Drawing graphs in the plane with high resolution](https://doi.org/10.1137/0222063). SIAM J. Comput. 22(5).
- <a id="gansner04"></a>Gansner, Koren and North, 2004. [Graph drawing by stress majorization](https://www.graphviz.org/documentation/GKN04.pdf). GD 2004.
- <a id="gansner11"></a>Gansner, Hu, North and Scheidegger, 2011. [Multilevel agglomerative edge bundling for visualizing large graphs](https://www.sci.utah.edu/images/people/Alumni/scheidegger/gansner_edge_bundling.pdf). PacificVis 2011.
- <a id="hobby86"></a>Hobby, 1986. [Smooth, easy to compute interpolating splines](https://doi.org/10.1007/BF02187690). Discrete and Computational Geometry 1.
- <a id="holten06"></a>Holten, 2006. [Hierarchical edge bundles](https://doi.org/10.1109/TVCG.2006.147). IEEE TVCG 12(5).
- <a id="holten09"></a>Holten and van Wijk, 2009. [Force-directed edge bundling for graph visualization](https://doi.org/10.1111/j.1467-8659.2009.01450.x). Computer Graphics Forum 28(3).
- <a id="horn83"></a>Horn, 1983. [The curve of least energy](https://dspace.mit.edu/handle/1721.1/5697). ACM TOMS 9.
- <a id="huang08"></a>Huang, 2008. [An eye tracking study into the effects of graph layout](https://arxiv.org/abs/0810.4431).
- <a id="huang14"></a>Huang, Eades and Hong, 2014. [Larger crossing angles make graphs easier to read](https://doi.org/10.1016/j.jvlc.2014.03.001). JVLC 25(4).
- <a id="hubert85"></a>Hubert and Arabie, 1985. [Comparing partitions](https://doi.org/10.1007/BF01908075). Journal of Classification 2.
- <a id="kannan04"></a>Kannan, Vempala and Vetta, 2004. [On clusterings: good, bad and spectral](https://doi.org/10.1145/990308.990313). JACM 51(3).
- <a id="kendall38"></a>Kendall, 1938. [A new measure of rank correlation](https://doi.org/10.1093/biomet/30.1-2.81). Biometrika 30.
- <a id="kieffer16"></a>Kieffer, Dwyer, Marriott and Wybrow, 2016. [HOLA: human-like orthogonal network layout](https://ialab.it.monash.edu/~dwyer/papers/hola2015.pdf). IEEE TVCG 22(1).
- <a id="kobourov12"></a>Kobourov, 2012. [Spring embedders and force directed graph drawing algorithms](https://arxiv.org/abs/1201.3011).
- <a id="levien09"></a>Levien, 2009. [From spiral to spline: optimal techniques in interactive curve design](https://www2.eecs.berkeley.edu/Pubs/TechRpts/2009/EECS-2009-162.html). UCB/EECS-2009-162.
- <a id="lhuillier17"></a>Lhuillier, Hurter and Telea, 2017. [State of the art in edge and trail bundling techniques](https://doi.org/10.1111/cgf.13213). Computer Graphics Forum 36(3).
- <a id="luxburg10"></a>von Luxburg, 2010. [Clustering stability: an overview](https://arxiv.org/abs/1007.1075). `Foundations and Trends in Machine Learning` 2(3).
- <a id="magnanti84"></a>Magnanti and Wong, 1984. [Network design and transportation planning: models and algorithms](https://doi.org/10.1287/trsc.18.1.1). Transportation Science 18(1).
- <a id="marler04"></a>Marler and Arora, 2004. [Survey of multi-objective optimization methods for engineering](https://doi.org/10.1007/s00158-003-0368-6). Structural and Multidisciplinary Optimization 26.
- <a id="marriott14"></a>Marriott, Stuckey and Wybrow, 2014. [Seeing around corners: fast orthogonal connector routing](https://doi.org/10.1007/978-3-662-44043-8_4). Diagrams 2014.
- <a id="misue95"></a>Misue, Eades, Lai and Sugiyama, 1995. [Layout adjustment and the mental map](https://doi.org/10.1006/jvlc.1995.1010). JVLC 6(2).
- <a id="mondal18"></a>Mondal and Nachmanson, 2018. [A new approach to GraphMaps](https://www.scitepress.org/Papers/2018/66181/). IVAPP 2018.
- <a id="moreton93"></a>Moreton, 1993. [Minimum curvature variation curves, networks, and surfaces for fair free-form shape design](https://www2.eecs.berkeley.edu/Pubs/TechRpts/1993/5219.html). UCB/CSD-93-732.
- <a id="nachmanson15"></a>Nachmanson, Prutkin, Lee, Riche, Holroyd and Chen, 2015. [GraphMaps: browsing large graphs as interactive maps](https://arxiv.org/abs/1506.06745). GD 2015.
- <a id="newman04"></a>Newman and Girvan, 2004. [Finding and evaluating community structure in networks](https://arxiv.org/abs/cond-mat/0308217). Physical Review E 69.
- <a id="nguyen17"></a>Nguyen and Eades, 2017. [Towards faithful graph visualizations](https://arxiv.org/abs/1701.00921). It extends Nguyen, Eades and Hong, "On the faithfulness of graph visualizations", PacificVis 2013.
- <a id="perlin93"></a>Perlin and Fox, 1993. [Pad: an alternative approach to the computer interface](https://doi.org/10.1145/166117.166125). SIGGRAPH 1993.
- <a id="pupyrev16"></a>Pupyrev, Nachmanson, Bereg and Holroyd, 2016. [Edge routing with ordered bundles](https://arxiv.org/abs/1209.4227). Computational Geometry 52.
- <a id="purchase97"></a>Purchase, 1997. [Which aesthetic has the greatest effect on human understanding?](https://doi.org/10.1007/3-540-63938-1_67) GD 1997.
- <a id="purchase02"></a>Purchase, 2002. [Metrics for graph drawing aesthetics](https://research.monash.edu/en/publications/metrics-for-graph-drawing-aesthetics/). JVLC 13(5).
- <a id="rousseeuw87"></a>Rousseeuw, 1987. [Silhouettes: a graphical aid to the interpretation and validation of cluster analysis](https://doi.org/10.1016/0377-0427%2887%2990125-7). J. Comput. Appl. Math. 20.
- <a id="saga16"></a>Saga, 2016. [Quantitative evaluation for edge bundling by difference of edge lengths and area occupation](https://diglib7.eg.org/bitstream/handle/10.2312/eurp20161131/017-019.pdf). EuroVis 2016 posters.
- <a id="vargha00"></a>Vargha and Delaney, 2000. [A critique and improvement of the CL common language effect size statistics of McGraw and Wong](https://doi.org/10.3102/10769986025002101). JEBS 25(2).
- <a id="wallinger22"></a>Wallinger, Archambault, Auber, Nöllenburg and Peltonen, 2022. [Edge-path bundling: a less ambiguous edge bundling approach](https://arxiv.org/abs/2108.05467). IEEE TVCG 28(1).
- <a id="ware02"></a>Ware, Purchase, Colpoys and McGill, 2002. [Cognitive measurements of graph aesthetics](https://ccom.unh.edu/publications/cognitive-measurements-graph-aesthetics). Information Visualization 1(2).
- <a id="wybrow09"></a>Wybrow, Marriott and Stuckey, 2009. [Orthogonal connector routing](https://doi.org/10.1007/978-3-642-11805-0_22). GD 2009. The library `libavoid` of Adaptagrams implements it.
- <a id="yuksel11"></a>Yuksel, Schaefer and Keyser, 2011. [Parameterization and applications of Catmull-Rom curves](https://cemyuksel.com/research/catmullrom_param/). Computer-Aided Design 43(7).
- <a id="zitzler99"></a>Zitzler and Thiele, 1999. [Multiobjective evolutionary algorithms: a comparative case study and the strength Pareto approach](https://doi.org/10.1109/4235.797969). IEEE TEC 3(4).

[ahmed24]: #ahmed24
[arcuri11]: #arcuri11
[archambault11]: #archambault11
[bennett07]: #bennett07
[bridgeman00]: #bridgeman00
[das97]: #das97
[dasgupta16]: #dasgupta16
[dunne09]: #dunne09
[efron79]: #efron79
[eiter94]: #eiter94
[elmqvist10]: #elmqvist10
[formann93]: #formann93
[gansner04]: #gansner04
[gansner11]: #gansner11
[hobby86]: #hobby86
[holten06]: #holten06
[holten09]: #holten09
[horn83]: #horn83
[huang08]: #huang08
[huang14]: #huang14
[hubert85]: #hubert85
[kannan04]: #kannan04
[kendall38]: #kendall38
[kieffer16]: #kieffer16
[kobourov12]: #kobourov12
[levien09]: #levien09
[lhuillier17]: #lhuillier17
[luxburg10]: #luxburg10
[magnanti84]: #magnanti84
[marler04]: #marler04
[marriott14]: #marriott14
[misue95]: #misue95
[mondal18]: #mondal18
[moreton93]: #moreton93
[nachmanson15]: #nachmanson15
[newman04]: #newman04
[nguyen17]: #nguyen17
[perlin93]: #perlin93
[pupyrev16]: #pupyrev16
[purchase97]: #purchase97
[purchase02]: #purchase02
[rousseeuw87]: #rousseeuw87
[saga16]: #saga16
[vargha00]: #vargha00
[wallinger22]: #wallinger22
[ware02]: #ware02
[wybrow09]: #wybrow09
[yuksel11]: #yuksel11
[zitzler99]: #zitzler99
