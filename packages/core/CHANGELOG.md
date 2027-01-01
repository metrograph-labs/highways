# Changelog of `@mark1russell7/highways`

## 0.27.0

### Minor Changes

- c47dbd9: A zoom view with no stroke points to the nearest track. `zoomFrame` gives the field `nearest`, on the frame and on each layer with no stroke: the track, the nearest point of its stroke and the distance. `ZoomPlan` has the new method `nearestTrack`, and the functions `nearestPlace` and `guideShare` are new.
  
  `ZoomRules` has the new field `beyond`. With `none`, such a view is empty, as before. `checkZoom` and `checkZoomMark` no longer report `empty` for a view that names its nearest track. A rung that draws nothing is still `empty`. This is a MINOR version, because the result of the two checks changes before 1.0.0.

### Patch Changes

- cb2bb58: Fix: a router session and `edgesToReroute` compare the free data of a node without JSON. A cycle or a bigint in the data gives no error, and a changed `Set` counts as a change.
- cb2bb58: Feature: `reroute(router, { before, last, after })` gives the routes after a change from the last result. The mode `incremental` routes only the edges that the change touches, and each other route stays the same object. The mode `full` routes each edge.
- 32307cc: The routers `energy` and `xpbd` are in `OPT_IN_STRATEGIES`, because two runs in CI gave their times. No default changes.
  
  - `UNSCREENED_STRATEGIES` no longer holds them. `catalogOperators` and `CATALOG_OPERATORS` keep them.
  - `ALL_STRATEGIES` holds them, so a page that reads this registry shows two more routers.
  - `routeSpace` and `routeDrawSpace` have the same points as before, so a seeded sample gives the same configs.
  - On `screen-v2`, `energy` takes 12.15 times the time of `shared`, and `xpbd` takes 4.98 times.
- cb2bb58: The router `seams` makes its graph of the seams at the first edge that needs it. A board with room does no idle work, and each route stays the same.

## 0.26.1

### Patch Changes

- a34c80c: The strategy catalog has a record for each member of the router `portfolio`, with the step `member`. A chooser of members no longer reads the router objects.
  
  - The key of a record is `member/<name>`, for example `member/hw:cubu`. `portfolioMember(name)` gives the router.
  - The text of a member with fixed settings names the strategy that it runs and the values that it sets.
  - The records of the strategies with a key do not change.

## 0.26.0

### Minor Changes

- a9e2641: A new opt-in router and 3 new input families of the generator. No default changes.
  
  - `bestResponseStrategy` searches each edge again against the ways of the other edges. An edge pays for its length, its turns and its crossings. The rounds stop when no edge moves, or at the option `rounds`. Against `corners`, the routes cross less, and they are a little longer.
  - `TREEMAP`: a rectangle that thin cuts divide into boxes of many sizes.
  - `MACRO_PINS`: blocks with a row of near pins on each side.
  - `RANDOM_BLOCKS`: blocks in random cells of a grid, as the random maps of the path finding benchmarks.
  
  The space `routeSpace` has the point `best-response`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves it out and gives the same configs as before.
- 5f3fdd7: Two new opt-in routers solve the rules of a drawing, and the rule files have a new guard. No default changes.
  
  - `energyStrategy` takes Newton steps on the rules plus a barrier at the boxes. Its option `spread` spreads each step along the route. The options `ink`, `clutter` and `levels` add the losses of the drawn image.
  - `xpbdStrategy` moves the routes onto one rule at a time. Its option `least` asks for a gap between two routes with no compliance. A smaller gap can stay.
  - The guard `moves` of a rule file limits each step to half of the distance to the nearest box edge or leg. So a step adds no crossing.
  - The variable `bends` of a rule file moves each bend with all routes that share it. So a shared way stays shared. The term `barrier` is new.
  
  `descentFaults` tells if the method of a solver can take a rule set.
  
  The space `routeSpace` has the points `energy` and `xpbd`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves them out and gives the same configs as before. The types `RuleTerm`, `RuleGuard`, `RuleVariable` and the option `descent` have new values.

### Patch Changes

- a9e2641: The tests of the package read a small part of each large input, so the main check needs less time. The helper `census.test-util.ts` gives the part or the whole set. No strategy and no output changes.

## 0.25.1

### Patch Changes

- 246bdf3: New: 8 input families of the generator. Each one is in `HIGHWAYS_FAMILIES` and in the sliders of the site.
  
  - `SNARE`: a field of boxes whose form a genetic search chose, so that the routers change their order.
  - `TILE_LADDER` and `CARPET`: two ladders of size. A sweep of one dimension changes only the count of the boxes.
  - `STAIRCASE`: staircases of boxes with diagonal free lanes.
  - `TASK_PLAN`: the plan of a project, with a bar for each task.
  - `COMMIT_GRAPH`: the history of a repository, with a lane for each branch.
  - `SMALL_WORLD`: a ring with a few random edges, as in the paper of Watts and Strogatz.
  - `REVERSAL`: two columns of boxes in reverse order, with a known least count of crossings.

## 0.25.0

### Minor Changes

- ce31413: Each keyed router is a named point of `routeSpace` with typed params. The 11 new points are the controls `one-trunk`, `perimeter` and `border-walk`, the routers `image`, `rip-up`, `angle-cross` and `stress`, and the plans `drainage`, `branched`, `vascular` and `colonies`. `ROUTE_SPACE_MISFITS` is empty. The new space `routeDrawSpace` leaves these points out, and `ROUTE_SPACE_NOT_DRAWN` gives the reason of each one. Draw a sample from `routeDrawSpace`: it gives the same configs as `routeSpace` before this change.
  
  This change is breaking for a caller that draws a seeded sample from `routeSpace`: the space has more options, so the seed gives other configs. Each config keeps its id and its routes.
- ca4a793: Seven new opt-in strategies use physical methods on the steps that had none. No default changes.
  
  - `hubSpringGroups` puts the hubs of the sections at the balance of springs and repulsion.
  - `dividedEnds` puts the edges that leave a box and the edges that come in on two halves of a side.
  - `multilevelStrategy` moves the routes with the forces of `repel`, first on long legs. `skeletonStrategy` moves the bends of `shared` to the middle line between the boxes.
  - `repelLevels`, `nudgeLevels` and `dividedLevels` move the links of the zoom levels apart. `dividedLevels` puts the two links of a pair of groups on two sides of a road.
  
  Each one has a work limit as an option. The space `routeSpace` has the points `multilevel` and `skeleton`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves them out and gives the same configs as before.
- 95e6e05: Two new opt-in routers, the entry `/simple`, and the box field `orbit`. No default changes.
  
  - `elbowRouter` gives horizontal and vertical segments with at most two bends, as the edges of an organization chart. `aroundRouter` gives ways with horizontal and vertical segments around the other boxes. `elbowStrategy` and `aroundStrategy` are their strategies.
  - The entry `@mark1russell7/highways/simple` has `straightRoutes`, `elbowRoutes` and `aroundRoutes`: a graph in, the routes out, with no marks. It is for a caller that counts its bytes.
  - A node can have an `orbit`, the soft space around its box. The router `around` reads it as a cost: a length in the orbit of another box costs `orbitCost` times more. A graph with no orbit gets the same routes as before. Each other router ignores the field.
  
  The space `routeSpace` has the points `elbow` and `around`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves them out and gives the same configs as before.

## 0.24.2

### Patch Changes

