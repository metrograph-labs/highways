# The layout inputs and the run records

This document gives the input format and the record format of the screen of `highways`. The packer `packing` uses the same formats. Its twin document is [`docs/FORMAT.md`](https://github.com/metrograph-labs/packing/blob/main/docs/FORMAT.md) in `mark1russell7/packing`, from commit `776261d`. Change both documents together.

One input file feeds the two stages. A joint run packs an input, and then routes the edges of the same input.

## The input: `layout-input/1`

The corpus is a folder of input files and a manifest `corpus.json`. Each input is one JSON file. The screen set `screen-v1` is in [`corpus/screen-v1`](../corpus/screen-v1). The command `pnpm --filter @mark1russell7/highways screen:inputs` writes the files again from `screenInputs`.

```json
{
  "schema": "layout-input/1",
  "id": "screen-v1/small-clustered/s0",
  "set": "screen-v1",
  "family": "small-clustered",
  "seed": 0,
  "source": "made-up",
  "generator": { "name": "fixture", "version": 1, "params": { "kind": "clustered", "nodes": 100, "edgesPerNode": 2, "fixedPorts": 0.2 }, "seed": 2 },
  "cell": { "edgeDensity": "medium", "edgeShape": "clustered", "groups": "none", "ports": "fixed" },
  "hash": "338f200730d53b48",
  "boxes": [
    { "id": "n0", "w": 35, "h": 23, "x": 151, "y": 422 },
    { "id": "n4", "w": 44, "h": 27, "x": 61, "y": 402, "ports": [{ "id": "out", "side": "top", "x": 17, "y": 0 }] }
  ],
  "edges": [{ "id": "e0", "source": "n4", "target": "n0", "sourcePort": "out", "data": { "collection": "users" } }]
}
```

| Field | Use |
|---|---|
| `id`, `set`, `family`, `seed` | The name of the input. The `id` is `<set>/<family>/s<seed>`. The `set` is the corpus version, for example `screen-v1`. |
| `source` | The origin of the input: `made-up`, `published:<set>` or `known-best:<construction>`. The inputs of this repository are `made-up`, because the repository is public. |
| `generator` | The generator of the input: `name`, `version`, `params` and `seed`. A hand-made input has `null`. Refer to [The generators](#the-generators-layout-corpus1). |
| `cell` | The cell of the input in the taxonomy. Refer to [The cells](#the-cells). |
| `hash` | The first 16 hex characters of the SHA-256 of the canonical file. Refer to [The hash](#the-hash). |
| `container` | The outer rectangle: `w`, `h`, `fixed`, `aspect` and `shape`. `fixed` is `none`, `width`, `height` or `size`. `aspect` is the target `w / h`. The router ignores it. |
| `gap` | The free space between two boxes with their margins. The routes use it. The router ignores the value. |
| `container.inset` | The space between the border and the boxes with their margins. The router ignores it. |
| `obstacles` | The areas that the boxes and the routes must not use. Each one has an `id`, a `region` and a `move` with a `cost`. Refer to [Regions](#regions). |
| `boxes[].w`, `boxes[].h` | The size of a box. The packer reads them. The router uses them as the bounding box of the box. |
| `boxes[].x`, `boxes[].y` | The position of the top-left corner. The packer writes them. The router reads them. A box without a position is an error for the router. |
| `boxes[].locked` | The value `true` makes the box an obstacle for the packer: its `x` and `y` stay. `false` is the same as no value. The router ignores it. |
| `boxes[].rank` | The reading order that the caller wants. The router ignores it. |
| `boxes[].parent`, `boxes[].group` | The nesting and the grouping. |
| `boxes[].margin` | A ring around the box: a number, or `top`, `right`, `bottom` and `left`. No box enters it. A route enters it only at a plug stub, at a right angle. The default is 0. The option `margin` of a router counts from the ring. Thus a route fits between two boxes when the gap between their rings is at least the clearance of the router. |
| `boxes[].orbit` | A soft ring around the box, in the form of `margin`. It is a cost and not a rule. The router `around` reads it, and each other router ignores it. |
| `boxes[].turnable` | The value `true` lets the packer turn the box by 90 degrees. The record holds the turned box and the turned ports, so the router does not see a turn. |
| `boxes[].shape` | The shape of the box, as a region relative to the top-left corner of the box. The router ignores it. |
| `boxes[].ports` | The ports of a box. Each port has an `id` and a `side`: `top`, `right`, `bottom` or `left`. |
| `boxes[].ports[].x`, `boxes[].ports[].y` | The fixed place of a port, relative to the top-left corner of the box. The router does not move such a port. The `side` is the side that holds it. |
| `boxes[].data` | The free data of the node. The grouping rule `keys` reads `data.group`. |
| `edges[]` | The `id`, the box ids `source` and `target`, the port ids `sourcePort` and `targetPort`, and `data`. |
| `base`, `change`, `step` | A variant names its base input and its change: `add`, `remove`, `resize`, `reorder` or `packed`. `step` is its place in a change sequence. The stability measures compare the run on the variant with the run on its base. |

The fields `x` and `y` of a port are an addition of `highways`, because the fixtures of the benchmark have fixed plugs. Without `x`, `y` and `side`, the router picks the side of a port.

### Regions

A region is an area of the plane. The y axis points down.

| Kind | Fields |
|---|---|
| `rect` | `x`, `y`, `w`, `h` |
| `polygon` | `points`: a ring of `[x, y]` points. `holes`: a list of rings. |
| `circle` | `cx`, `cy`, `r` |
| `ellipse` | `cx`, `cy`, `rx`, `ry` |

A ring closes itself: its last point joins its first point. A hole does not touch the outer ring.

The router does not use the shapes yet. It treats each obstacle as a no-go area: a box without edges, with the bounding box of its region. It ignores `move`.

### The hash

The `hash` of an input is the first 16 hex characters of the SHA-256 of its canonical JSON. The canonical JSON has the keys of each object in sorted order and no whitespace. It does not include the field `hash`. `documentHash` calculates it. A test keeps the hash of a known input fixed.

## The generators: `layout-corpus/1`

The corpus comes from seeded generators. The same generator, version, parameters and seed give the same file, byte for byte, in `packing` and in `highways`.

- Each generated input has `"generator": { "name", "version", "params", "seed" }`. A hand-made or published input has `"generator": null`.
- A generator is a pipeline of steps. For the packer: the container, the obstacles, then the sizes and the count. The router adds the positions and the edges.
- The random numbers come from `mulberry32`. Each step has its own seed: `fnv1a32("<input seed>:<step name>")` of the UTF-8 bytes. `stepSeed` calculates it.
- Each number in a file is a JSON number, rounded to 3 decimals. `round3` rounds it, and `-0` becomes `0`.
- A routing input needs positions. Either its generator gives positions, or it names a packing input in `base` with `"change": "packed"`. Then it routes the packed output of that input.

The generators of `screen-v1` wrap the fixtures and the case boards of the benchmark: `fixture`, `case.hub-chain`, `case.many-groups` and `case.packed-grid`, all version 1. Their output does not change.

### The corpus families (CORPUS-GEN)

The core registers its generators as families of the shared registry of `@mark1russell7/layout-contract` (L45). `HIGHWAYS_FAMILIES` in `packages/core/src/families` lists them. An import registers nothing. A host makes a registry with `createFamilyRegistry(HIGHWAYS_FAMILIES)`. The screen sets and the site use such a registry, so they make the same boards.

| Family | Dimensions | Random numbers | `crossEngine` |
|---|---|---|---|
| `tiny-uniform`, `small-clustered`, `dense-groups` | `layout`, `nodes`, `edgesPerNode`, `locality`, `fixedPorts` | `mulberry32` of `(seed × 2654435761 + nodes) >>> 0` | `libm-dependent` |
| `hub-chain` | `rows`, `cols`, `long`, `gap` | `mulberry32` of the seed | `exact` |
| `many-groups` | `groupCols`, `groupRows`, `perGroup`, `crossLinksPerGroup`, `groupGap` | `mulberry32` of the seed | `exact` |
| `packed-grid` | `cols`, `rows`, `long`, `reach` | `mulberry32` of the seed | `exact` |
| `frame-rows` | `cards`, `rows`, `links`, `inner`, `gap` | `mulberry32` of the seed | `exact` |
| `pipeline` | `stages`, `perRow`, `skips`, `gap` | `mulberry32` of the seed | `exact` |
| `fan-out` | `leaves`, `cross`, `gap` | `mulberry32` of the seed | `exact` |
| `two-hubs` | `shared`, `own`, `span`, `gap` | `mulberry32` of the seed | `exact` |
| `uneven-sizes` | `small`, `large`, `ratio`, `edgesPerNode`, `toLarge`, `gap` | `mulberry32` of the seed | `exact` |
| `thin-bars` | `lanes`, `bars`, `links`, `thick`, `gap` | `mulberry32` of the seed | `exact` |
| `sparse-long` | `nodes`, `edges`, `spacing`, `far` | `mulberry32` of the seed | `exact` |
| `local-mesh` | `cols`, `rows`, `degree`, `gap`, `jitter` | `mulberry32` of the seed | `exact` |
| `bipartite` | `left`, `right`, `noise`, `extra`, `layout`, `gap` | `mulberry32` of the seed | `exact` |
| `bottleneck` | `left`, `right`, `edges`, `door`, `wall`, `overhang`, `gap` | `mulberry32` of the seed | `exact` |
| `parallel-edges` | `pairs`, `copies`, `back`, `others`, `extra`, `gap` | `mulberry32` of the seed | `exact` |
| `maze` | `cols`, `rows`, `nodes`, `edges`, `corridor`, `wall`, `loops` | `mulberry32` of the seed | `exact` |
| `channel` | `cols`, `nets`, `pins`, `span`, `height`, `gap` | `mulberry32` of the seed | `exact` |
| `comb` | `teeth`, `depth`, `slot`, `tooth`, `clear`, `nodes`, `edges` | `mulberry32` of the seed | `exact` |
| `spiral` | `turns`, `corridor`, `wall`, `nodes`, `edges` | `mulberry32` of the seed | `exact` |
| `switchbox` | `pins`, `pitch`, `nets`, `blocks` | `mulberry32` of the seed | `exact` |
| `escape` | `cols`, `rows`, `pad`, `gap`, `nets`, `margin` | `mulberry32` of the seed | `exact` |
| `rings` | `rings`, `corridor`, `wall`, `door`, `nodes`, `edges` | `mulberry32` of the seed | `exact` |
| `walled-level` | `cols`, `rows`, `nodes`, `edges`, `corridor`, `wall`, `loops`, `knot` | `mulberry32` of the seed | `exact` |
| `layered` | `layers`, `width`, `edges`, `span`, `long`, `rise`, `gap` | `mulberry32` of the seed | `exact` |
| `lattice-x` | `cols`, `rows`, `size`, `gap`, `diagonal`, `side` | `mulberry32` of the seed | `exact` |
| `arc-row` | `nodes`, `edges`, `reach`, `gap` | `mulberry32` of the seed | `exact` |
| `nested` | `top`, `depth`, `fan`, `leaves`, `edges`, `local`, `gap` | `mulberry32` of the seed | `exact` |
| `tree` | `nodes`, `depth`, `fan`, `cross`, `rise`, `gap` | `mulberry32` of the seed | `exact` |
| `geometric` | `nodes`, `k`, `cell` | `mulberry32` of the seed | `exact` |
| `pinwheel` | `depth`, `box`, `gap`, `jitter`, `mirror`, `edges` | `mulberry32` of the seed | `exact` |
| `butterfly` | `stages`, `column`, `gap`, `swaps` | `mulberry32` of the seed | `exact` |
| `swimlanes` | `lanes`, `steps`, `busy`, `stay`, `splits`, `back`, `gap` | `mulberry32` of the seed | `exact` |
| `schema` | `tables`, `columns`, `keys`, `row`, `gap` | `mulberry32` of the seed | `exact` |
| `bus` | `services`, `rows`, `bar`, `stub`, `gap`, `across` | `mulberry32` of the seed | `exact` |
| `bricks` | `cols`, `courses`, `width`, `height`, `joint`, `shift`, `edges`, `reach` | `mulberry32` of the seed | `exact` |
| `snare` | `cols`, `rows`, `width`, `height`, `gapX`, `gapY`, `shift`, `holes`, `edges`, `reach` | `mulberry32` of the seed | `exact` |
| `tile-ladder` | `tiles`, `links`, `gap` | `mulberry32` of the seed | `exact` |
| `carpet` | `depth`, `unit`, `fill`, `edges`, `reach` | `mulberry32` of the seed | `exact` |
| `staircase` | `stairs`, `steps`, `tread`, `rise`, `lane`, `edges` | `mulberry32` of the seed | `exact` |
| `task-plan` | `tasks`, `days`, `needs`, `window`, `day`, `gap` | `mulberry32` of the seed | `exact` |
| `commit-graph` | `commits`, `lanes`, `branch`, `merge`, `lane`, `row` | `mulberry32` of the seed | `exact` |
| `small-world` | `side`, `near`, `rewire`, `gap` | `mulberry32` of the seed | `exact` |
| `reversal` | `lines`, `block`, `width`, `gap` | `mulberry32` of the seed | `exact` |
| `treemap` | `boxes`, `gap`, `skew`, `edges` | `mulberry32` of the seed | `exact` |
| `macro-pins` | `cols`, `rows`, `pins`, `pitch`, `gap`, `nets` | `mulberry32` of the seed | `exact` |
| `random-blocks` | `cols`, `rows`, `cell`, `blocked`, `nodes`, `edges` | `mulberry32` of the seed | `exact` |

- The name `kind` is reserved, so the dimension of the fixture kind is `layout`. The record keeps it as `params.kind`.
- Each family of a screen set has the defaults of its screen family. Thus `generate(name, seed)` with no dimension gives the board of the screen set for that seed.
- The generator record has only the dimensions away from their defaults. `packed-grid` always has `cols`, `rows` and `long`, as the screen sets of today.
- The 3 fixture families are separate families, not 1 family with explicit dimensions. Then the defaults of each family give the exact record of its screen boards.
- A fixture family can choose the kind `clustered`, `hubs` or `collections`. These kinds use `Math.log`, `Math.cos` and `**`, so each fixture family is `libm-dependent`.
- The 9 families after the first 6 are `COVERAGE_FAMILIES` (CORPUS-FAMILIES) in `packages/core/src/families/coverage.ts`. Each one covers a region that the first 6 families do not cover:
  - `frame-rows`: cards with full-width rows and a plug on each wall for each row. The dimension `inner` adds edges from a row to a card, which only `corners` routes. Its default is 0.
  - `pipeline`: a long chain of stages in a snake, with some links that skip stages.
  - `fan-out`: one hub with links to many leaves in the rings around it.
  - `two-hubs`: two tall hubs with many shared targets between them.
  - `uneven-sizes`: many small boxes and a few large boxes, in shelves.
  - `thin-bars`: long thin bars in lanes, as the bars of a timeline or the rows of a table.
  - `sparse-long`: few nodes far apart, and each edge goes to a far node.
  - `local-mesh`: a grid of nodes with many short edges to the nodes near them.
  - `bipartite`: a complete bipartite part with noise nodes. Its crossings stay in each plan. The `layout` is `rows` or `mixed`.
- Each new family uses only integer steps of `mulberry32`, so each one is `exact`. Its boxes do not overlap, except a row in its card.
- The rule of the members, `base + 1009 × k`, stays in `bench/screen/set.ts`. The hash of an input is the `documentHash` of the core, with no grid.
- The last 3 families are the first batch of `WEEKLY_FAMILIES` (FAMILIES-WEEKLY) in `packages/core/src/families/weekly.ts`. They are worst cases, in no screen set except `walled-level` in `screen-v8`. The sliders of the site get them, and the sets keep their boards and hashes:
  - `bottleneck`: two regions with a long wall between them and one narrow door. Each edge crosses the wall, so each edge wants the same free space. `overhang` sets the length of the way around the wall.
  - `parallel-edges`: many edges with the same two ends and no fixed plug. It is the only family with a second edge between two ends. `back` sets the share of the edges in the other direction.
  - `maze`: a closed maze of wall boxes with nodes in its cells. At `loops` 0, one way joins each two cells. Thus a straight line is far from the real way.
  - `channel`: two rows of nodes across a channel, with fixed plugs on the channel side. This is the channel routing problem of the chip literature.
  - `comb`: two combs that reach into each other. One corridor goes up and down between the teeth, so a way turns at each tooth.
  - `spiral`: one wall in a square spiral, with nodes in the corridor. A node on the next arm is near, and the way to it is a full turn.
  - `switchbox`: pins with fixed plugs on the four sides of a box. This is the switchbox routing problem of the chip literature.
  - `escape`: a dense grid of pads in a ring of terminals. This is the escape routing problem of chip packages.
  - `rings`: closed walls, each one inside the next, with one door on a random side of each wall.
  - `walled-level`: the board of `maze` with one knot of tiny nodes. The knot deepens the section tree at one place, so a zoom level shows each wall as one item.
  - `layered`: layers of nodes in rows, and edges that go down, some past several layers. This is the layered drawing of a directed graph (Sugiyama).
  - `lattice-x`: nodes at the corners of a grid, and edges on the diagonals of the cells. A straight drawing has one crossing for each cell with its two diagonals.
  - `arc-row`: one long row of nodes of one height. This is the linear layout of the book-embedding literature. A straight edge between two nodes that are not next to each other goes through the nodes between them.
  - `nested`: frames in frames, as the containers of a user interface. Only the leaves have edges. An edge between two top frames leaves each frame that holds an end.
  - `tree`: a tidy tree from the top down. Each parent is at the middle of its first and last child. A cross link joins two nodes of different branches.
  - `geometric`: nodes at random places in the cells of a grid. Each node joins its `k` nearest nodes, by the distance of the centers.
  - `pinwheel`: five boxes turn around each other, and each region is a smaller pinwheel. No straight free line splits the board, so each long way turns at each pinwheel.
  - `butterfly`: the network of the fast Fourier transform. With no swap, the straight drawing has a known number of crossings, so the board checks a crossing count.
  - `swimlanes`: a process in lanes that touch each other. The tasks go from left to right, and a few edges go back.
  - `schema`: the tables of a database. Each row has a fixed plug on its two sides, and many edges end at the first row of one table.
  - `bus`: one long bar with an edge to each service. A few edges join two services on different sides, and each one goes around an end of the bar.
  - `bricks`: a brick wall. Free lines go from left to right, and none goes from the top to the bottom. The shift 0 gives a grid of the same bricks.
  - `snare`: a field of boxes with holes. A genetic search over its dimensions chose its defaults, and the record `family-hard/1` has each evaluation. The board has tall thin boxes in two columns.
  - `tile-ladder`: a ladder of size. The same tile of six boxes comes again and again, with edges only to the tiles next to it. Thus a sweep of `tiles` changes only the size.
  - `carpet`: a ladder of sizes. A box is in the middle, and eight smaller copies of the board are around it. Each step of `depth` gives approximately eight times as many boxes.
  - `staircase`: staircases of boxes that touch at their corners. Each free lane is diagonal, so a route with right angles turns at each step.
  - `task-plan`: the plan of a project. Each task is a bar on its own row. An edge goes from the end of a bar to the start of a later bar.
  - `commit-graph`: the history of a repository. Each commit has its own row, and each open branch has its own lane.
  - `small-world`: the graph of Watts and Strogatz (Nature 393, 1998) on a square ring. A few edges get a random other end, so they cross the empty middle.
  - `reversal`: two columns of boxes in reverse order. Each two edges of a block cross in each drawing, so the least count of crossings is known.
  - `treemap`: a rectangle that cuts divide into boxes of many sizes. A cut is 1 unit wide, so no route can keep its free space.
  - `macro-pins`: large blocks with a row of near pins on each side. A net starts on any side, so many nets go around their own block.
  - `random-blocks`: blocks in random cells of a grid, as the random maps of the path finding benchmarks. An edge exists only when free cells join its ends.
- The record `packages/core/scripts/data/family-order/record.json` tells why a family of batch 9 went in. It has the order of the routers on each family, and the distance of two orders.
  A candidate goes in when its distance to the nearest family is above the median of the families before it. Six of the 14 candidates stayed out: five below the limit, and one above the size of a batch.
- The record `packages/core/scripts/data/family-order/batch-10.json` ranks the 9 candidates of batch 10. It takes the reads of the 45 families from the record of batch 9.
  - The limit went up from 0.091 to 0.1154, because the families of batch 9 are far from each other. At their first defaults, no candidate was above it. The farthest was `treemap`, at 0.0957. The record of this first read is `batch-10-first.json`.
  - The limit did not change. A genetic search then chose other defaults for the four farthest candidates, on the seeds 100 to 103. The records are in `scripts/data/family-hard`.
  - The best case of `random-blocks` had 2 blocks in 200 cells. Thus its defaults are the best case with 10% of blocks or more, as in the maps of the benchmark.
  - On the 20 seeds from 0, the distances are 0.527 for `treemap`, 0.350 for `macro-pins`, 0.303 for `random-blocks` and 0.193 for `uneven-gaps`. A batch has 3 families, so `uneven-gaps` is the first candidate of the next batch.
  - The chosen boards are small, with 2 to 19 boxes. Larger boards of `random-blocks` are near a known family. The best case with 40 or more boxes, 40 or more edges and 10% of blocks is row 49 of its search. It has the distance 0.107 on the seeds of the search, and 0.084 on 20 other seeds.
- The record `packages/core/scripts/data/family-breaks/record.json` counts the boards on which a router breaks a hard rule, for each candidate and each router. Its module has the predictions and their results.
  - On `treemap` and on `random-blocks`, `straight` and `plugs` break a rule on 20 of 20 boards. No other router breaks one on the three families.
  - Two candidates that stayed out show faults. On `import-graph`, 13 routers that share ways go through a frame on 20 of 20 boards, and `seams` gives no route to some edges.
  - On `service-map`, the counts of a level of `sections` do not add up on 5 of 20 boards. No family of the generator shows this fault at its first 5 seeds.
- A new weekly family goes at the end of `WEEKLY_FAMILIES`. A new screen set is a separate item.

The manifest of a corpus is `corpus.json`. `corpusManifest` writes it.

```json
{
  "schema": "layout-corpus/1",
  "corpus": "screen-v1",
  "specs": [{ "generator": "fixture", "version": 1, "params": { "kind": "uniform", "nodes": 10, "edgesPerNode": 1.5 }, "seeds": [1, 1010, 2019] }],
  "inputs": [{ "id": "screen-v1/tiny-uniform/s0", "hash": "979d6f758b35b32e", "cell": { "edgeShape": "random", "ports": "free" } }]
}
```

### The cells

`cell` names the cell of an input in the taxonomy, with one value for each dimension. The coverage of a corpus comes from these cells.

| Dimension | Values |
|---|---|
| `containerSize` | `fixed`, `freeHeight`, `freeWidth`, `freeAspect`, `freeArea` |
| `containerShape` | `rect`, `convex`, `polygon`, `circle`, `ellipse`, `holes` |
| `obstacles` | `none`, `center`, `scattered`, `wall`, `corridors`, `touching`, `edge` |
| `sizes` | `identical`, `uniform`, `heavyTail`, `bimodal`, `extremeAspect`, `nearIdentical` |
| `count` | `1`, `10`, `100`, `1k`, `10k` |
| `mode` | `offline`, `online`, `incremental` |
| `edgeDensity` (routing) | `sparse`, `medium`, `dense`: approximately 0.5, 1.5 and 4 edges for each box |
| `edgeShape` (routing) | `random`, `clustered`, `hubChain`, `longRange`, `tree`, `bundled` |
| `groups` (routing) | `none`, `flat`, `nested` |
| `ports` (routing) | `free`, `sides`, `fixed` |
| `itemShape` | `rect`, `polygon`, `circle`, `free`, `mixed`. A cell without it has rectangles. |

No input of `screen-v1` declares groups, thus each one has `groups` set to `none`. The clusters of the positions show in `edgeShape`.

#### The coverage of the cells

`cellCoverage` of `bench/screen/cell-coverage.ts` counts the inputs of each value over the screen sets. A test compares this table with the function.

| Dimension | Inputs of each value |
|---|---|
| `edgeDensity` | `sparse` 158, `medium` 1167, `dense` 80 |
| `edgeShape` | `random` 351, `clustered` 690, `hubChain` 101, `longRange` 103, `tree` 40, `bundled` 120 |
| `groups` | `none` 1335, `flat` 10, `nested` 70 |
| `ports` | `free` 1172, `sides` 10, `fixed` 233 |
| `obstacles` | `none` 1355, `center` 10, `scattered` 10, `wall` 10, `corridors` 10, `touching` 10, `edge` 10 |
| `itemShape` | `rect` 1385, `polygon` 10, `circle` 10, `mixed` 10 |
| `count` | `1` 10, `10` 411, `100` 981, `1k` 10, `10k` 3 |
| `sizes` | `identical` 10, `uniform` 283, `heavyTail` 10, `bimodal` 50, `extremeAspect` 50, `nearIdentical` 10 |
| `mode` | `offline` 1195, `online` 100, `incremental` 120 |

- Before [`screen-v7`](#the-screen-set-screen-v7), no input had an obstacle, a flat group, a plug with only a side, or a shape.
- Before [`changes-v1`](#the-change-sequences-changes-v1), no input was a step of a change sequence.
- Before [`screen-v8`](#the-screen-set-screen-v8), no input declared boxes of one size, nearly equal sizes or a heavy tail.
- Before [`counts-v1`](#the-counts-counts-v1-and-counts-10k-v1), no input had 1 box or 1000 boxes. The dense board of [`SCALE.md`](research/SCALE.md) is outside the screen sets.
- Before [`online-v1`](#the-online-sequences-online-v1), no input was a step of an online sequence. A router gets the boxes that are there, and it does not see the boxes that come later.
- Each value has inputs. A new value of the taxonomy gives a new gap, and a test shows it.
- Some boards have boxes of one size, but their families do not declare `sizes`. The function reads only the declared cells.

### The shared generator `rect-scattered`

The two repositories check their pipelines with one shared generator. The shared family `RECT_SCATTERED` of the contract makes it, and highways has no copy. The old function `rectScattered` uses the shared family. Packing gives its steps in its `FORMAT.md`. A test pins these hashes for `{ "count": 40 }`:

| Seed | Container | Obstacles | `hash` |
|---|---|---:|---|
| 1 | 970 by 705 | 4 | `f5f5c51d1560e41c` |
| 2 | 733 by 437 | 7 | `cfd6ef0ef232aaa3` |
| 3 | 871 by 554 | 8 | `d1638f2406360b2e` |

The check value of the step seed: `fnv1a32("1:container")` is `3139901265`.

## The record: `layout-record/1`

Each run writes one line of JSON Lines: one line for each strategy, input and seed. `screen` gives the records, and `recordLines` writes them.

```json
{
  "schema": "layout-record/1",
  "stage": "route",
  "step": "router",
  "strategy": "corners",
  "options": {},
  "corpus": "screen-v1",
  "input": "screen-v1/tiny-uniform/s0",
  "inputHash": "979d6f758b35b32e",
  "set": "screen-v1",
  "seed": 0,
  "nodes": 10,
  "edges": 15,
  "measures": { "route.crossings": 8, "route.detour.median": 1.029 },
  "hard": { "complete": 0, "no-pass-through": 0, "same-twice": 0 },
  "tolerance": { "through": 0.5 },
  "deterministic": true,
  "prediction": "p-2026-10-27-corners",
  "ms": 1.8,
  "msRuns": [1.8, 1.1],
  "commit": "3fce85d",
  "outputHash": "0f3c9a51be72d846",
  "env": {
    "node": "v26.0.0",
    "os": "linux",
    "arch": "x64",
    "runner": "ubuntu-latest",
    "cpu": "AMD EPYC 7763 64-Core Processor",
    "cpus": 4,
    "mode": "process",
    "context": "ci"
  }
}
```

- `stage` is `pack`, `route` or `joint`. The screen of `highways` writes `route`.
- `step` is the step of the strategy: `router`, `highway`, `curve` or `group`. The screen of the step `highway` also writes the records of the base routers, with the step `router`.
- `options` holds the defaults of the strategy with the options of the call. A function is the text `function:<name>`.
- `corpus` and `set` name the screen set. `inputHash` is the `hash` of the input file. Thus a result stays comparable after the corpus grows.
- `nodes` counts the boxes and the obstacles of the input.
- `measures` holds the measures of the table below. A measure without a finite value is not in the record.
- `hard` counts the breaks of each hard rule. A good run has 0 for each rule.
- `tolerance` gives the tolerance of each hard rule of the run. It is a field next to `hard`, so `hard` holds only counts. The defaults are `overlap` 0.001 and `through` 0.5. A record of a packer writes `overlap`, and a record of a router writes `through`.
- `deterministic` is `true` when two runs of the same input give the same output. The screen runs each input two times.
- The contract 0.3 gives `deterministic` the value `null` on a skipped record. `parseLayoutRecord` also reads an old skipped record with `true` as `null`. The core writes only `true` or `false`, and a reader of the core counts a `null` as not deterministic.
- `ms` is the time of the run. It is not a measure. Only the times of CI compare.
- `msRuns` is optional. It holds the time of each timed repeat, in the order of the runs. `ms` is their median, or the larger middle time of an even count.
- The screen times each router two times, so `ms` is the larger time. The steps `group` and `curve` time one run, and their records have no `msRuns`.
- `env` is optional. It holds the computer of the run: `node`, `os`, `arch`, `runner`, `cpu` and `cpus`, the count of the processors. `mode` and `context` tell how the run was timed.
- `runner` comes from `BENCH_RUNNER`, else from `RUNNER_NAME`. A computer without them is `local`. Two times compare only with the same `cpu` and the same `mode`.
- A skipped record has no `msRuns` and no `env`. A record from before these fields has neither.
- `skipped` gives the reason when a strategy did not run, for example an input over its `maxNodes`. Then the record has no measures.
- `outputHash` is optional: the hash of the output in the highways form (ACTIVATION), with the routes sorted by the id of their edge. Two records with the same `outputHash` have the same output.
- `trace` holds the trace measures of the run, as `{ id, measures }`. The screen writes the own move count of a strategy as `move.<name>`, for example `move.powerEdge`.

### The output hash

`outputHash(value, { grid })` gives the first 16 hex characters of `sha256Hex(canonicalJson(value))`. The core imports it from the contract, and `bench/screen/activation.ts` exports it again.

- Each number goes to the nearest step of the grid, and -0 becomes 0. The default grid is `RECORD_EPS`, and the grid 0 keeps the exact numbers.
- `NaN` and an infinite number cause a `RangeError` with the path of the number.
- `canonicalJson` sorts the keys. Thus the order of the keys does not change the hash.
- Each stage has its own form. The highways form of a router is `{ routes, levels, bundles, runs }`, with the routes sorted by edge. The grid is `RECORD_EPS`, so the hash agrees with `round3`.
- A curve record hashes the curves, and a group record hashes the tree and the result.

### The hard rules of the router

| Step | Rules |
|---|---|
| `router` | `complete`, `ends-at-plugs`, `fixed-plugs`, `no-pass-through`, `counts-sum`, `link-ends`, `bundle-trunk`, `run-shared`, `same-twice` |
| `highway` | The rules of `router`, on the routes of `follow` |
| `group` | `sections`, `counts-sum`, `link-ends`, `same-twice` |
| `curve` | `same-twice` |

The rules `no-pass-through` and the overlap of boxes use a tolerance of 0.5 units, `TOLERANCE` in `bench/properties.ts`. A segment goes through a box when a part of it longer than 0.5 is inside the box made smaller by 0.5. A frame that holds an end of the edge does not count, because a route from a node in a frame must leave that frame. `route.through` uses the same rule. Two boxes with a common edge do not overlap. The geometry of the levels uses `1e-6`. A route can not go between two boxes with a common edge. Thus the boxes of a packed input break `no-pass-through` when an edge must pass between them.

The measure `through` of the link faults reads the true shape of a node with a `shape`. After the box test, it calls `segmentThroughShape` of `layout-contract`.

- A circle reads its disc, made smaller by 0.5. Each other kind reads the bounding box of its shape.
- The split into `unavoidable` and `avoidable` reads `shapesOverlap` of the contract when a box has a shape.
- The hard rule `no-pass-through` reads the box, because the routers read only the box. The option `trueShapes` of `corners` reads the shape, so [its routes](research/SHAPES.md) do not fit this rule.
- Without shapes, `through` gives the count of `countLinksThroughShapes` of the contract. A test pins it on six fixtures and three routers.

This tolerance lies on the same defect that the rule measures. A route up to 0.5 inside a box reads clear under `no-pass-through`, and the field `through` uses the same test. So the band hid the route `e284` of `case-dense-groups`, on `sections` with the margin of the site and with `outSteps: false`. A stop of that route is 0.42 inside `n138`, and the route has no `through`. The site keeps `outSteps` on, and then that route is out of the band.

The independent check `checkRoutes` in `bench/measures/through-check.ts` has no such band. It takes each route and each box as closed shapes, and it shares no code with the rule. A touch is a contact, and two boxes that touch make a wall.

The two tests relate in one direction. A route that breaks the rule has a contact with that box, because the box made smaller lies inside the closed box. A route with a contact can read clear under the rule, and the check gives its class and its depth. The rule and the field `through` stay as they are.

The script `packages/core/scripts/through-check.ts` writes the record `through-check/8`. Its list `rows` holds each router. The controls `straight` and `plugs` mark `through` since UNMARKED-THROUGH, so `rows` holds them too. The field `controls` names them. They make no highways, so they have no row of `lanes`.

The schemas `through-check/5` and `through-check/6` kept the two controls in the list `unmarkedRows`, because their routes had no `through`. Its fields `unmarked` and `unmarkedNote` named them.

The field `depthEps` is the depth that reads as 0, with the value of `EPS`. The schemas before `through-check/8` had no such tolerance. In them, a depth of 6e-14 gave the class `band` and not `wall`, so the counts of these two classes do not compare.

The router `sections-site` has the settings of the examples page, with `outSteps` on. The router `sections-site-no-ladder` has the same settings with `outSteps: false`, and no drawing uses it. Each is a report row.

A row with the view `lanes` opens each shared segment. The compare page draws that form. The examples page starts with no segment open, so its first drawing has the view `routes`.

A row with the view `lanes` also tells what the room of each way does. Its fields:

- `outOfRoom` counts the lanes with that mark.
- `deepUnmarked` counts the lanes of class `deep` with no mark.
- `silentLanes` counts the flagged lanes with no mark, on an edge that its closed route does not flag.
- `laneLength` and `laneBends` sum the shape of the lanes.
- `fullLength` and `fullBends` sum the same lanes with no room.
- `laneCrossings` and `fullCrossings` count the crossings of the board with the lanes, with the room and with no room. The room adds crossings, because each way has its own width.
- `bySeed` holds one entry for each board. It has `laneCrossings` and `fullCrossings`, `polyline` and `painted`, and the four counts of the bundles.
- `polyline` and `painted` are the fields of `PairSplit`, for the polylines and for the sampled `highway` curves of the whole board. `points` and `beforePoints` are crossing points. `pairs` and `beforePairs` are pairs of edges. `added` and `lost` are the pairs that cross on one side only. A crossing point counts once for each pair of edges. So `points` can be over the count of `measureQuality`, because `measureQuality` keeps one copy of each drawn segment.
- `bundleCounter` is the value of `BUNDLE_COUNTER`, the version of the two counts below. The schema `through-check/4` has no such field and holds version 1, so its counts do not compare with these.
- `paintCounter` is the value of `PAINT_COUNTER`, the version of `crossingPairs`. Version 2 reads the lines on the grid of the tolerance `EPS`. The schemas before `through-check/6` have no such field and hold version 1, so their fields `polyline` and `painted` do not compare with these.
- `bundleBody` and `bundleEnds` are `crossings` and `endCrossings` of `measureHighways`, with the room. `fullBundleBody` and `fullBundleEnds` are the same counts with no room. These counts hold only two lanes of one bundle.

The gate fails when `deepUnmarked` or `silentLanes` is over 0 on a row. It also compares the classes of the site settings with a stated list, and that list makes no claim. A flagged lane on a closed route that the record flags too is a contact of the route, not of the lanes.

An inner route marks `through` against the boxes of its room: the children of its frame, except the nodes that hold an end. The walls of the room are no boxes of the board, so `through` does not name them. The boards `frame-rows+inner` and `frame-rows+inner12` hold the inner routes, with 10 seeds each, because no family has an inner route at its defaults. The fields `innerMarked`, `innerFlagged`, `innerFalse` and `innerUnnamed` count them.

The class `spike` reads the shape of a route, not a contact. The first leg goes in, and the next leg comes back by more than a right angle. `spikeEnds` reads the legs, so the test holds on both axes and at each wall. A curve of small legs reads no spike, so the row of `corners-smooth` is outside that claim. The gate fails at 1 inner route with the shape. The outer routes have the shape too, from a plug that faces away from the way. That cause is separate, so the record holds those rows with no claim.

The record [`outer-hook.json`](research/outer-hook.json) gives the cause of each outer route with the shape, on 144 boards of the registry. The script is `packages/core/scripts/outer-hook.ts`.

| Router | Routes | Hooks | Fixed plug | Close boxes | Shared way | Blocked |
|---|---:|---:|---:|---:|---:|---:|
| `corners` | 8260 | 37 | 7 | 29 | 0 | 1 |
| `trunks` | 8316 | 35 | 5 | 28 | 1 | 1 |
| `shared` | 8316 | 49 | 5 | 29 | 14 | 1 |
| `sections` | 8316 | 132 | 5 | 20 | 106 | 1 |
| `sections-tree` | 8316 | 246 | 4 | 18 | 223 | 1 |
| `corners` with `turnHooks` | 8260 | 2 | 2 | 0 | 0 | 0 |

- **Close boxes.** Two plugs face each other, with less than two margins between the walls. Each first step goes past the other plug, so the way comes back.
- **Shared way.** The plug faces the far end, but the shared way starts on another side of the box. On `sections-tree` this cause gives 223 of the 246 hooks.
- **Fixed plug.** The graph fixes the side, so a router cannot turn the plug. This limit stays.
- **Blocked.** A box closes the front of the plug, so the shortest way goes back around its own box.

The option `turnHooks` of `corners` puts a hooked free plug on the other sides of its box and keeps the best way. It removes each hook at a free plug. The turned routes together get 15 % shorter.
A turned plug has two places on each side: on the line between the two centers, and straight in front of the other center. With only the first place, a route from a long bar starts near the middle of the bar. On the family `bus`, such a route is a third longer than the route with the hook.
The option is off by default, because the routes of the default keep their bytes. The routers with shared ways do not have it, so their hooks stay a limit.
With `smooth`, the round corners split a hook into small legs. The test of the option does not see such a hook, so `corners-smooth` keeps it.

The gate `packages/core/scripts/through-check.test.ts` makes the whole record again and compares it with the file. A stale file fails, and the message gives the command that writes it.
The gate also holds each router of `scored`, on each family of the registry. Its list of contacts with no `through` is 53 routes of class `plug-seam` on `packed-grid`, and no other class or family. No route has a name in `through` that it does not meet.

The packer is exact, so the shared rule `no-overlap` uses the smaller tolerance 0.001. A route is a curve on the line of the margin, so the rule `through` uses 0.5. A route in the margin of a box, outside the box, is a soft measure, not a break. The joint corpus keeps the packed inputs with a gap of 0 and no margin as a stress cell. On them, the rule `through` is expected to break. Each other joint input has a margin and a gap larger than 0.

The [measure note](research/MEASURES.md) tells each rule. The rule `sections` counts a tree that the router refuses. The proposed rules of MEAS0 are measures: `route.curve.rule.*` and `route.level.nesting`.

### The hard rules of the packer

A record of a packer counts the breaks of `no-overlap`, `in-container`, `locked-kept` and `complete`. The `FORMAT.md` file of `packing` defines them. They follow `layout-contract` 0.2.0:

- A locked box without a placement breaks only `locked-kept`. It does not break `complete`. It stays at its input position for `no-overlap` and `in-container`.
- A locked box moves when a coordinate changes by more than `RECORD_EPS`.
- A locked box without a position in the input is a bad input, not a break. `checkInput` of the contract refuses it.

## The shared contract

The package `@mark1russell7/layout-contract` holds the shared types of the two formats, the turn rule, the tolerances and the hard rules of the packer. The core has the contract (0.2.6 or later) as its one run-time dependency. The core imports the shared constants and functions from it. The core keeps a function only when the contract has no equal function. The test `bench/screen/contract.test.ts` examines the fit of the types of `forms.ts` to the types of the contract. It also examines the `screen-v1` inputs and a record with the rules of the contract, and it compares `TOLERANCE` with `DEFAULT_TOLERANCE.through`.

The test also checks that [the floors](PROMOTION.md#the-floors) has no row of a `joint.*` or a `pack.*` measure. `JOINT_MEASURES` of the contract and `MEASURE_SPECS` of `packing` give these floors.

`inputGraph` reads only the fields of `RouteInput`: `id`, `boxes`, `obstacles` and `edges`. Thus a contract input, for example the result of `applyPack`, goes to the router.

Each open gap has a `@ts-expect-error` with its id. When a gap closes, `pnpm typecheck` fails. Then remove the directive, and mark the gap as closed.

| Id | Gap | Direction | Status |
|---|---|---|---|
| G1 | The `side` of a port is optional in `highways`, because the router picks a side. The contract needs a `side`. | `highways` to the contract | Closed by the contract 0.2.0: `side` is optional. |
| G2 | A router input has no `container`. The contract needs one. | `highways` to the contract | Closed by the contract 0.2.0: `container` is optional, and `toPackInput` gives `{ fixed: "none" }`. |
| G3 | The change `packed` is not in the contract. | `highways` to the contract | Closed by the contract 0.2.0. |
| G4 | `locked` is a boolean in the contract and only `true` in `highways`. | The contract to `highways` | Closed: `locked` is a boolean in `highways`. |
| G5 | `set`, `family`, `seed`, `source`, `hash` and `edges` are optional in the contract. `inputGraph` needs them. | The contract to `highways` | Closed: `inputGraph` takes a `RouteInput`. |
| G6 | `ms` is optional in a contract record. `highways` needs it. | The contract to `highways` | Closed by the contract 0.2.0: `ms` is necessary. |
| G7 | `highways` has no `margin` or `turnable` on a box, and no `inset` or `aspectWeight` on a container. | The contract to `highways` | Closed: `highways` has the four fields. The router reads `margin`, and it ignores the other three. |
| G8 | The contract has no `data` on a box, no `generator`, `cell` or `step` on an input, and no `skipped` on a record. | `highways` to the contract | Closed by the contract 0.2.0. The `containerSize` values of `highways` are the values of the contract. |
| G9 | `highways` has no constant for the epsilon of a file. `round3` rounds to 0.001, the value of `RECORD_EPS`. | Both | Closed: `RECORD_EPS` of `bench/screen/hash.ts` has the value of the contract, and the test compares them. |
| G10 | The contract 0.2.1 has no `compareMeasure` and no `minEffectOf`. `highways` has its own copy in `bench/screen/compare.ts`, and a test compares the copy with [the per-input classification](PROMOTION.md#the-per-input-classification). | The contract to `highways` | Closed by the contract 0.2.2. Since PORTFOLIO-FIT, `highways` imports the two functions from the contract. The label type is `Verdict` of the contract. |
| G11 | The contract record has no `trace`. `highways` writes the move counts there (ACTIVATION), and `RecordTrace` has the form of `StageTrace` of the contract. | `highways` to the contract | Closed by the contract 0.13.0: a record has the optional field `trace`. |

## The predictions

Each prediction is written before its run. The predictions are a JSON Lines file, and a commit adds it before the run starts.

```json
{ "schema": "layout-prediction/1", "id": "p-2026-10-27-corners", "strategy": "corners", "set": "screen-v1", "input": "screen-v1/tiny-uniform/s0", "measure": "route.crossings", "expected": 8, "op": "<=", "reason": "The same board as before." }
```

- A prediction without `input` is about the median of the measure over the set.
- Without `op`, a measure where lower is better gets `<=`, and the other measures get `>=`.
- A record names the first prediction with its strategy, its set and its input in `prediction`.
- The summary of the screen gives each prediction with the measured value, and tells if the value meets it.

## The measures of the router

The names are lowercase, with a dot after the stage. `MEASURES` exports this table. The key is the key in the values of `runSuite` and `compareStep`.

The column "Range" gives `min` and `max` of the row. `RANGES` gives them by the unit, or by the key for a row with its own range.

The column "Placement" tells if the positions of the boxes alone move the value, with the same router.

- "yes": the value compares only between runs on the same input. The crossings, the clearance and the groups of the far view are examples.
- "no": the measure scores the routes or the curves for a fixed placement. A joint harness can compare the value between placements.

| Name | MEAS0 | Key | Unit | Range | Better | Placement |
|---|---|---|---|---|---|---|
| `route.crossings` | R1 | `R1.crossings` | count | 0 or more | lower | yes |
| `route.crossings.per-edge` | R1 | `R1.perEdge` | count for each edge | 0 or more | lower | yes |
| `route.crossings.estimated` | R1 | `R1.estimated` | share | 0 to 1 | lower | yes |
| `route.crossings.low` | R1 | `R1.low` | count | 0 or more | lower | yes |
| `route.crossings.high` | R1 | `R1.high` | count | 0 or more | lower | yes |
| `route.crossings.pairs` | R1 | `R1.pairs` | count | 0 or more | lower | yes |
| `route.crossings.pairs.estimated` | R1 | `R1.pairsEstimated` | share | 0 to 1 | lower | yes |
| `route.crossings.pairs.low` | R1 | `R1.pairsLow` | count | 0 or more | lower | yes |
| `route.crossings.pairs.high` | R1 | `R1.pairsHigh` | count | 0 or more | lower | yes |
| `route.crossings.pairs.contact-sampled` | R1 | `R1.pairsContactSampled` | share | 0 to 1 | lower | yes |
| `route.crossing-angle.mean` | R2 | `R2.angle` | share | 0 to 1 | higher | yes |
| `route.crossing-angle.min` | R2 | `R2.min` | degrees | 0 to 90 | higher | yes |
| `route.bends` | R3 | `R3.bends` | count for each route | 0 or more | lower | no |
| `route.turn.mean` | R4 | `R4.turn` | half turns for each route | 0 or more | lower | no |
| `route.turn.max` | R4 | `R4.max` | degrees | 0 to 180 | lower | no |
| `route.detour.median` | R5 | `R5.median` | ratio | 1 or more | lower | no |
| `route.detour.q95` | R5 | `R5.q95` | ratio | 1 or more | lower | no |
| `route.detour.mean` | R5 | `R5.mean` | ratio | 1 or more | lower | no |
| `route.length` | R5 | `R5.length` | units | 0 or more | lower | yes |
| `route.detour.max` | R6 | `R6.worstDetour` | ratio | 0 or more | lower | no |
| `route.backtrack` | R7 | `R7.backtrack` | share | 0 to 1 | lower | no |
| `route.clearance.mean` | R8 | `R8.clearance` | units | 0 to 40 | higher | yes |
| `route.clearance.tight` | R8 | `R8.tight` | share | 0 to 1 | lower | yes |
| `route.through` | R9 | `R9.through` | count | 0 or more | lower | yes |
| `route.plug-angle` | R10 | `R10.plugAngle` | degrees | 0 to 180 | lower | no |
| `route.plug-spacing.min` | R11 | `R11.min` | share | 0 to 1 | higher | yes |
| `route.plug-spacing.q05` | R11 | `R11.q05` | share | 0 to 1 | higher | yes |
| `route.outside` | R13 | `R13.outside` | count | 0 or more | lower | no |
| `route.inflections` | R15 | `R15.inflections` | count for each route | 0 or more | lower | no |
| `route.lane.separation` | R12 | `R12.share` | share | 0 to 1 | lower | yes |
| `route.orthogonality` | R14 | `R14.share` | share | 0 to 1 | higher | no |
| `route.balance.cv` | R16 | `R16.cv` | no unit | 0 or more | lower | yes |
| `route.balance.low` | R16 | `R16.low` | share | 0 to 1 | lower | yes |
| `route.no-graph` | R17 | `R17.noGraph` | count | 0 or more | lower | yes |
| `route.row.fit` | R18 | `R18.fit` | share | 0 to 1 | higher | yes |
| `route.row.gap` | R18 | `R18.gap` | no unit | 0 or more | higher | yes |
| `route.row.corner` | R18 | `R18.corner` | count | 0 or more | lower | yes |
| `route.ink` | R1 | `ink` | units | 0 or more | lower | yes |
| `route.bundle.ink-saved` | B1 | `B1.inkSaved` | share | 0 to 1 | higher | no |
| `route.overlap.share` | B11 | `B11.share` | share | 0 to 1 | lower | no |
| `route.overlap.peak` | B11 | `B11.peak` | count | 0 or more | lower | no |
| `route.bundle.ambiguity` | B4 | `B4.ambiguity` | share | 0 to 1 | lower | no |
| `route.bundle.reach` | B4 | `B4.reach` | share | 0 to 1 | lower | no |
| `route.bundle.share` | B2 | `B2.share` | share | 0 to 1 | higher | no |
| `route.bundle.purity` | B13 | `B13.purity` | share | 0 to 1 | higher | no |
| `route.bundle.stretch.median` | B3 | `B3.median` | ratio | 0 or more | lower | no |
| `route.bundle.stretch.q95` | B3 | `B3.q95` | ratio | 0 or more | lower | no |
| `route.bundle.merge-angle.max` | B6 | `B6.max` | degrees | 0 to 180 | lower | no |
| `route.bundle.stretch.max` | B3 | `B3.max` | ratio | 1 or more | lower | no |
| `route.bundle.stretch.model.max` | B3 | `gap.stretch` | ratio | 1 or more | lower | no |
| `route.bundle.gap-closed.mixed` | B10 | `gap.mixed` | share | 0 to 1 | lower | no |
| `route.bundle.gap-closed` | B10 | `gap` | ratio | any value | higher | no |
| `route.bundle.gap-closed.cap` | B10 | `gap.cap` | ratio | 1.1 to 1.5 | lower | no |
| `route.bundle.gap-closed.collection` | B10 | `gap.collection` | ratio | any value | higher | no |
| `route.bundle.gap-closed.cap.collection` | B10 | `gap.cap.collection` | ratio | 1.1 to 1.5 | lower | no |
| `route.bundle.gap-closed.all` | B10 | `gap.all` | ratio | any value | higher | no |
| `route.bundle.gap-closed.cap.all` | B10 | `gap.cap.all` | ratio | 1.1 to 1.5 | lower | no |
| `route.bundle.lane-crossings` | B5 | `B5.crossings` | count | 0 or more | lower | no |
| `route.bundle.lane-breaks` | B5b | `B5b.breaks` | count | 0 or more | lower | no |
| `route.bundle.lane-crossings.all` | B5b | `B5b.crossings` | count | 0 or more | lower | no |
| `route.bundle.occupied-area` | B7 | `B7.ratio` | ratio | 0 or more | lower | no |
| `route.bundle.runs` | B8 | `B8.runs` | count | 0 or more | lower | no |
| `route.bundle.run-edges.median` | B8 | `B8.median` | count | 0 or more | higher | no |
| `route.bundle.run-edges.max` | B8 | `B8.max` | count | 0 or more | higher | no |
| `route.bundle.lane-fidelity.median` | B9 | `B9.median` | ratio | 0 or more | lower | no |
| `route.bundle.lane-fidelity.max` | B9 | `B9.max` | ratio | 0 or more | lower | no |
| `route.lane.area` | M1 | `M1.area` | ratio | 1 or more | lower | no |
| `route.lane.through` | M4 | `M4.laneThrough` | count | 0 or more | lower | yes |
| `route.lane.area.open-gaps` | M1 | `M1.openGaps` | ratio | 0 or more | lower | yes |
| `route.lane.through.lanes-only` | M4 | `M4.laneOnly` | count | 0 or more | lower | yes |
| `route.ink.floor-ratio` | W1 | `W1.ratio` | ratio | 0 or more | lower | no |
| `route.tracing.median` | W4 | `W4.median` | no unit | 0 or more | lower | yes |
| `route.tracing.q95` | W4 | `W4.q95` | no unit | 0 or more | lower | yes |
| `route.ink.hot-spots` | W5 | `W5.peak` | ratio | 0 or more | lower | no |
| `route.monotone` | W6 | `W6.share` | share | 0 to 1 | higher | no |
| `route.bundle.badge-overlaps` | P1 | `P1.overlaps` | count | 0 or more | lower | yes |
| `route.bundle.loops` | P2 | `P2.loops` | count | 0 or more | higher | no |
| `route.bundle.loop-share` | P2 | `P2.tolerance` | share | 0 to 1 | higher | no |
| `route.alignment` | P3 | `P3.share` | share | 0 to 1 | lower | no |
| `route.room.order` | M2 | `M2.order` | count | 0 or more | lower | no |
| `route.room.displacement` | M3 | `M3.displacement` | no unit | 0 or more | lower | no |
| `route.room.distortion` | M5 | `M5.stress` | share | 0 to 1 | lower | no |
| `route.symmetry` | H3 | `H3.share` | share | 0 to 1 | higher | yes |
| `route.order.crossings` | W3 | `W3.crossings` | IQR over the median | 0 or more | lower | yes |
| `route.order.detour` | W3 | `W3.detour` | IQR over the median | 0 or more | lower | yes |
| `route.order.ink-saved` | W3 | `W3.inkSaved` | IQR over the median | 0 or more | lower | yes |
| `route.order.ink` | W3 | `W3.ink` | IQR over the median | 0 or more | lower | yes |
| `route.order.changed` | W3 | `W3.changed` | share | 0 to 1 | lower | yes |
| `route.order.poa` | W3 | `W3.poa` | ratio | 0 or more | lower | yes |
| `route.stability.mean` | Z10 | `Z10.mean` | W | 0 or more | lower | no |
| `route.stability.max` | Z10 | `Z10.max` | W | 0 or more | lower | no |
| `route.stability.moved` | Z10 | `Z10.moved` | share | 0 to 1 | lower | no |
| `route.stability.base.mean` | Z10 | `Z10.base.mean` | W | 0 or more | lower | no |
| `route.stability.base.max` | Z10 | `Z10.base.max` | W | 0 or more | lower | no |
| `route.stability.base.moved` | Z10 | `Z10.base.moved` | share | 0 to 1 | lower | no |
| `route.stability.edits.mean` | Z10 | `Z10.edits.mean` | W | 0 or more | lower | no |
| `route.stability.edits.moved` | Z10 | `Z10.edits.moved` | share | 0 to 1 | lower | no |
| `route.stability.highway-churn` | Z10 | `Z10.churn` | share | 0 to 1 | lower | no |
| `route.stability.highway-ids` | Z10 | `Z10.ids` | share | 0 to 1 | higher | no |
| `route.stability.move.gain` | Z11 | `Z11.gain` | no unit | 0 or more | lower | no |
| `route.stability.move.spill` | Z11 | `Z11.spill` | share | 0 to 1 | lower | no |
| `route.stability.move.others` | Z11b | `Z11b.others` | units of the board | 0 or more | lower | no |
| `route.stability.move.own` | Z11b | `Z11b.own` | no unit | 0 or more | lower | no |
| `route.stability.seed.mean` | Z12 | `Z12.mean` | W | 0 or more | lower | no |
| `route.stability.seed.moved` | Z12 | `Z12.moved` | share | 0 to 1 | lower | no |
| `route.stability.highway-flicker` | Z13 | `Z13.flicker` | count for each edge | 0 or more | lower | no |
| `route.level.nesting` | Z6 | `level-nesting` | count | 0 or more | lower | no |
| `route.level.link-ends` | Z2 | `Z2.linkEnds` | count | 0 or more | lower | no |
| `route.level.link-agreement` | Z9 | `Z9.mean` | no unit | 0 or more | lower | yes |
| `route.level.through` | Z3 | `Z3.through` | count | 0 or more | lower | yes |
| `route.level.link-length` | Z3 | `Z3.length` | units | 0 or more | lower | yes |
| `route.level.far-items` | Z4 | `Z4.farItems` | count | 0 or more | lower | yes |
| `route.level.position` | Z7 | `Z7.position` | no unit | 0 or more | lower | yes |
| `route.level.order` | Z8 | `Z8.order` | no unit | -1 to 1 | higher | yes |
| `route.level.counts-sum` | Z1 | `Z1.countsSum` | count | 0 or more | lower | no |
| `route.level.ratio.max` | Z5 | `Z5.max` | ratio | 0 or more | lower | yes |
| `route.level.ratio.spread` | Z5 | `Z5.spread` | no unit | 0 or more | lower | yes |
| `route.level.thin-lanes` | W7 | `W7.thin` | share | 0 to 1 | lower | yes |
| `route.level.wide-link-growth` | P4 | `P4.growth` | no unit | 0 or more | lower | yes |
| `route.group.modularity` | G1 | `G1.modularity` | no unit | -0.5 to 1 | higher | yes |
| `route.group.cut` | G2 | `G2.cut` | share | 0 to 1 | lower | yes |
| `route.group.balance` | G6 | `G6.balance` | share | 0 to 1 | higher | yes |
| `route.group.tree-cost` | G8 | `G8.treeCost` | share | 0 to 1 | lower | yes |
| `route.group.stability` | G9 | `G9.ari` | no unit | -1 to 1 | higher | yes |
| `route.group.fill` | G4 | `G4.fill` | share | 0 to 1 | higher | yes |
| `route.group.overlaps` | G5 | `G5.overlaps` | count | 0 or more | lower | yes |
| `route.group.silhouette` | G7 | `G7.silhouette` | no unit | -1 to 1 | higher | yes |
| `route.curve.c1.max` | C1 | `C1.max` | degrees | 0 to 180 | lower | no |
| `route.curve.c1.share` | C1 | `C1.share` | share | 0 to 1 | lower | no |
| `route.curve.c2.median` | C2 | `C2.median` | no unit | 0 or more | lower | no |
| `route.curve.c2.max` | C2 | `C2.max` | no unit | 0 or more | lower | no |
| `route.curve.c3.median` | C3 | `C3.median` | no unit | 0 or more | lower | no |
| `route.curve.c3.q95` | C3 | `C3.q95` | no unit | 0 or more | lower | no |
| `route.curve.c4.median` | C4 | `C4.median` | no unit | 0 or more | lower | no |
| `route.curve.c4.q95` | C4 | `C4.q95` | no unit | 0 or more | lower | no |
| `route.curve.c11.mean` | C11 | `C11.mean` | count for each route | 0 or more | lower | no |
| `route.curve.c11.max` | C11 | `C11.max` | count | 0 or more | lower | no |
| `route.curve.c8.median` | C8 | `C8.median` | no unit | 0 or more | lower | no |
| `route.curve.c8.max` | C8 | `C8.max` | no unit | 0 or more | lower | no |
| `route.curve.c5.peak` | C5 | `C5.peak` | curvature times the unit of the board | 0 or more | lower | no |
| `route.curve.c6.length` | C6 | `C6.length` | ratio | 0 or more | lower | no |
| `route.curve.rule.clear` | C7 | `curve-clear` | count | 0 or more | lower | no |
| `route.curve.rule.ends` | C10 | `curve-ends` | count | 0 or more | lower | no |
| `route.curve.rule.g1` | C1 | `curve-g1` | count | 0 or more | lower | no |
| `route.curve.rule.simple` | C9 | `curve-simple` | count | 0 or more | lower | no |

`route.stability.*` compares the routes after the small change of `changeGraph`. `route.stability.base.*` compares the routes of a variant with the routes of its base input.

The screen adds the bundle measures for each router record:

- `route.bundle.share` (B2) is the share of the edges that share a way. Such an edge is in a run, in a bundle of two edges or more, or on a shared segment.
- `route.bundle.purity` (B13) is the mean share of the largest group on a shared segment, by length. An edge without a group does not count.
- `route.bundle.stretch.*` (B3) is the length of each route divided by the length of the route of `corners` on the same input. The record gives the median and the `0.95` quantile.
- `route.bundle.merge-angle.max` (B6) is the largest turn of a route where it joins or leaves a shared segment, in degrees.

Since MEAS3A, the screen also adds these measures for each record of the steps `router` and `highway`. `docs/research/MEASURES.md` gives the exact forms.

- `route.lane.separation` (R12) is the share of the ink within 4 units of a parallel leg of another edge.
- `route.orthogonality` (R14) is the share of the length on legs within 1° of an axis.
- `route.bundle.lane-crossings` (B5) counts the pairs of edges whose lane order flips from one shared segment to the next.
- `route.bundle.lane-breaks` (B5b) counts the pairs of edges whose lane order is against the side where their routes part.
- `route.bundle.lane-crossings.all` (B5b) counts the crossings of the lanes along the common ways of the routes, with the two ends of each way.
- `route.bundle.occupied-area` (B7) divides the grid cells that the routes touch by the cells that straight lines touch.
- `route.bundle.runs` and `route.bundle.run-edges.*` (B8) give the shared segments, and the median and the most edges of each. A result without a shared segment has no `route.bundle.runs`.
- `route.bundle.lane-fidelity.*` (B9) divides the Fréchet distance of each lane and its route by half the width of its run.
- `route.lane.area` (M1) and `route.lane.through` (M4) open the lanes of the result at the width 4, without `openGaps`.
- A whole strategy can move the boxes. The measures of its routes and the hard rules then read the boxes of the output, not the boxes of the input.
- The suite keeps its own `M1.area` and `M4.laneThrough` of the room step.
- `route.level.link-ends` (Z2) is the count of the hard rule `link-ends`. The steps `router`, `highway` and `group` write it. It is inactive, as the list below tells.
- `route.level.link-agreement` (Z9) is the mean Hausdorff distance of each link to the routes of its edges, in units of the board. It needs zoom levels.

Since SCREEN-MEASURES, the screen adds 11 more measures. `docs/research/MEASURES.md` gives the exact forms, and `definition` of `MEASURES` gives a short text of each one.

- `route.curve.c4.*` (C4) is the curvature variation of each curve, and `route.curve.c8.*` (C8) is the Fréchet distance of each curve from its route. The step `curve` writes them.
- `route.group.fill` (G4), `route.group.overlaps` (G5) and `route.group.silhouette` (G7) read the items of the levels. A record with zoom levels gets them.
- `route.level.counts-sum` (Z1) is the count of the hard rule `counts-sum`, as Z2. `route.level.ratio.*` (Z5) needs 2 levels or more.
- `route.symmetry` (H3) is the share of the routes that a mirror or a half turn of the board sends onto a route. Each record with routes gets it.
- `route.room.*` (M2, M3 and M5) compare the board of the output of a whole strategy with the input board. Only the step `whole` writes them.

The screen also adds the measures that the research notes ask for. `docs/research/MEASURES.md` gives their exact forms.

- Each record with routes gets `route.ink.floor-ratio` (W1), `route.tracing.*` (W4), `route.ink.hot-spots` (W5), `route.monotone` (W6) and `route.alignment` (P3).
- `route.bundle.loops` and `route.bundle.loop-share` (P2) need one shared segment. `route.bundle.badge-overlaps` (P1) needs two.
- `route.level.thin-lanes` (W7) and `route.level.wide-link-growth` (P4) need zoom levels with links of two edges or more.
- `route.lane.area.open-gaps` is M1 after each gap opens to its lanes. `route.lane.through.lanes-only` counts the faults of M4 that the routes do not have.
- `route.curve.c11.*` (C11) counts the curvature extrema of each curve. The step `curve` writes it.

**The inactive measures.** The field `inactive` of a row of `MEASURES` gives the reason why each correct output has the same value. A record keeps the value. A guard refuses such a measure, and the promotion does not test it.

- `route.level.counts-sum`, `route.level.link-ends`, `route.level.nesting` and `route.curve.rule.*` count the breaks of a rule. Each correct output has 0. For the first two, the field `hard` of the record gives the verdict.
- `route.crossings.estimated`, `route.crossings.pairs.estimated` and `route.crossings.pairs.contact-sampled` tell how the bench made another measure. They do not score the routes.

`route.order.*` (W3 of MEAS3) is the order fragility of WILD-056. The screen writes it only with the option `shuffles`.

- The screen routes the input again in `shuffles` random orders of the edges.
- Each spread is the interquartile range over the median. A value of 0 is a router that the order of the edges does not move.
- `route.order.changed` is the share of the orders that change one route or more.
- `route.order.poa` is the crossings of the input order divided by the fewest crossings of the random orders.

`route.stability.edits.*` and `route.stability.highway-*` measure a highway strategy over a sequence of edits (BUILD-W2A). The screen writes them only with the option `edits`.

- `highwayEdits` makes `edits` seeded small changes of `changeGraph`, one after the other. The strategy gets the graph and its plan before each edit as `previous`.
- `route.stability.edits.mean` and `route.stability.edits.moved` are the mean Z10 over the edits.
- `route.stability.highway-churn` is the share of the pairs of edges on one highway that come or go over one edit. Only the edges of both graphs count.
- `route.stability.highway-ids` is the share of the matched highways that keep their id over one edit. Two highways match when the Jaccard index of their edges is 0.5 or more.

## The measures of the packer

The packer measures are the measures of `packing`. Its [measure note](https://github.com/metrograph-labs/packing/blob/main/docs/MEASURES.md) is the source. This table is a copy for the joint harness.

| Name | Unit | Better | Where |
|---|---|---|---|
| `pack.area` | square units of the input | lower | each input |
| `pack.fill` | 0 to 1 | higher | each input |
| `pack.aspectError` | 0 or more | lower | each input |
| `pack.order.inversions` | 0 to 1 | lower | each input |
| `pack.overflow` | count | lower | fixed cells |
| `pack.stability.mean` | 0 or more, in container widths | lower | change pairs |
| `pack.stability.q95` | 0 or more, in container widths | lower | change pairs |
| `pack.stability.moved` | 0 to 1 | lower | change pairs |
| `pack.deterministic` | true or false | true | each input |
| `pack.search.ms` | milliseconds | lower | each input |

- `pack.area` is the area of the hull of the placed boxes, not the area of the container. A free container has no fixed size.
- `pack.order.inversions` divides the inverted pairs by the pairs with different ranks. Without ranks, the value is the same as before.
- `pack.stability.mean` is the mean move of the items that stay, divided by the container width. A vertical move can be longer than the width, so the value can be more than 1.
- `pack.stability.q95` is the q0.95 move of the items that stay, divided by the container width.
- `pack.overflow` counts the items outside the container in a cell with a fixed container.
- `MEASURE_SPECS` of `packing` 0.1.7 gives the floor and the tolerance of each guard. The promotion rule uses them.

## The screen

`screen(step, strategies, options)` runs strategies of one step on each input of a screen set. It gives the records and a summary.

- A strategy is a name of the registry or a strategy object. Thus a prototype file can export a strategy, and the registry does not change.
- By default, the screen also runs the built-in strategies of the step. The summary gives the median of each measure, the sum of each hard rule and the Pareto front over the medians.
- The floor of an input is the counts of the hard rules of the built-in strategy with the fewest breaks on that input. On `packed-grid`, the boxes touch, thus each router goes through boxes.
- A strategy with a break over the floor, or with two different outputs of one input, does not enter the front.
- The columns `through` and `no graph` of the summary are absolute sums over the inputs, with no floor. Thus a strategy at the floor still shows its count of pass-throughs.
- `route.no-graph` (R17) counts the routes with two points where the corner graph has no way between the facing plugs. The screen reads the routes after the run, thus no output and no hash changes.
- Each row of `screen-verdict.ts` has `through` and `baseThrough`: the absolute counts of the strategy and of the base. A snapshot from before PASS-GRID has no such fields, and the site reads each form.
- The header of a verdict snapshot from VERDICT-RUN on has `script`: the commit of the checkout that ran `screen-verdict.ts`. An older snapshot has no such field.
- The step `highway` makes the plan of each strategy and routes it with `follow`. The routers of `baseRouters` run too: `corners`, `shared` and `trunks` by default.
- The option `wrap` adds a wrapped copy of each router as a new strategy. `stable` routes the edges in a stable order of their ids (WILD-053). `repair` runs the repair step of RULE-046 after the router.
- The option `shuffles` measures the order fragility of each router. Each router routes each input `shuffles` times more.
- The option `edits` measures each highway strategy over `edits` seeded edits of each input. The base routers do not get these measures.
- The option `moves` counts the own move of each strategy on each input. The screen writes the counts in the `trace` of the record.

The script `packages/core/scripts/screen.ts` writes `screen.jsonl` and `screen.md`:

```sh
pnpm --filter @mark1russell7/highways screen --step router --module ./proto/my-router.ts --out screen.jsonl --summary screen.md
```

The workflow `Screen` runs the screen in CI and keeps the two files as an artifact. Start it from the Actions tab with a step, names or prototype files.
The inputs `wrap`, `shuffles` and `edits` set the wrappers, the number of random orders and the number of edits. The input `minutes` sets the time limit of the job.

```sh
gh workflow run screen.yml --ref main -f step=router -f wrap=stable -f shuffles=20 -f minutes=60
```

### The paired time

The input `paired` of the workflow `Screen` names the base of a paired time (MEASURE-ISOLATE). 5 jobs time the base, the strategies of the call and an A/A arm.

- Each case runs in its own fresh processes (BENCH-FRESH-CASES). Each arm, each input and each round gets a fresh process. The processes start one at a time.
- In each round, each input takes the arms in turn. The order is `armOrder` of `@mark1russell7/rigor-bench`, and the report states it in the field `order`.
- Each process routes its input 1 time as an untimed warm-up. Then it times 1 route.
- The report has the mode `fresh`. The promotion time test counts only reports of the mode `fresh`.
- A report of the mode `process` timed each case after other cases in one process. The time test does not count it, and gives "cannot decide".
- A paired job gets 60 minutes or more. On `screen-v3` with 1 candidate, a job starts 1350 processes.

```sh
gh workflow run screen.yml --ref main -f step=router -f set=screen-v3 -f strategy=corners -f paired=shared
```

### The activation report

A strategy that does not do its own move on any input tells nothing about its idea (ACTIVATION). The flag `--activation <families>` adds the activation report to `screen.md`. The inputs of these families are the decision inputs. The value `all` takes each family.

- A strategy is exercised when its own move count is above 0 on a decision input. It is also exercised when its output differs from the output of its base there. Otherwise it is not exercised.
- The base of a highway finder is `hw:none`, the empty plan. The base of a gate or a wrapper is the strategy that it wraps. The base of a plan changer is the plan that it changes. `activationBase` gives each base.
- An output group holds the candidates with the same `outputHash` on each decision input. A group counts one time in the counts of a wave, and its verdict applies to each member.
- A cell group holds the candidates with the same hash on each input of one family. The report gives the cell groups only as a diagnostic.
- The flag `--moves` counts the highways of each plan of the step `highway`. A module can export `moves`, a function that gives the counts by the name of the record.
- The input `activation` of the workflow `Screen` sets the flag.

```sh
gh workflow run screen.yml --ref main -f step=router -f module=packages/core/scripts/screens/activation.ts -f activation=small-clustered,dense-groups,hub-chain,many-groups
```

### The screen set `screen-v1`

| Family | Seeds | Nodes | Hard case |
|---|---:|---:|---|
| `tiny-uniform` | 3 | 10 | A tiny board: the cost of a strategy at its start. |
| `small-clustered` | 3 | 100 | Clusters, and fixed plugs on 20% of the nodes. |
| `dense-groups` | 3 | 150 | Dense groups whose boxes overlap at the far view. |
| `hub-chain` | 1 | 96 | A chain of hubs: routes climb away from their targets. |
| `many-groups` | 1 | 128 | Many groups: level links go around the board. |
| `packed-grid` | 3 | 96 | A packed grid: boxes touch, with no channel for the routes. |

The seed 0 of each family is the fixture or the case board of the benchmark. The set does not change. A new board or a changed board gets a new set id.

### The screen set `screen-v2`

The set `screen-v2` (CORPUS-SEEDS) has the 6 families of `screen-v1`, each with the 10 seeds 0 to 9: 60 boards. Its files are in [`corpus/screen-v2`](../corpus/screen-v2). `SCREEN_V2` of `bench/screen/set.ts` makes them.

- Each family keeps the seed rule of `screen-v1`. Thus the seeds 0 to 2 are the boards of `screen-v1`.
- `hub-chain` and `many-groups` get the seed `3 + 1009 k` and `7 + 1009 k`. The seed changes only their random links.
- The manifest declares 10 inputs of each family in `claims.declared`. `checkDeclared` of `layout-contract` checks it.
- The split file [`corpus/splits/screen-v2.35795acefa7148c3.json`](../corpus/splits/screen-v2.35795acefa7148c3.json) (`corpus-split/1`) holds out the seeds 7 to 9 of each family.
- [The corpus `screen-v2`](research/CATALOG.md#the-corpus-screen-v2-corpus-seeds) gives the hashes, the split and the numbers of the screen.

```sh
gh workflow run screen.yml --ref main -f step=router -f set=screen-v2 -f minutes=45
```

### The screen set `screen-v3`

The set `screen-v3` (CORPUS-FAMILIES) has the first 15 families of `HIGHWAYS_FAMILIES`, each with the 10 seeds 0 to 9: 150 boards. Its files are in [`corpus/screen-v3`](../corpus/screen-v3). `SCREEN_V3` of `bench/screen/set.ts` makes them.

- The first 6 families keep the seeds of `screen-v2`. Thus their 60 boards are the boards of `screen-v2`, under the ids of `screen-v3`.
- The 9 new families get the base seeds 13, 17, 19, 23, 29, 31, 37, 41 and 43.
- The split file [`corpus/splits/screen-v3.f9fc4d8823ded6e5.json`](../corpus/splits/screen-v3.f9fc4d8823ded6e5.json) holds out the seeds 7 to 9 of each family.
- With 15 families, a two-sided sign test at the level 0.05 passes at 12 of 15. With 6 families, it passes only at 6 of 6. `signTestPower` gives this count, and `screen-verdict.ts` writes it.

```sh
gh workflow run screen.yml --ref main -f step=highway -f set=screen-v3 -f minutes=120
```

### The screen set `screen-v4`

The set `screen-v4` (PASS-GRID) has the 60 boards of `screen-v2`, each after `makeRoom`. Its files are in [`corpus/screen-v4`](../corpus/screen-v4). `SCREEN_V4` of `bench/screen/set.ts` makes them.

- The set keeps the 6 families, the seeds, the edges, the box sizes and the cells of `screen-v2`. Only the positions of the boxes change.
- `SCREEN_V4_ROOM` gives the options of `makeRoom`: `gutter` 8 and `spacing` 4. The method is the default of `makeRoom`.
- The generator of each input has the name `room`, version 1. Its `params` hold the options of `makeRoom` and the generator of the `screen-v2` board in `base`.
- The split file [`corpus/splits/screen-v4.c439a5c1a0afcd39.json`](../corpus/splits/screen-v4.c439a5c1a0afcd39.json) holds out the seeds 7 to 9 of each family.
- The screen of this set uses the same floor rule as the other sets.

### The screen set `screen-v5`

The set `screen-v5` (COLLECTION-KEY) has the 150 boards of `screen-v3` under each value of the key of the edges: 450 boards in 45 families. Its files are in [`corpus/screen-v5`](../corpus/screen-v5). `SCREEN_V5` of `bench/screen/set.ts` makes them.

- The base `shared` makes ways only from the key `data.collection` of an edge. In `screen-v3`, only `dense-groups`, `small-clustered` and `tiny-uniform` have that key.
- The function `edgeKeyStep` of `layout-contract` writes the keys, with the dimension `edgeKey`. The set has no copy of that rule.
  - `none`: no edge has a key.
  - `random`: each edge has the key of its target box, one of 4 names.
  - `cluster`: each edge has the key of the cluster of its target box. The clusters come from the edge stream of the contract, so they are groups of box indexes, not groups of near boxes.
- Only the key changes. The boxes, the other fields of the edges and the seeds are those of `screen-v3`.
- The name of a family is the name of its family of `screen-v3` and `.key-<edgeKey>`. The cell has the field `edgeKey`. A screen of one arm names its 15 families.
- The generator of each input has the name `edge-key`, version 1. Its `params` hold `edgeKey` and the generator of the `screen-v3` board in `base`.
- [The read of the arms](research/KEY-ARMS.md) tells what `shared` and `trunks` do with each value of the key.
- The split file [`corpus/splits/screen-v5.82066dd4b30c5449.json`](../corpus/splits/screen-v5.82066dd4b30c5449.json) holds out the seeds 7 to 9 of each family.

### The screen set `screen-v6`

The set `screen-v6` (SCREEN-INNER) has 20 boards of `frame-rows` with inner edges. Its files are in [`corpus/screen-v6`](../corpus/screen-v6). `SCREEN_V6` of `bench/screen/set.ts` makes them.

- The sets `screen-v1` to `screen-v5` have no board with inner routes. Thus a screen of those sets does not read the routes inside a frame.
- The set has two families: `frame-rows.inner-4` and `frame-rows.inner-12`, each with the 10 members 0 to 9.
- The dimension `inner` of `frame-rows` sets the tries for an inner edge from a row to a wall plug of its card.
- The boxes and the cell of the member `k` are those of the member `k` of `frame-rows` in `screen-v3`. Only the inner edges are new.
- The router `corners` gives 30 inner routes or more on each board. A test holds this count.
- The generator of each input is `family.frame-rows`, with the parameter `inner`.
- The split file [`corpus/splits/screen-v6.742626a676f29f5e.json`](../corpus/splits/screen-v6.742626a676f29f5e.json) holds out the seeds 7 to 9 of each family.

### The screen set `screen-v7`

The set `screen-v7` has 140 boards of the family `cells`, in 14 families of 10 members. Its files are in [`corpus/screen-v7`](../corpus/screen-v7). `SCREEN_V7` of `bench/screen/set.ts` makes them.

A board has 64 boxes in 8 blocks around a free block. Each block holds one cluster of the shared `edgeStep` of the contract, and the board has 96 edges.

| Families | What changes against `cells.plain` |
|---|---|
| `cells.obstacles-<value>` | The areas of the field `obstacles`. No box and no edge changes. |
| `cells.groups-<value>` | The key `data.group` of the boxes: the block for `flat`, and a path of two levels for `nested`. |
| `cells.ports-<value>` | The plugs: a side for each end, or a fixed place on 20% of the boxes. |
| `cells.itemShape-<value>` | The `shape` of each box in its rectangle. |

- The member `k` of each family has the same boxes, and its edges join the same boxes. Thus each arm makes a pair with `cells.plain`.
- The obstacles are `center` (one large area), `scattered` (12 small areas) and `wall` (one wall with one door).
- The other obstacles are `corridors` (two pairs of parallel walls), `touching` (a stair of 4 areas) and `edge` (12 areas around the boxes).
- The routers read only the rectangle of a box. Thus the arms of `itemShape` change the measure of the hits, not the routes.
- `graphInput` writes the shapes, and it writes the nodes that its last argument names as `obstacles`.
- The family `cells` is in `CELL_FAMILIES`, not in `HIGHWAYS_FAMILIES`. It is a control, not a worst case, so the records of the worst cases do not change.
- The split file [`corpus/splits/screen-v7.cf64d8c770d48526.json`](../corpus/splits/screen-v7.cf64d8c770d48526.json) holds out the seeds 7 to 9 of each family.

### The change sequences `changes-v1`

The set `changes-v1` has 30 sequences of 5 boards. Its files are in [`corpus/changes-v1`](../corpus/changes-v1). `CHANGES_V1` of `bench/screen/set.ts` makes them.

| Step | Family | The change |
|---:|---|---|
| 0 | `<board>.step-0-base` | None. The board is the board of `tiny-uniform`, `small-clustered` or `cells.plain`. |
| 1 | `<board>.step-1-resize` | One box grows by a quarter. |
| 2 | `<board>.step-2-add` | One box comes at a free place, with two edges. |
| 3 | `<board>.step-3-remove` | One box goes, with its edges. |
| 4 | `<board>.step-4-reorder` | Only the order of the boxes and of the edges in the file changes. |

- The changes add up: each step starts at the board of the step before it. `applyChange` of `bench/screen/changes-set.ts` makes one change.
- Each step has the fields `base`, `change` and `step`. The base is the step before it. Thus `route.stability.base.*` measures one change alone.
- The member `k` of each family is one step of the sequence `k`. Thus a split by members keeps each sequence in one part.
- Do not use the set for a verdict on the ink of a router. Its boards are near copies, so they are not independent.
- The split file [`corpus/splits/changes-v1.0c9b2ccd701b54f0.json`](../corpus/splits/changes-v1.0c9b2ccd701b54f0.json) holds out the sequences 7 to 9 of each board.

### The screen set `screen-v8`

The set `screen-v8` has 70 boards in 7 families of 10 members. Its files are in [`corpus/screen-v8`](../corpus/screen-v8). `SCREEN_V8` of `bench/screen/set.ts` makes them.

| Family | The boxes |
|---|---|
| `cells.plain` | The control: the boards of `cells.plain` in `screen-v7`, with uniform sizes. |
| `cells.sizes-identical` | Each box is 56 by 36. |
| `cells.sizes-nearIdentical` | Each side is at most 4% away from 56 by 36. |
| `cells.sizes-heavyTail` | Most boxes are small, and a few boxes fill their slot. The largest tenth has more than a third of the area. |
| `cells.sizes-bimodal` | One box of four is large, and the other boxes are small. |
| `cells.sizes-extremeAspect` | Long thin bars, across or down. |
| `walled-level` | The maze with one knot of tiny nodes, at its defaults, for the join of a zoom level. |

- The member `k` of each family of `cells` has its boxes in the same slots, and its edges join the same boxes. Thus each arm makes a pair with `cells.plain`.
- The place of a box in its slot changes with its size. Thus the ends of a route move by a part of a slot.
- The split file [`corpus/splits/screen-v8.6535e3c308e7ffb7.json`](../corpus/splits/screen-v8.6535e3c308e7ffb7.json) holds out the seeds 7 to 9 of each family.

### The counts `counts-v1` and `counts-10k-v1`

The set `counts-v1` has the family `cells` with 1 box, 10 boxes and 1000 boxes, 10 boards each. Its files are in [`corpus/counts-v1`](../corpus/counts-v1).

The set `counts-10k-v1` has 3 boards of 10,000 boxes and 15,000 edges. It has no files, because one board takes approximately 2 MB. A test keeps the hash of its manifest, `d3d410b053a065b7`.

- A board has `side` by `side` blocks, with the smallest `side` that holds the boxes and one free block.
- The board of 1 box has no edge, so its cell does not declare `edgeDensity` and `edgeShape`. Each strategy of the screen gives a result on it, with no error.
- Use the sets for the laws of the time and for the limits `maxNodes`. Do not use them for a verdict on the ink.
- A run on 1000 boxes or more is a run for CI. The workflow `Screen` takes the id of the set.
- The split file [`corpus/splits/counts-v1.107a07086c28aa6f.json`](../corpus/splits/counts-v1.107a07086c28aa6f.json) holds out the seeds 7 to 9 of each family.

### The screen set `packed-v1`

The set `packed-v1` has 80 boards in 8 families of 10 members. A packer gives each box its place, so a board is the board that a viewer routes after a pack. Its files are in [`corpus/packed-v1`](../corpus/packed-v1). `PACKED_V1` of `packages/core/scripts/packed-set.ts` makes them.

| Family | The boxes | The edges |
|---|---|---|
| `rect-scattered` | The shared family of the contract, around its obstacles | clustered |
| `rect-grid` | Boxes of uniform sizes in dense rows | random |
| `gallery` | The pictures of a gallery | long range |
| `dashboard` | A few panels, with fixed plugs | bundled |
| `cards` | Tall cards in a feed, in flat groups | a tree |
| `word-cloud` | Wide and low words | a chain of hubs |
| `edge-cases` | Boxes next to obstacles that touch, with a side for each plug | dense and random |
| `edge-cases.gap-0` | An exact tiling with a gap of 0 | random |

- The families of the boxes come from `corpusFamilies` of `@mark1russell7/packing`. highways has no copy of a generator.
- `edgeStep` of the contract adds the edges, the groups and the ports. `packDefault` places the boxes alone, and `applyPack` writes the places.
- `edge-cases.gap-0` is the stress family. Its boxes touch, so no route has a channel, and the hard rule `through` can break. Do not use it for a verdict on that rule.
- The gap is 16. `rect-scattered` has the gap 4, because its fixed container has no place for each box at the gap 16.
- packing is a devDependency, so the set is not in `SCREEN_SETS`. The function `screenSet` of `scripts/corpus-files.ts` finds it, and the workflow `Screen` takes its id.
- A new version of packing can give other places. Thus the files are the set, and a test compares the boxes and the edges with them.
- The split file [`corpus/splits/packed-v1.0c1f1fc8882457d8.json`](../corpus/splits/packed-v1.0c1f1fc8882457d8.json) holds out the seeds 7 to 9 of each family.

### The online sequences `online-v1`

The set `online-v1` has 20 sequences of 5 boards: 10 on `small-clustered` and 10 on `cells.plain`. Its files are in [`corpus/online-v1`](../corpus/online-v1).

- The boxes come in a random order. The families `<board>.arrive-0` to `<board>.arrive-4` have 1, 2, 4, 6 and 8 of 8 parts of the boxes.
- No box moves and no box goes. An edge comes with the later one of its two ends.
- The boxes and the edges are in the order of their arrival. Thus each file starts with the boxes and the edges of the step before it.
- Each step has the fields `base`, `change` (`add`) and `step`. Thus `route.stability.base.*` measures the routes that move when boxes come.
- `arrivalBoard` of `bench/screen/changes-set.ts` makes one step. The last step has each box and each edge of the board.
- Do not use the set for a verdict on the ink of a router. Its boards are parts of one board, so they are not independent.
- The split file [`corpus/splits/online-v1.4dcd616ae25ab0bc.json`](../corpus/splits/online-v1.4dcd616ae25ab0bc.json) holds out the sequences 7 to 9 of each board.

### The screen set `exact-v1`

The set `exact-v1` (MEAS2) has small boards with a known optimum of the exact model. Its files are in [`corpus/exact-v1`](../corpus/exact-v1). `EXACT_V1` of `bench/screen/exact-set.ts` makes them.

| Class | Seeds | Nodes | Edges | Fixture kind | `edgeShape` |
|---|---:|---:|---:|---|---|
| `uniform` | 10 | 10 | 15 | `uniform` | `random` |
| `clustered` | 10 | 10 | 15 | `clustered` | `clustered` |
| `hubs` | 10 | 10 | 15 | `hubs` | `hubChain` |
| `fanout` | 10 | 10 | 15 | `collections` | `bundled` |

- The generator of each input is `fixture`, version 1, with the kind of its class, `nodes` 10 and `edgesPerNode` 1.5.
- The seed of the member `k` of a class is `100 × (the index of the class + 1) + k`. Thus `uniform` has the seeds 100 to 109, and `fanout` has 400 to 409.
- Each id is `exact-v1/<class>/s<k>`. The count of the cell is `10`, and each class has `cellMin` seeds.
- The size ladder of MEAS2 sets the size of 10 nodes. `docs/research/MEASURES.md` gives the ladder.
- The set does not change. A new size or a new class gets a new set id.

#### The file of the optima: `exact-optima/1`

The file [`optima-exact-v1.json`](../packages/core/src/bench/exact/optima-exact-v1.json) keeps the optima of `exact-v1`. It has one row for each input, each rule (`collection`, `all`) and each cap (1.1, 1.25, 1.5): 240 rows.

- The head of the file gives the set, the time limit of each solve (300 s), the commit and the CI run of the solves.
- Each row gives the input, the hash of the input, the class, the rule and the cap.
- Each row also gives the status of HiGHS, the proof, the objective, the bound, the MIP gap and the time of the solve.
- `b1` is the ink saved of the best plan after `follow`. The gap closed uses this value. `b3max` is the largest stretch of its routes.
- A screen of `exact-v1` reads the file and does not solve again. It uses an optimum only when the hash matches the input. A test examines each hash.
- The input `exact` of the workflow `Screen` starts the workflow `Exact`. It solves the set in shards and joins them into the file of an artifact.

```sh
gh workflow run screen.yml --ref main -f exact="--set exact-v1 --caps 1.1,1.25,1.5 --rules collection,all --seconds 300 --shards 40"
```

The screen of `exact-v1` adds the gap closed (B10) to each record of the step `router`. `docs/research/GAP.md` gives the result of each strategy.

```sh
gh workflow run screen.yml --ref main -f step=router -f set=exact-v1 -f module=packages/core/scripts/screens/meas2.ts
```

### The screen set `moves-v1`

The set `moves-v1` (REBUILD-SILENT) has 8 small boards, one family of one member for each board. Its files are in [`corpus/moves-v1`](../corpus/moves-v1). `MOVES_V1` of `bench/screen/moves-set.ts` makes them.

- A new set changes no input hash of the other sets.
- Each board shows the own move of its strategies. The set is for the activation report. Do not use it for a verdict.
- [The causes of the silent strategies](research/CATALOG.md#the-causes-of-the-silent-strategies-rebuild-silent) tell the board of each strategy.

### The screen set `exact-v1-bounds`

The set `exact-v1-bounds` (EXACT-BOUNDS) has the boards of `exact-v1` at 18, 24 and 40 nodes. Its files are in [`corpus/exact-v1-bounds`](../corpus/exact-v1-bounds). `EXACT_V1_BOUNDS` of `bench/screen/exact-set.ts` makes them.

- The set has 12 families: each class at each size. The name of a family is `<class>-n<nodes>`, for example `hubs-n24`.
- Each family has 10 seeds, with the seeds of `exact-v1`. Thus the member `k` of a class has the same seed at each size.
- Each id is `exact-v1-bounds/<class>-n<nodes>/s<k>`. Each board has 1.5 edges for each node.
- At these sizes, HiGHS proves few optima in 300 s. Thus the file of the set keeps the best solution and the bound of each solve.

The file [`optima-exact-v1-bounds.json`](../packages/core/src/bench/exact/optima-exact-v1-bounds.json) has the schema `exact-optima/1`. It has one row for each input, each rule and each cap: 720 rows.

- A row with `proven` false has the B1 of the best solution in `b1`, and the dual bound of HiGHS in `bound`.
- The screen gives the gap closed (B10) only at a proven optimum. The script `pnpm bounds` gives an interval at a bound. [`BOUNDS.md`](research/BOUNDS.md) tells the interval.

```sh
gh workflow run exact.yml --ref main -f args="--set exact-v1-bounds --caps 1.1,1.25,1.5 --rules collection,all --seconds 300 --shards 60" -f minutes=150
gh workflow run screen.yml --ref main -f step=router -f set=exact-v1-bounds -f families=hubs-n24 -f module=packages/core/scripts/screens/meas2.ts
```