- c642377: The search of a way through the free cells ends on cells of almost no width. The rounding of a sum gave a step a cost below zero. The links of the way then made a ring that filled the heap.
- 049319b: The reasons of `ROUTE_SPACE_MISFITS` for `image`, `rip-up`, `angle-cross` and `stress` are correct again. Each of these routers has a local screen of its quality, and it has no time from CI.
  
  This version is a PATCH: one text changes, and no name, signature or route changes.

## 0.24.1

### Patch Changes

- 70907bf: The new function `zoomPlan` gives the picture of a graph at each scale from a ladder of steps. The ladder is data: each step names its strokes (one shape, merged trunks or lanes) and its nodes. The step of a scale comes from `pickLevel`. Each label has one range of scales, so no label goes over another label at any scale.
  
  `recordZoom` and `checkZoom` find an empty frame, a label over a label, a missing step and a way back that is different. `checkZoomMark` runs a mark of a person as a test case.
  
  This version is a PATCH: before 1.0.0, a new feature raises the PATCH number. No existing name, signature or route changes.
- 8d8c9ba: A user of one function gets only the code of that function. The build has one output file for each source file, and `package.json` has `sideEffects: false`. A bundle with the one import `polylineLength` falls from 943,501 to 154 minified bytes, and a bundle with `sharedRouter` falls to 77,755.
  
  This version is a PATCH: no name, no signature and no route changes. The package has only the entry `.`, so no user can import a path in `build/`.

## 0.24.0

### Minor Changes

- 611619e: Fixed: the corner graph and the soft graph have a limit of free points, 20,000 for a board and 16 more for each box. The room rule `lines` can make a dense board 300,000 px wide. The graph of such a board had 3 million points and used more than 2 GB of memory. It has 23,460 points, and `corners` routes the board in 0.4 s with 215 MB on one shared computer.
  
  This version is a MINOR before 1.0: the routes change on a board above the limit. A board within the limit keeps its routes, and each board of the screen sets is within it.
- 648715a: Changed: each nearest point of a segment comes from `nearestShare`, `nearestOnSegment` or `pointSegmentDistance` of `@mark1russell7/layout-contract`. The public API stays the same.
  
  This version is a MINOR before 1.0: the routes of `highway/meet` and `highway/frechet` change on a few boards, because a limit is at the last bit of a distance. Their fingerprints are new. The other 105 fingerprints stay the same.

### Patch Changes

- 648715a: Changed: the range of `@mark1russell7/layout-contract` is `^0.13.4`. All the router fingerprints stay the same. The contract record now has the field `trace`, so the gap G11 of the layout records is closed.
- 611619e: New class `SwapCrossings`: the count of `drawnCrossings` for a set of routes where each route has two forms. `swap` changes one route to its other form, and it reads only the segments of that route.
  
  The guard `routes` of the router `rules` uses it, so the preset `torque` routes the first board of each of the 15 families of `screen-v3` in 9 s and not in 85 s on one shared computer. The routes are the same.
  
  This version is a PATCH before 1.0: a new export, and no change of a route.

## 0.23.4

### Patch Changes

- 7743e27: A room strategy in the whole strategy `pipeline` moves a frame and its nodes as one box. The rows of a frame moved apart from their frame before, and the router then threw a `RangeError` on a graph with frames. The new export `openBoard` opens the gaps of a graph with this rule.
- 7743e27: Changed: the router `seams` is on `OPT_IN_STRATEGIES`, and no more on `UNSCREENED_STRATEGIES`. `ALL_STRATEGIES` holds it. No default uses it, and its routes stay the same.

## 0.23.3

### Patch Changes

- 09beb02: New: three input families of the generator.
  
  - `schema` has the tables of a database, with a fixed plug for each row and many edges that end at one plug.
  - `bus` has one long bar with an edge to each service, and a few edges that go around the bar.
  - `bricks` has a brick wall: free lines from left to right, and none from the top to the bottom.
- 09beb02: New: the level operator `follow`, the option `most` of `medoid`, and the helpers `holdLevel`, `morphLine`, `morphShare`, `strokeLanes` and `strokeGaps`. Each default keeps its output.
  
  Fixed: the level operators `simplify` and `anchor` kept the old field `through` of a link that they moved out of a box, or into a box.
- 09beb02: Fix: the option `turnHooks` of the router `corners` also tries the place straight in front of the other box.
  
  Before, a turned plug of a long bar went near the middle of its wall, and the route went back along the bar. On the family `bus`, the turned routes are 24 % shorter than the routes with the hook. Before, they were a third longer. The option is off by default, so no route of the defaults changes.

## 0.23.2

### Patch Changes

- 5da31c7: PATCH: three new input families in the registry. No screen set changes.
  
  - `pinwheel` has boxes in pinwheels of pinwheels, so no straight free line splits the board.
  - `butterfly` is the network of the fast Fourier transform. With no swap, its straight drawing has a known number of crossings.
  - `swimlanes` is a process in lanes that touch each other, with edges between the lanes.
- 5da31c7: PATCH: the highway strategy `areas` takes its quantile from `@mark1russell7/rigor-statistics`. No route changes on the probe boards.
- 5da31c7: PATCH: `gapLanes` has two new options, and the crossings of its lanes have a lower limit. No default changes.
  
  - `spareLanes` lets the rule `greedy` use more lanes than the density of a gap, up to the count of the rule `left-edge`.
  - `minPart` is the shortest part of a piece that changes its lane, in lanes. The rules `dogleg` and `greedy` read it.
  - `laneBound(items, level, drawn)` gives the least crossings of all lane orders. New exports: `laneBound`, `MOST_ORDERS`, `LaneBound`.
- 5da31c7: PATCH: a new operator by key, `levels/gate`. No default changes.
  
  - Each link of a level keeps the sides of the link of the level before it, or of the drawing before an edit. It takes new sides only when they win by the option `margin`.
  - New exports: `gateLevels`, `sidesOfLinks`, `sideFlips`, `GATE_DEFAULTS`, `GATE_SCHEMA` and the types `GateOptions`, `GateSettings`, `LinkSides` and `SideFlips`.
- 5da31c7: PATCH: three new operators by key and two new measures. No default changes.
  
  - `room/market` gives each place of a gap a price for its width, and the links go around the costly places. New exports: `marketRoom`, `runMarket`, `capPrices`, `MARKET_DEFAULTS` and the types of the market.
  - `room/badges` opens the gap of a short shared line with no place for its count badge. New exports: `badgeRoom`, `placeBadges`, `lineCrossings`, `BADGE_DEFAULTS`, `BADGE_SHIFTS` and the types of the badges.
  - `curve/river` moves the lanes from one bundle to the next one in one shift. `highwayCurves` has the new optional option `river`, and `benchHighways` reads it. New exports: `riverCurve`, `RIVER_DEFAULTS` and `RiverOptions`.
  - `measureMerges` reads the lane distance at the ends of the bundles. `measureBadges` counts the badges that cover a box, a badge or a crossing.

## 0.23.1

### Patch Changes

- 5c0bc93: PATCH: the opt-in router `rules` has a new term and a new preset. No default changes.
  
  - The term `direction` turns each leg toward the nearest direction of a field (RULE-004). The field `directions` of a rule gives the number of directions, from 2 to 16.
  - The preset `magnetic` has this term with 8 directions, as on a transit map.
  - New export: `MAGNETIC_RULES`. The types `RuleTerm` and `RulePreset` have one more value each.
- 5c0bc93: The room strategy `sandpile` no longer stops with an error for some boards with a `snap` of 1 or more. The error came when the open board had one gap more than the board.

## 0.23.0

### Minor Changes

- 7cd4e4b: A level link goes through an item box only when the free space of the level has no clear way.
  
  - On 628 boards of 31 families, 320 level links went through a box while a clear way existed. The count is now 0.
  - The points of these links change. A link that went through no box keeps its points, and no route of an edge changes.
  - The option `throughCost: 0` still gives the links of version 0.1.5.
  - A level with more than 500 items keeps the first way.
- 5fef194: The search of the corner graph has a tie rule, so some routes of `shared` and `shared-all` change. The public API does not change.
  
  - The rule is for a search with a cost function, for example the search of a router that shares ways. There, two path costs within 1e-9 tie.
  - Among the paths that tie, the last leg is the longest one. Then the walk takes the corner that turns most to one side.
  - A search with no cost function has one floor. So `corners`, `trunks` and `sections` keep their routes.
  - `shared` with no key gives the routes of `corners`.
  - On 93 boards, with 6,589 routes for each router, 46 routes of `shared` (0.70%) and 337 routes of `shared-all` (5.11%) move.
  - On these boards, `shared` has 34,318 crossing pairs and not 34,341. `shared-all` keeps its 35,790 pairs, and each other router keeps its count.
  - The same inputs at the floors 1, 0.5 and 0.25 give the same bytes on each of the 6 routers. Before the rule, 16 to 117 routes moved.
  - The claim is only this: a tie of two path costs does not decide the route. A route can still move under a shift of the board. Under 5 shifts of 1e-12, 48 to 85 routes of `corners` move, as before.
  - The work count of the corner search goes to 0.453 of its old value on `shared`, and to 1.050 on `shared-all`. This is a count, not a time.
- 7cd4e4b: A session of a router takes new nodes: `session.update(nodes)`. The new function `edgesToReroute` gives the edges that need a new route after a change of some nodes. MINOR: the type `RouterSession` has a new method, so an own session of a router needs it too.
  
  A session of `withBoxMargins` has the same method, and it follows nodes that get, change or lose a margin. `edgesToReroute` reads the ring of a node as a part of its box.

### Patch Changes

- 7cd4e4b: PATCH: `routeBalance` also gives `gap`, the median gap between parallel routes, weighted by their overlap. The screen has it as the measure `route.balance.gap`.
- 95b151a: PATCH: a new export `withBoardGrid(router)`, with `boardOnGrid` and the step `BOARD_GRID`. No default changes.
  
  The router reads the board on a grid of 2^-20 units. Then a shift of the whole board by approximately 1e-12 moves no route.
  Without the grid, such a shift moves some routes, because the rounding of the places decides between two equal costs.
  A board with whole numbers keeps its bytes. Use the function for a board whose places come from a calculation, for example from a layout engine.
- 0a5348f: PATCH: three new strategies by key, with no change of a default: `group/cracks`, `levels/anchor` and `group/spots`. New exports: `CRACK_DEFAULTS`, `crackGroups`, `CrackOptions`, `ANCHOR_DEFAULTS`, `anchorLevels`, `AnchorOptions`, `SPOT_DEFAULTS`, `spotGroups` and `SpotOptions`.
- 7cd4e4b: PATCH: four new highway strategies by key, with no change of a default: `highway/drainage`, `highway/branched`, `highway/vascular` and `highway/colonies`. New exports: the defaults, the plan, the tree function and the option type of each strategy, `branchCost` and the types `FanTree` and `FanOptions`.
- 95b151a: PATCH: `gapLanes` has two new lane rules and three new options. No default changes.
  
  - `tracks: "dogleg"` lets a long piece change its lane inside a gap, at most `maxJogs` times. A gap needs up to 9% fewer lanes than with `left-edge`.
  - `tracks: "greedy"` uses the fewest lanes that a gap can have. A piece changes its lane only when that removes more than `jogCost` crossings.
  - `passes` reads the gaps again with the lanes of the other gaps. A gap gets new lanes only when they give fewer crossings.
  - `benchTracks` reads each of these options (`TRACK_ARMS`). Its rows have new counts: the crossing pairs, the bends, and the crossings inside the junctions (`junctionCrossings`).
- 95b151a: PATCH: the highway routers are faster on dense boards. Each route keeps its bytes.
  
  - The lane order of each highway plan and of each set of shared stretches uses the table of common points. Two lanes no longer walk their common points for each compare.
  - A peak of `hough` gives up its lines in one pass, not in one pass for each line.
  - `mlseb` keeps its samples in one flat list, and it finds the near cells one time for each cell.
- 7cd4e4b: PATCH: The comparison of two lanes in the lane order makes no object. With the one reverse of each route along a plan, the router `gaps` allocates 3.4 GB in place of 10.6 GB on the dense board of 1,000 boxes. The routes stay the same.
- 7c6d033: PATCH: two new curves by key, `curve/glide` and `curve/optical`, with no change of a default. `highwayCurves` has the new optional options `glide` and `optical`, and `benchHighways` reads both. New exports: `glideCurve`, `GLIDE_DEFAULTS`, `opticalCurve`, `OPTICAL_DEFAULTS` and the types `GlideOptions`, `OpticalOptions`, `GlideLength`, `OpticalSpacing` and `LaneInput`.
- 7cd4e4b: A board with coordinates 1000 times larger routes in the usual time and memory. A grid of boxes had buckets with a fixed side of 180 units, so a large board filled a million times more buckets and ran out of memory. The side of the buckets now doubles until two limits hold: the buckets that the boxes fill, and the buckets along the board. Boards of an ordinary size keep the side, and their routes and measures do not change.
- 7cd4e4b: A level link has the optional field `through`: the sorted ids of the items that the link goes through.
  
  - A clean link does not have the field, so its bytes stay. On 477 of 620 boards of the 31 families, no link has it.
  - The two ends and the frames of an end do not count.
  - A reader that compares whole results sees the new field on the other boards.
- 7c6d033: PATCH: the bench reads the routes of a whole strategy on the boxes of its output. A strategy that moves the boxes got false counts of lanes through a box and of ends away from their nodes.
- e83235c: `measureQuality` needs less memory on a large board. It keeps the near boxes of a segment only when two or more routes draw the segment, and it keeps 1 000 000 entries at most. Before, a board of 100 000 nodes with the router `plugs` used all of a heap of 4 GB. No value changes. The progress lines of `runSuite` now name the router and the part of a large cell before the part starts.
- 7cd4e4b: One function, `dropStraightStops`, removes the stops of a polyline on a straight line. The zoom levels, the level strategy `detail` and the gutter routes had their own copies. The test of a straight line is relative to the lengths of the legs, so a small or a large board gives the same stops. The routes and the links of all board sets of the screen do not change.
- 7cd4e4b: `ROUTE_SPACE_MISFITS` gives the reason for each keyed router and each tree of a fan that has no point: 3 controls, and the strategies with no recorded screen. The routes of each router stay the same.
- 7cd4e4b: Each field of the main results and records has a doc comment. Examples are `Point`, `Route`, `Level`, `Bundle`, `Section`, `HighwayPlan`, `ScreenReport` and `LayoutInput`. The type files carry the comments, so an editor and a tool description show them. No type and no value changes.
- 7c6d033: PATCH: one new grouping rule by key, `group/incumbent`. With the option `previous`, a small edit changes few groups. New exports: `incumbentGroups`, `INCUMBENT_DEFAULTS`, `bestResponses`, `groupPotential` and their types.
  
  PATCH: four new room strategies by key, with no change of a default: `room/squeeze`, `room/displace`, `room/seams` and `room/gusset`. A `Gap` has the new optional field `moves`, with one shift for each box, and `openGaps` reads it. New exports: `squeezeRoom`, `displaceRoom`, `seamRoom`, `gussetRoom`, their defaults and option types, `GUSSET_FADES` and `MoveOptions`.
- 95b151a: PATCH: the option `work` of the highway strategy `search` has new weights for its units. No default changes, and no route of a default changes.
  
  - The lane order is faster, so a lane step has no weight now. A step of the score has the weight 7 in place of 13.
  - One million units keep their time: approximately 1.9 ms to 3.2 ms on a CI runner.
  - On a dense board, a budget measures more plans than before. For example, a budget of 1000 on 250 boxes measures 16 plans in place of 9.
- 7cd4e4b: The search for the clear way of a level link does less work. Each route and each level link stays the same.
  
  - The heap of the soft search keeps one entry for each open vertex. A lower cost moves the entry.
  - The step that pulls a path tight stops at the first box that the path does not go through.
  - The new method `Obstacles.throughOther` tells if a segment goes through a box that the caller does not know.
- 7cd4e4b: PATCH: two new strategies by key, with no change of a default: `router/stress` and `room/springs`. The router `stress` moves the bends of `shared` by stress majorization (RULE-008). The room strategy `springs` balances the gaps as springs against one spring of the board (RULE-055). New exports: `stressBends`, `stressStrategy`, `springBalance`, `springRoom`, their defaults and their types.

## 0.22.0

### Minor Changes

- af394fa: The router `rules` has the term `image` on the selection `free-image`: the image loss of the router `image` is a term of a rule file. A rule with the term `angle` can have a `window`, the number of legs that it reads on each side of a crossing. The presets `torque` (RULE-049) and `image` are new. `TermContext` has two new fields, `countOf` and `imageOf`, so a caller that makes its own context adds them. The other presets give the same routes.

### Patch Changes

- af394fa: The setup of the join of the corner graph is cheaper. The parts of the graph come with its links, and the labels of the free regions join runs of cells. The links, the routes and the counts of the join stay the same.
- af394fa: The corpus gets four new sets. `screen-v8` has one board under each value of the sizes of the boxes, and the family `walled-level`. `counts-v1` has boards of 1, 10 and 1000 boxes, and `counts-10k-v1` has boards of 10,000 boxes. `online-v1` has boards that grow box by box, so a screen measures the stability of a router at each arrival. The family `cells` gets the dimensions `sizes` and `count`. The new exports are `SCREEN_V8`, `COUNTS_V1`, `COUNTS_10K_V1`, `ONLINE_V1`, `CELL_SIZES`, `CELL_COUNTS`, `arrivalBoard` and `arrivalFamilies`.
- c791ccf: The router `corners-smooth` keeps its routes near the board when a free plug moves to an open side. The curve between two outer sides went up to 780 units out of the board on `packed-grid`. Now the way around with round corners also takes part, and the shorter way wins.
  
  The class `WayFinder` gets the method `around`: the way through the corner graph, also when the plugs are in clear view.
- af394fa: PATCH: thirteen new strategies by key, with no change of a default: `room/rudy`, `room/desire`, `room/sandpile`, `room/prices`, `curve/schematic`, `curve/pegs`, `curve/rod`, `curve/pick`, `group/vote`, `group/corridors`, `plugs/diagonal`, `levels/simplify` and `levels/medoid`. `catalogOperators` gives them with their typed options. New exports: the function and the option types of each strategy.

## 0.21.0

### Minor Changes

- 35566b3: The control `border-walk` (`borderWalkRouter`) goes over the corners of the boxes with no clearance. It reads 0 on `route.through`, so a claim on that measure needs a second measure. No chooser offers this control. The screen has the new measure `R5.length`, the sum of the lengths of the routes.
- 35566b3: A node can have a `margin`, one number or one number for each side, as a box of `layout-contract` has.
  The margin is a ring around the box. No route goes into the ring, apart from the stub that leaves the box at a right angle.
  A packer that packs the grown boxes and a router thus read the same clearance from one field.
  Each router, each router strategy and each highway router reads the field, in `route` and in a session.
  The new function `withBoxMargins` gives a router of a caller the same margins, and `ringBreaks` counts the routes in a ring.
  A graph without margins gets the same bytes as before.
  When the rings close each way, they shrink until a lane fits, so no route goes through a box to keep a margin.
  The form `inputGraph` of a contract file keeps the margins, so an input with margins gets other routes than before.
- 35566b3: The router `corners` gives an edge between two frames three legs: from the source to the wall of its frame, around the other frames, and from the wall of the other frame to the target. The two inner legs share the rooms of the inner edges, so the route goes through no box of a frame. When a leg has no route, the edge keeps the outer way of the version before.
  
  `measureRouteFaults` and `checkProperties` do not count a frame that holds an end of the route. New exports: `framesOf`, the type `FrameItem`, and the input families `NESTED`, `TREE` and `GEOMETRIC`. A graph with no edge between frames keeps its bytes.
  
  An inner route, and a join of two legs, keeps no stop on a straight line between its two neighbours (`dropStraightStops`, a new export). The path of the route stays the same.
- 35566b3: Each keyed router has a fingerprint: a hash of its routes on fixed probe boards. `routerEntries` gives each keyed router with its field `fingerprint`, and `ENTRY_FINGERPRINTS` is the table of the release. A consumer routes again only the routers with a changed fingerprint. `readEntry`, `fingerprintProbes` and `fingerprintFindings` read and compare the table.
- 35566b3: Two geometric decisions near zero take the exact sign of `@mark1russell7/predicates`. A float filter answers first, so only a near case costs more.
  
  - `segmentHitsBox` and `segmentHitsRect` give the correct answer for a segment that touches a corner of a box, or passes it by less than the rounding.
  - The router `repel` finds the side of a box against the chord of a route with no rounding.
  
  A route of `repel` can change when the middle of a box is on the chord within the rounding. The function `segmentBoxDistance` can change by the size of the rounding. This change is MINOR, because a changed decision can change a route.
- 35566b3: The default fit of `routePortfolio` takes its time target from measured residuals, one target for each size band. At 41 to 64 nodes, the rule `all` at the cap 1.5 runs `hw:growth` again, and the rule `collection` at the cap 1.25 runs `hw:lanes`. Up to 24 nodes, three cells of the caps 1.1 and 1.25 run fewer members. At 25 to 40 nodes, the rule `all` at the cap 1.1 runs its second member at all sizes. The default rule and cap (`collection` at 1.5) do not change.
- 35566b3: The grouping rule `keys` has the option `nest`. With it, a key is a path, and each `/` starts a group in a group. The default stays: each key is one group.
- 35566b3: `highwayCurves` takes the offset of the lanes at a join from the same leg for each direction. Before, two lanes in opposite directions could shift on two different legs, and there they crossed.
  This occurs where two ways with the same lanes have a different room. The narrower way gives the offset. The painted lanes of the router `shared-all` lose 390 crossing points on 84 boards.
  
  The new function `chainLanes` gives each chain of open ways one lane width, the smallest one of the chain. Its result is a source for `laneRoutes`, `pullApart` and `highwayCurves`.
  A lane then keeps its distance through each join, and no lane goes nearer to a box. The lanes are nearer to each other, so the function is a choice of the caller.
- 35566b3: Each row of `MEASURES` has the new fields `min` and `max`, the range of the values of the measure. `RANGES` gives each range with its reason. The unit texts name no range: a share and a flag have the unit `share`, a signed value has `no unit`, and the share of the gap has `ratio`.
  
  - `route.backtrack` and `treeCost` stay from 0 to 1 also for a result with more routes than edges, or with a node two times in an item. A valid result keeps its values.
  - The lengths of Z10 and Z12 are over the width `W` of the board, not over the unit of the board. The new function `boardWidth` gives `W`. Thus a stability value compares across boards of different sizes.
- 35566b3: A free plug moves to an open side of its box when the side that faces the other end is closed. On a board of boxes that touch, a route between two boxes at the edge goes around the outside of the board. Before this version, that route went through the boxes between them.
  
  This changes the default output of `corners`, `shared`, `shared-all`, `trunks`, `sections` and the highway strategies on such boards only. A route that goes through no box keeps its bytes. With `outSteps: false`, no route changes.
- 35566b3: The space `routeSpace` holds the 10 opt-in routers `adam`, `annealing`, `attraction`, `canals`, `nudge`, `repel`, `reroute`, `springs`, `tight` and `seams` as named points, and the control `shared-ways-all`. The new export `routerOfConfig(config)` gives the `Router` of a config. `configOfMember` gives the named point for a name without a form. The routes of each router stay the same.
- 35566b3: The new export `pointAtFraction(line, t)` gives the point and the unit tangent at a share of the length of a polyline or a curve. A renderer uses it to put a label or an arrow along a route.
- 35566b3: The portfolio router is a point of `routeSpace`: the option `portfolio` of the new stage `combine`, with the params `rule` and `cap`.
  
  - The version of the space is 2. Each config of version 1 keeps its id. A seeded sample of the space gives other configs, because the space has one more stage.
  - `routeConfig` of the named point `portfolio` gives the routes of `portfolioStrategy`.
  - `configOfMember("portfolio")` gives this point, and it gave a reason before. `MEMBER_MISFITS` has no row for it.
  - MINOR before 1.0, because the result of `configOfMember("portfolio")` changes.
- 35566b3: Add the opt-in router `rules`: a rule file as data compiles to one energy, and one solver moves the free legs or the free points of `shared` down it. The new exports are `rulesRouter`, `rulesStrategy`, `solveRules`, `compileRules`, `checkRules`, `freeVariables`, `sendBack`, `dropCauses` and the rule files `ADAM_RULES`, `ELASTIC_RULES` and `REPULSION_RULES`. The router `adam` runs the file `ADAM_RULES` and keeps its routes.
- 35566b3: The new option `baselines` of `screen` names the built-in strategies that run as the baseline. A narrow rerun then runs only the baselines of its verdict.
- 35566b3: The crossing count reads an end that lies on another segment by the rule of a shared run. It compares the side where a route joins the run with the side where it leaves.
  
  - Before, the float sign of the end decided. It left out a crossing when the end lay on the line.
  - The counts rise by approximately 5% on the screen boards.
  - `countCrossings` has the new option `routes`, `crossingAngles` has the new parameter `routes`, and `paintedCrossings` is new.
  - A board with more than 20 000 pairs of routes to read keeps the count of the signs, and `crossingsEstimated` is `true`.
  - MINOR before 1.0, because the value of a measure changes.
- 35566b3: `strategyCatalog` is each strategy as data, in the shared form of `@mark1russell7/layout-contract`. The package also holds it as `strategy-catalog.json`.
  
  - The option types and functions (`listOptions`, `sweepOf` and the others) come from `layout-contract`, under the same names.
  - An option without a default says why in `noDefault`.
  - `checkOptions` stays here, because it refuses a text for an option of the type `strategy`.
  - MINOR before 1.0, because the type parameters of some option types change. No route changes.
- 35566b3: A route that goes through no box, but passes nearer than its line is wide to a box, has the new field `near` with the ids of those boxes. The new export `NEAR_WIDTH`, 1.1 units, is that width.

### Patch Changes

- 35566b3: The corpus gets two new sets. `screen-v7` has one board under each value of the cells of obstacles, groups, ports and box shapes. `changes-v1` has 30 change sequences, so a screen measures the stability of a router under each change. The new exports are `SCREEN_V7`, `CHANGES_V1`, `CELLS`, `CELL_FAMILIES`, `applyChange` and `cellCoverage`. `graphInput` writes the shapes of the boxes and the obstacles.
- 35566b3: PATCH: the choosers `board-portfolio`, `crops`, `fireflies`, `search` and `adam` take the option `crossingCount`: `drawn` (the default, with no change of the output) or `pairs`. New exports: `choiceCrossings`, `CROSSING_COUNT_KINDS` and the type `CrossingCountKind`.
- 35566b3: `exactStretches`, `measureQuality` and `checkProperties` are faster on a dense board. Each value stays the same.
- 35566b3: The option `lambda` of the highway strategy `diffusion` accepts values up to 4. The limit was 2. The default stays 1, and each old config keeps its id and its routes.
  `configOfMember` gives a point for `w3a:diffusion-l3`.
- 35566b3: PATCH: six new strategies by key, with no change of a default: `highway/savings`, `highway/current-corridors`, `highway/grassfire`, `group/termites`, `router/angle-cross` and `whole/layers`. A `Section` has the new optional field `hub`, the place of its hub. `CornerGraph` takes an optional list `points` in place of the corners, and it has the new method `pathThrough`. The functions `bundleTerminal`, `discountedCorridorPlan` and `blurImage` are new exports.
- 35566b3: PATCH: six new strategies by key, with no change of a default: `highway/concave-convex`, `highway/currents`, `highway/cut-streets`, `plugs/auction`, `router/rip-up` and `whole/moats`. The function `moatFloor` gives the lower bound of the ink that `whole/moats` compares with.
- 35566b3: `fixPorts` has the new option `plugs`. With `true`, the output also has the field `plugs`: the node, the port, the point and the side of each port that the call fixed. Without it, the output does not change.
- 35566b3: The step `curve` has four more strategies: `hobby`, `bspline`, `biarc` and `superellipse`. Each one has its options, its schema and a function without the registry. The types and the defaults of `curveOf` do not change.
- 35566b3: PATCH: `countCrossings` and `measureQuality` give a full count up to 20,000,000 crossings. The old limit was 20,000 segments. Above the budget, the estimate has a 95% interval. New exports: `readCrossings` and `CROSSING_BUDGET`. `measureQuality` takes optional options.
- 35566b3: The highway strategies `fdeb`, `hdbscan`, `spectral` and `resistance` have the new option `groupWeight`, from 0 to 1. The compatibility of two edges of two groups gets the factor `1 - groupWeight`, so a mixed bundle splits. The default is 0, and it changes no route. The new measure `bundlePurity` (`route.bundle.purity`) gives the share of the largest group on the shared ways.
- 35566b3: The functions `signTestPower`, `kendallTau`, `bootstrapMedian` and `regionBounds` use the functions of `rigor-statistics` and `layout-contract`. Each result has the same bits as before.
- 35566b3: The routers `sections` and `sections-tree` have the option `hubTest`. With `direct`, a way through the hubs is measured on the direct way around the nodes, so a board with closed walls keeps shared ways. The default `line` gives the same routes as before.
- 35566b3: A new opt-in router `image` (RULE-027, RULE-029 and RULE-031), with its key `router/image`. It moves the free points of the routes of `shared` down the gradient of a loss of an image of the drawing. `imageLoss` gives the loss and its gradient, and `imageRoutes` moves the routes of any router. The output has no more crossings and no more breaks of a hard rule than its input. The default routes do not change.
- 35566b3: The containment test `Obstacles.inside` counts the pad of each box within `pad` of the point. Before, it read only the grid bucket of the point, so a box in the next bucket did not count its pad. A corner in that pad stayed in the visibility graph. Some routes of `trunks`, `sections` and the routers that use their graph get other points on boards with dense groups. This version is a PATCH: it corrects a fault, and it changes no export.
- 35566b3: The join of the corner graph skips each corner in the shadow of a box, because that corner has no sight. The links and the routes stay the same. The largest maze boards need 80 times fewer sight tests in the join. A limit of `joinWork` that stopped the join before can now let it end. `CornerGraph.joinTests` gives the count of the sight tests.
- 35566b3: The lane order of a dense run is faster. A compare of two lanes reads the length of their common part from a table, and does not walk it. Each route stays the same.
- 35566b3: The new function `longStubs` makes the plug stubs of a bundle longer, so that the arcs at the plugs get the smallest radius. The room benchmark has a row for it.
- 35566b3: The marks `through` and `near` of the routes need less memory. The test of a box makes no new box, and the list of the ids has no free room. On a dense board of 1,000 boxes and 4,000 edges, the router `plugs` makes 100 MB of objects in place of 410 MB. No route and no mark changes.
- 35566b3: A row of `MEASURES` can have the field `inactive`: the reason why each correct output has the same value. Ten measures have it, for example `route.level.link-ends`. `activeMeasures` gives the other measures, and `guardMeasure` refuses an inactive measure as a guard. A record of the screen has no `route.bundle.runs` when the result has no shared segment. `passesQ95` and `Q95_FLOOR` give the guard on the stretch with a floor of 1.1. This version is a PATCH: it adds exports, and it corrects a measure.
- 35566b3: PATCH: nine new strategies by key, with no change of a default: `plugs/golden`, `plugs/spill`, `group/lines`, `group/foam`, `group/sorting`, `levels/ladder`, `levels/frontier`, `room/fill` and `room/remodel`. New exports: `catalogOperators`, `CATALOG_OPERATORS` and the functions and option types of each strategy.
- 35566b3: The portfolio router builds each corner graph one time. Before this version, the key and each member built an equal graph again. The outputs keep their bytes. `PortfolioRoute` has a new field `graphs`. It counts the graphs that the pick built, and the uses that needed no new graph.
- 35566b3: The routes along one highway plan need less memory. The function keeps no lists for a next plan, and it makes the reverse of a route one time, not one time for each shared run. On a dense board of 1,000 boxes and 4,000 edges, the peak of the router `gaps` is 260 MB or less in place of 376 MB. No route, no lane order and no count of the work changes.
- 35566b3: `PICK_SCHEMA` declares the thresholds of `pickLevel`, and `GUTTER_SCHEMA` declares the options of `gutterRoutes`. One declaration of `bendCost` holds the range for `corners` too. The list `OPTION_RECORDS` holds each option record that no strategy has. `listOptions`, `optionDefaults`, `checkOptions`, `clampOptions` and `checkSchema` take such a record. This version is a PATCH: it adds exports, and no output changes.
- 35566b3: PATCH: two new opt-in measures. `Z11b` tells how many routes that do not touch a moved box change. `B5b` counts the pairs of lanes that cross at the ends of a run. New exports: `laneBreaks` and `commonWay`.
- 35566b3: The interval of a sampled pair count comes from `uStatisticInterval` of `@mark1russell7/rigor-statistics`. Before, `routePairCrossings` had its own bootstrap, and its interval was too narrow at a small sample. For 8 of 40 routes, the interval now holds the full count for 192 of 200 seeds, from 177. A sample has 3 routes or more. The count `pairs` does not change for a sample of 3 routes or more, and a count of all routes does not change.
- 35566b3: The plug strategies `spread` and `leaders` keep the rows of two walls apart near a corner of a box. A board without a `rowHeight` keeps its plugs. The measure R18 has the new value `corner`: the number of pairs of rows that overlap near a corner.
- 35566b3: The first step from a plug does not end on the wall of a box. When two boxes stand exactly one margin apart, the step takes half of the margin. No route at the default options changes. The README states what a margin promises.
- 35566b3: A record of the screen has the optional fields `msRuns` (the time of each repeat) and `env` (the computer of the run). `benchRun` gives `msRuns` next to its row.
- 35566b3: The screen has the measures that the research notes ask for: the ink over its floor, the tracing load, the ink hot spots, the monotone share, the leg alignment, the badge overlaps, the loops of the shared segments, the thin lanes and the growth of the wide links with the zoom, and the curvature extrema. `M1.openGaps` gives the area of the board after its gaps open to the lanes, and `M4.laneOnly` counts the lanes that go through a box although their route does not. New exports of `/bench`: `inkFloor`, `inkOverFloor`, `hotSpots`, `networkLoops`, `legAlignment`, `monotoneShare`, `badgeOverlaps`, `thinLanes`, `wideLinkGrowth`, `curvatureExtrema`, `openGapsArea` and `lanesOnlyThrough`. `routeGaps` of the room gives the need of each gap for routes that are already there, and `LinkFaultOptions` has the callback `onThrough`.
- 35566b3: The plug strategy `assign` reads the `rowHeight` of the ports, as `spread` and `leaders` do. The gap of a wall is at least the height of its tallest row. So a board with rows taller than 24 needs no `plugGap` above the limit of the schema. A board without a `rowHeight` keeps its plugs.
- 35566b3: The highway strategy `search` is faster. It keeps the routes and the parts of the score that a move does not change. Each plan stays the same. The new option `full` of `searchRun` routes and scores all the edges of each plan.
- 35566b3: The routers `shared`, `shared-all` and `shared-stretch` read their option `smooth`. Before, the option changed nothing. The own stretches of a route get round corners, and a shared stretch keeps its points. `WayFinder` gains `clearCurve` and `rounded`. No route changes with the option off, which is the default.
- 35566b3: Each option of `routeSpace` declares that it supports only nodes with the shape `rect`. This version is a PATCH: the space gets one more field, and no config, id or route changes.
- 35566b3: PATCH: the new highway strategy `corridors+split-hysteresis` and its gate `splitHysteresisGate`, with no change of a default. An edge leaves its highway after some runs with a narrow gap or a long detour, and it joins again after more calm runs. A plan keeps the memory in the new optional field `splits`. The new measure `Z13.flicker` counts the joins and the leaves of each edge over the seeded edits, and `compareAnyStep` has the new option `edits`.
- 35566b3: Each strategy has a source file and a test in the folder of its step, and a test holds this rule. No output changes.
- 35566b3: Three new grouping rules: `agglomerative` merges near groups from the bottom up, `leiden` finds the groups that keep the most edges inside them, and `pack` fills groups for boards of 100 000 nodes. The rule `cut` has the new options `boxCost`, `refine` and `band`. The defaults of `cut` give the same groups as before.
- 35566b3: The independent check of the field `through` reads a depth of 1e-6 or less as a depth of 0. Before, a route on a wall with a depth of 6e-14 got the class `band`, and not `wall`. No contact and no route changes.
- 35566b3: The option `trueShapes` also reads a polygon with its holes, an ellipse, and a rectangle that is a part of the box. A way goes around the shape, and a way between two nodes in a hole stays in the hole. `Obstacles` gets the method `outline`, and its method `touches` reads the shapes too. This version is a PATCH: before 1.0.0, a feature raises PATCH. No default route changes.
- 35566b3: The router `corners` and the `WayFinder` get the option `trueShapes`. With it, a way goes around the disc of a node with a circle as its `shape`, not around its box. The constructor of `Obstacles` gets a third parameter with the same option. This version is a PATCH: before 1.0.0, a new option with a default that keeps the old behavior raises PATCH. No default route changes.
- 35566b3: The router `corners` has the option `turnHooks`. A route that leaves a free plug and comes back past the wall tries the other sides of the box, and the best way stays.
  
  - On 84 boards, 25 of 6 307 routes have such a hook. With the option, 2 hooks stay, both at a plug that the graph fixes.
  - The default is `false`, so each route keeps its bytes. A plug with a fixed side keeps its side, and the options `plug` and `plugGap` own their plugs.
  - `routeSpace` has the option as a param of `corners`.
  - PATCH before 1.0: a new optional option with the old behaviour as its default.
- 35566b3: PATCH: `variantsOf` gives the variants of a strategy: another metric, another neighbour graph, another order of the edges, a repair step or a cost for each link. The routers take the new option `linkCost`. Its default 0 changes no route. New exports: `VARIANT_TRANSFORMS`, `VARIANT_KINDS`, `EDGE_ORDERS`, `orderEdges`, `inEdgeOrder` and the functions of each transform.
- 35566b3: The new function `withFrames(router, options)` gives a router that routes the outer edges and the inner edges of the frames in one call. The given router routes the outer edges, and `frameRoutes` routes the inner edges.

## 0.20.0

### Minor Changes

- e7e252b: The release train: the ranges of @mark1russell7/layout-contract change to a version outside the old range. This release has breaking changes.

## 0.19.5

An automated dependency update changes the shipped files, so this PATCH ships them.

## 0.19.4

This version is a PATCH: the repository moved to metrograph-labs. The fields `repository` and `homepage` of `package.json` and the links of the README name the new repository. The code does not change.

## 0.19.3

This version is a PATCH: three private functions use their home, and the range of a dependency goes up. No output changes.

### The nearest point of a segment comes from its home

- The router `adam` uses `nearestOnSegment` of `@mark1russell7/layout-contract` for the point of a leg nearest to a point.
- `nearestOnLine` of `sbeb` uses `nearestOnSegment` for each leg. Its choice between the legs does not change.
- The error of a clothoid fit uses `pointSegmentDistance` for the distance to each leg of the dense polyline.
- Each of the three copies had the float formula of the home. Thus each route, each curve and each record has the same bytes.
- The range of `@mark1russell7/layout-contract` is `^0.10.6`, the first version with `nearestOnSegment`.
- The roadmap item NEAREST-COPIES moves the other five copies.

## 0.19.2

This version is a PATCH: it adds two functions and their types. No output changes.

### Two measures of the joins

- The new function `falseJoins(graph, routes, options)` gives the measure B12: the share of the ink where edges of two groups or more read as one line.
- A point of a leg is a false join when edges of two group keys draw the leg.
- A point is also a false join when a parallel leg of a different key is nearer than `near` and its projection covers the point.
- The group key of an edge comes from the option `rule`, with the default `byCollection`. An edge without a key is a group alone.
- The options `near` and `maxAngle` have the defaults of `routeSeparation`: 4 units and 5 degrees.
- The result has the share, the length of the false joins, the ink and the values of each edge.
- The new function `curveAgreement(routes, curve, options)` gives the measure C12: the gap between the drawn curves of routes on a run of points that they share.
- The parameter `curve` gives the drawn curve of a route, for example with `curveOf`.
- The result has the count of the runs, their length and the length that the function read. It also has the length with a gap above `apart`, the share and the largest gap.
- A count of 0 tells that the routes share no run. Thus a gate can tell "no read" from a good value.
- The defaults are 1 unit for `apart`, 0.25 for `tolerance` and 1 unit for `step`. The option `ends` keeps the ends of each run out of the read.
- No suite, no screen and no gate reads the two measures. `measureQuality` and the type `Quality` do not change.
- The note on the measures has the rows B12 and C12.

## 0.19.1

This version is a PATCH: it adds an optional method, a type and an export. No output changes.

### A session of a router

- The type `Router` has a new optional method `session(graph)`. It gives a `RouterSession` with `route(edges)` and `dispose()`.
- `session.route(edges)` gives the result of `router.route({ ...graph, edges })`: the same routes, the same points and the same notes.
- The session of `cornersRouter` keeps the obstacles and the corner graph of the nodes. A route of a few edges among many nodes does not make them again.
- The new function `routerSession(router, graph)` gives the session of each router. A router without the method gets a session with no kept work.
- A copy of a router of `cornersRouter` with a different `route`, for example `withRepair(router)`, gets a session with no kept work. Thus it keeps its own results.
- The session holds a snapshot of the nodes. A change of a node needs a new session.
- A test compares the session with the plain route on 350 sets of edges for 10 sets of options of `corners`, and on 105 sets for 3 other routers.
- The script `scripts/session-time.ts` times the plain route and the session for 2 edges among 400, 800 and 2000 nodes. The workflow `Records` starts it.

### The stamps of a long session

- A grid and the search of a corner graph mark their entries with a stamp. Each query takes the next stamp, and a mark is a 32-bit value.
- A session keeps its grids and its corner graphs for each route, so a stamp can come to the largest 32-bit value.
- At that value, a grid and a search set their marks to 0 and start again at the stamp 1. The cost is one test for each query.
- Without this new start, a grid gives an item more than one time after 2^31 queries, and a search does not end after 2^31 searches.
- The search of `SoftGraph` has the same stamps and the same new start. No session keeps a `SoftGraph`.
- A test lowers the limit, so that one session comes to it many times. Each result keeps the value, the bytes and the work of the default limit.

## 0.19.0

The release train changes the range of `@mark1russell7/rigor-generators`, `@mark1russell7/rigor-statistics` to a version outside the old range. The public types name @mark1russell7/rigor-generators, @mark1russell7/rigor-statistics, so its new version outside the old range can change them.

### Breaking

- The range `^0.1.1` of `@mark1russell7/rigor-generators` in `dependencies` does not hold `0.2.0`, so it changes.
- The range `^0.1.22` of `@mark1russell7/rigor-statistics` in `dependencies` does not hold `0.2.10`, so it changes.

## 0.18.0

The release train changes the range of `@mark1russell7/layout-contract` to a version outside the old range. The public types name @mark1russell7/layout-contract, so its new version outside the old range can change them.

### Breaking

- The range `^0.5.1` of `@mark1russell7/layout-contract` in `dependencies` does not hold `0.10.0`, so it changes.

## 0.17.1

This version is a PATCH: it adds an export and an optional parameter. No output changes.

### The pick of a level

- `itemSizes(levels, side)` takes an optional side, `long` (the default) or `short`. The type `ItemSide` names the two values.
- The new function `pickLevelOf(levels, scale, options)` picks a level from the levels themselves. Its options are the thresholds of `pickLevel`, `side` and `minItems`.
- With `minItems`, the search from fine to coarse stops at a level with fewer items. When no level passes, the pick is the coarsest level with enough items.
- Without `side` and `minItems`, `pickLevelOf` gives the result of `pickLevel`. A test compares a rule with one threshold on 400 random sets of levels.

## 0.17.0

This version is a MINOR before 1.0, because default routes of `sectionsRouter` change. The public API does not change.

### Routes that change

- A way through the hubs that goes through a box gives way to the direct way, when the direct way goes through no box (SITE-HUB-THROUGH).
- The way goes through a box when a piece between two hubs has no way. A step from a plug into a box does too.
- The options `margin: 20, stretch: 3, cap: 6` move 4 of 6,307 routes of 84 boards. Their `route.through` goes from 296 to 292.
- With the default options, no route of these boards moves. The option `outSteps: false` keeps the routes of 0.16.0.

## 0.16.1

This version is a PATCH before 1.0: it adds two strategies, a new optional field and new exports. The default routes do not change.

### Strategies

- The curve strategy `elastic` (NAT-026) is an elastic band on the polyline of a route. Springs pull the band taut, and the boxes near it push it away. A spline goes through the band.
- When a route has no band, `elastic` gives the spline of the polyline with the plug normals. Thus the curve leaves along the normal of each plug.
- The plug strategy `charges` (RULE-054) pushes the free plugs of a side apart as equal charges. A spring pulls each plug to the place of `facing`.
- `routeSpace` has 10 plug options. The record `space-size/1` counts 1016275071962 base configs.

### The rules of a curve

- A curve strategy can declare `curveRules`: `g1` for a curve with no kink, and `normals` for a curve that leaves along the plug normals.
- The bench checks the rules C1 and C10 of each strategy that declares them. Before, the bench checked a fixed list of names. Thus a variant of a screen got no check.
- The built-in curves declare the rules that the fixed list gave them. The results of the bench do not change.

### Exports

- `elasticCurve`, `relaxBand`, `ELASTIC_DEFAULTS`, `ElasticOptions` and `ElasticStrategyOptions`.
- `chargeEnds`, `chargePlugs`, `CHARGE_DEFAULTS` and `ChargeOptions`.
- `CurveRules`, and the optional field `curveRules` of `Strategy` and `StrategyDefinition`.

## 0.16.0

This version is a MINOR before 1.0: the routes of two routers change in their last bits.

### Routes

- `inflectionCurve` takes its powers as products, not with `**` (POW-PORTABLE). In Node.js, `x ** 3` and `x ** 4` give different last bits on Linux and on Windows.
- The routers `plugs` and `corners` with `smooth` give the same points on each system. The points of their curves move by at most 6e-12. No route changes its count of points.
- The record of the gate `through-check/7` changes in 6 rows of `plugs`. In 5 rows, a depth moves by less than 2e-13. In `packed-grid`, the route `0:e115` had a depth of 0, and it has a depth of 6e-14. Thus its class changes from `wall` to `band`.

### Dependencies

- The range of `@mark1russell7/rigor-statistics` is `^0.1.18`. It was `^0.1.5`. The interval of `routePairCrossings` does not change.

## 0.15.2

This version is a PATCH before 1.0: two new exports. No route output changes.

### New

- `EPS_STEPS` is the count of grid steps in one unit, from the tolerance `EPS` of `layout-contract` (PAINT-TIE).
- `snapToEps(point)` puts a point on that grid.

### Measures

- The painted count of the bench reads its points on the grid `EPS_STEPS`, as `routePairCrossings` does. Thus a shift far under the grid does not move a touch.
- `PAINT_COUNTER` of the bench is 2. A painted count of version 1 does not compare with a count of version 2.

## 0.15.1

This version is a PATCH before 1.0: a new optional parameter, new fields and new exports. No route output changes.

### Measures

- `routePairCrossings(routes, options)` takes the optional `maxPoints` and `seed` (BENCH-PAIRS-HEAP). Above `maxPoints`, the count reads a seeded sample of the routes, and `estimated` is true.
- A sampled count gives a 95% interval in `low` and `high`. A full count has `low` and `high` equal to `pairs`.
- `contactSampled` is true when the contact count comes from a sample of the shared vertices. Then the interval is too narrow.
- The suite passes `PAIR_POINTS`, 1 000 000. Each board up to 10 000 nodes keeps a full count.
- The suite rows give `R1.pairsLow`, `R1.pairsHigh` and `R1.pairsContactSampled`.

### New

- `RoutePairOptions`, `PAIR_POINTS`, `sameKind` and `withoutMixedKinds`.
- `MeasureInfo.estimatedBy` names the flag of a count that can come from a sample. A gate does not pair an estimate with a full count.

## 0.15.0

This version is a MINOR before 1.0, because default routes change and the public types name `layout-contract` 0.4.0.

### Read this first

- The `seams` screen has not run at this version. So `seams` stays off the site, and it has no verdict.
- The body count of `measureHighways` reads 0 on `shared-all` because of a fix of the measure. This figure is not a gain of the router.
- The end count of `shared-all` falls from 2375 to 720 on one board only, `case-many-groups`. Do not read it as a general figure.
- The old and new body figures come from different counters, so they do not compare. The version is in `BUNDLE_COUNTER`.
- On 75 boards, `shared-all` reads 0.417 of `corners` on `route.crossings` and 1.033 on `route.crossings.pairs`, as medians.
- The pair count of `shared-all` stays under `corners` on 4 families: `bottleneck`, `comb`, `maze` and `walled-level`.
- So a lower `route.crossings` alone does not show a gain for a router that shares segments.

### Routes that change

- The lanes of each side of a run or trunk compress to fit its free room (LANE-ROOM). A lane can move. The closed routes do not change.
- A margin is a preference, not a wall (PLUG-OUT-BLOCKED). A route on `escape` can change. The option `outSteps: false` is the way back.
- The first stop of an inner route lies on the bounds of its room (INNER-SPIKE). The default digests of the 150 boards stay the same.

### Measures

- `route.crossings.pairs` and `routePairCrossings` count the pairs of routes that cross, at a shared vertex and on a shared stretch too (ROUTE-PAIRS).
- `measureHighways` reads the crossing point of two pieces, not the middle of a sampled piece (BUNDLE-COUNTER). No route moves.
- Above 20 000 segments, `route.crossings` is an estimate. On the benchmark, it reads up to 16.03% off a full count.

### New

- `strategyOfKey` and `KEYED_STRATEGIES` find a strategy from its key (CATALOG-LOOKUP).
- `configOfMember` gives a member of the portfolio its point in `routeSpace` (MEMBER-POINTS).
- `corners` marks `through` on an inner route that goes through a box of its room (INNER-THROUGH).
- Each lane that the lanes bring to a box has the mark `outOfRoom` (LANE-ROOM).
- The 11 opt-in routers reach the compare page, the strategy cards and the bench (PHYSICAL-VISIBLE).

### Not in this version

- The controls `one-trunk` and `perimeter` are not in this version.
- The read of the sample of `route.crossings` (CROSSINGS-SAMPLE) and the exact count (CROSSINGS-LIMIT) are not in this version.
- The grid of the painted count (PAINT-TIE) and the measure of true shapes are not in this version.

## 0.14.0

This version is a MINOR before 1.0, because default routes change and callers hash them.

### Routes that change

- The corner graph joins its parts when closed regions split it (CORNER-REACH). A route on such a board can change. Each other board keeps its bytes.
- Larger boards change more. Boards of `maze` that change go from 4 percent at the default size to 39 percent at the largest size.
- A route with no way says so in its record, with the field `through`. This field also applies to the router `seams`.

### Cost

- On 29 of 48 boards, the join does its work and gains no link. On those boards, the median added time is 0.20 ms.

### A limit

- At `levelJoinWork` 0, a level link of walled items can go through a wall box, and no link is lost.
- A level link can go through a box on the real router, with or without the join. The item LEVEL-CROSSINGS measures it.
- The record `scripts/data/level-join/crossings.json` gives the counts. On `maze` at its largest size, 142 of 329 links cross a box.

### New

- The option `rangeShrink` of `assign` (ASSIGN-BOUND).
- The opt-in router `seams` (PASS-SEAMS).
- The set `screen-v4`, the absolute count of pass-throughs and the signal `route.no-graph` (PASS-GRID).
- The input families `channel`, `comb`, `spiral`, `switchbox`, `escape` and `rings` (FAMILIES-WEEKLY).
