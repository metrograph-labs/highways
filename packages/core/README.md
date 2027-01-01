# @mark1russell7/highways

`@mark1russell7/highways` routes the edges of large graphs. It knows no renderer. It takes boxes and edges, and it gives polylines and zoom levels.

The [repository README](https://github.com/metrograph-labs/highways#readme) tells the idea, the routers and the benchmark. The [site](https://metrograph-labs.github.io/highways/) shows a live map.

## Install

```sh
pnpm add @mark1russell7/highways
```

### The bytes of one import

The package has one output file for each source file, and `package.json` has `sideEffects: false`. So a bundler drops each file that you do not import. These are the minified bytes of a user with one import, with the dependencies:

| Import | One file for each source file | One file for the package |
|---|---|---|
| `polylineLength` | 154 | 943,501 |
| `placeBadges` | 5,541 | 943,502 |
| `sharedRouter` | 77,755 | 943,502 |
| `STRATEGIES`, the registry of the strategies | 597,147 | 943,502 |

The test `src/tree-shake.test.ts` holds a limit of bytes for the first three.

### The small routers

The entry `@mark1russell7/highways/simple` has three functions for a caller that counts its bytes. Each one takes a `Graph` and gives a `Result`.

- `straightRoutes(graph)` gives one straight line for each edge.
- `elbowRoutes(graph)` gives horizontal and vertical segments with at most two bends.
- `aroundRoutes(graph, { margin, bendCost })` gives horizontal and vertical ways around the other boxes.

They give no marks (`through`, `near`), and they read no frames, no `along` and no `orbit`. The routers `straight`, `elbow` and `around` of the root entry do. The three functions are less than 7,000 minified bytes together.

## Route a graph

```ts
import { cornersRouter, type Graph } from "@mark1russell7/highways";

const graph: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 80, h: 40 } },
    { id: "b", box: { x: 240, y: 120, w: 80, h: 40 } },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};
const result = cornersRouter({ name: "corners" }).route(graph);
// Each route is a polyline: result.routes[0].points
```

### Margins of the boxes

A node can have a `margin`: a number, or one number for each side. No other route comes nearer to the box than its margin, if there is a way. See [LAYOUT-RECORDS.md](../../docs/LAYOUT-RECORDS.md) for the case with no way.

### The orbit of a box

A node can also have an `orbit`: the space around the box that the lines of other edges keep clear when that is cheap. It has the form of `margin`, but it is a cost and not a rule.
Only the router `around` reads it. A length in an orbit costs `orbitCost` times more, and the default is 4. The orbits of the two ends of an edge are free for that edge.

```ts
import { aroundRouter, type Graph } from "@mark1russell7/highways";

const graph: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 80, h: 40 } },
    { id: "b", box: { x: 400, y: 0, w: 80, h: 40 } },
    { id: "quiet", box: { x: 200, y: -60, w: 80, h: 40 }, orbit: 60 },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};
const result = aroundRouter().route(graph); // The way goes below the orbit of `quiet`.
```

A graph with no orbit gets the same routes as with `orbitCost: 0`.

### Plugs

A node can have `ports`, and an end of an edge can name one of them in `port`. Each plug has one of these forms:

| Form | The place of the plug |
|---|---|
| `{ id }` | The router picks the side and the point. |
| `{ id, side }` | The router picks the point on that side. |
| `{ id, at }` | The plug is fixed at `at`, relative to the top-left corner of the box. |
| `{ id, side, along }` | The plug is fixed at the side start plus `along` times the side length. |

- `along` goes from 0 to 1. The start of `north` and `south` is the left end. The start of `east` and `west` is the top end.
- When the box gets taller or wider, a plug with `along` keeps its fraction of the side.
- `resolvePorts(graph)` gives each plug with `along` a fixed `at`. Each router calls it at the start of `route`.
- The arithmetic is the arithmetic of `portPoint` of `@mark1russell7/layout-contract`. `portOffset` calls it.
- `resolvePorts` throws a `RangeError` for a bad `along`. A bad value is not finite or is outside 0 to 1. A plug with `along` also needs a `side` and has no `at`.
- In an input file, such a plug has `side` and `along`, with no `x` and no `y`.

```ts
const node = { id: "a", box: { x: 0, y: 0, w: 80, h: 40 }, ports: [{ id: "out", side: "east", along: 0.25 }] };
// The plug "out" is at (80, 10). With h = 120, it is at (80, 30).
```

### Plug rules and fixed ports

A plug rule is a strategy of the step `plugs`. It places the free plugs of each edge. A fixed plug stays at its point.

| Rule | The place of each free plug |
|---|---|
| `facing` | The plug faces the other end of its edge. It is the default of the router `corners`. |
| `side` | The search of the route starts from the whole free side. The plug goes where the way leaves the side (WILD-001). |
| `justify` | The plugs of `facing`, then the plugs of each side keep their order and the gap `plugGap` (WILD-002). |
| `spread` | The plugs of each wall share the room of the wall, with the gap `plugGap`, in the order of their far ends. |
| `leaders` | The boundary leaders of EDA-041. The plugs of each wall take the order of `po`, `s` or `opo` leaders, with the gap `slotSpacing`. |
| `assign` | The plugs of each wall go to the ranges of their ports with the gap `plugGap` (PLUG-ASSIGN). The most plugs land in their ranges. The option `rangeShrink` lets a wall take a smaller gap for more plugs in their ranges. |
| `escape` | The ordered escape of EDA-022. The plugs of each wall take the order of the first legs of their ways, with the gap `slotSpacing`. |
| `charges` | Charges on a side (RULE-054). The free plugs of each side push apart as equal charges. A spring pulls each plug to the place of `facing`. |
| `auction` | The plug auction of WILD-003. Each side has even slots, and the plugs of the box bid for them by angle, detour and crossings. |

- `side` gives the plugs of `corners` with `plugs: "side"`. `justify` gives the plugs of `corners` with the same `plugGap`.
- `spread` keeps the room of a wall free of the corner insets (`inset`) and of the fixed plugs on the wall.
  - When the room is too small for the gap, the gap shrinks evenly. No plug drops.
  - The order on the wall keeps the order of the far ends, so the straight lines of two plugs do not cross at the wall.
- `leaders` (EDA-041) uses the walls of `spread`. With `po`, the default, the order on a wall is the order of the far ends along the wall.
  - A `po` stub leaves along the normal and turns one time, so this order gives stubs with no crossing.
  - With `s`, the plugs are the plugs of `spread`. With `opo`, the plugs of a wall go at even places.
  - The ends of one port share one plug. The option `rounds` sorts each wall again by the new places of the far ends.
- `escape` (EDA-022) routes the way of each edge between the facing plugs. The first leg of the way after the stub gives the key of the plug on its wall.
  - With `sort`, the default, the plugs of a wall keep that order with the least moves. With `flow`, they go on even slots `slotSpacing` apart.
  - The option `cornerReserve` keeps a share of each side free at the corners. The option `rounds` routes the ways again from the new plugs.
  - A fixed plug does not move, and a plug of a port with a range stays in its range.
- `charges` (RULE-054) starts from the plugs of `facing`. Two plugs with one ideal place come to rest `spacing` apart.
  - Each of the `rounds` steps is a Jacobi step of the energy. The plugs keep their order on the side.
  - The result has no hard gap: a crowded side gives plugs closer than `spacing`.
  - A fixed plug does not move, and a plug of a port with a range stays in its range. `chargePlugs` gives the places on one side.
- `auction` (WILD-003) gives each side of a box `slots` even slots or more. The free plugs of the box bid for them in an auction of Bertsekas.
  - The cost of a slot adds `angle` times the angle to the far end and `detour` times the extra length. It also adds `crossing` times the crossings of the stubs.
  - Each plug also has a private slot at its facing place, with a large cost. So each plug gets a place.
  - A fixed plug does not move. A plug of a side port stays on its side, and a plug of a port with a range stays in its range.
- The option `plug` of `corners` takes a plug rule. The other routers place the plugs as `facing` does.

A port can have a `range`: an interval of its side, from 0 to 1 as `along` (PORT-RANGE). A free plug of the port goes in this interval.

- A row of a card is an example. Its plug anchors the row only in the part of the wall where the row can sit.
- Each rule keeps a plug of a port with a range in that range. The rule keeps its order and its gap.
  - When the range is too short for the gap, the gap shrinks evenly. No plug drops.
- A port without a range gives the same plugs as before.
- `resolvePorts` throws a `RangeError` for a range with a start after its end, or with a value out of 0 to 1.

A port can have a `rowHeight`: the height of its row on the card, along the wall (PLUG-ROW-GAP). The row is centered on the plug.

- `spread` and `leaders` read it. Two neighbor plugs stay as far apart as the mean of their rows, or `plugGap` when that is more.
- `assign` reads it too. The gap of the whole wall is at least the height of its tallest row. Each row stays on the wall when the room lets it.
- The option `plugGap` stops at 24. For taller rows, give the `rowHeight` of the ports. On boards with rows of 55, it fits as many rows as a gap of 56, or more.
- A free plug leaves the row of a fixed plug when the wall has the room. It goes past the fixed plug when the near part of the wall has no room.
- When the wall has too little room, the distances shrink evenly. No plug drops.
- Two rows on two walls can overlap near a corner of the box. Then the free plugs of one of the two walls move away from the corner.
  - The move stays only when the wall has the room. Each row stays on its wall, and each plug stays in its range.
- A port without a `rowHeight` gives the same plugs as before. The other plug rules do not read it.
- `resolvePorts` throws a `RangeError` for a height that is negative or not finite.

`assign` (PLUG-ASSIGN) solves each wall exactly, up to a limit of work (ASSIGN-BOUND). It has three goals, in this order:

1. The most ends get a plug in their range, with the gap `plugGap` between two plugs.
2. The plugs keep the order of the far ends, so they do not cross at the wall, when goal 1 lets them.
3. The plugs move the least distance from the plugs of `facing`.

- An end without a range has the room of the wall as its range.
- An end that cannot get a plug in its range gets a plug in the room of the wall. No plug drops.
- A test compares `assign` with a search over each order, on 300 seeded walls of up to 8 ends.
- Each wall of up to 8 ends gets the exact plan. Over the limit of work, a greedy sweep gives the plan, and the count of goal 1 is not always the best.
- The record [`assign-gap.jsonl`](../../docs/research/bench/assign-gap.jsonl) compares the sweep with the exact plan on 720 seeded walls of 4 families. The sweep has fewer ends in their ranges on 12 walls. The worst wall loses 3 of 25 ends, on a tight wall of 32 ends.
- The record compares the two plans up to 32 to 64 ends, by family. A family stops at the first size with a wall over 5 s of exact plan. Over that size, the record has only an upper bound, and a plan cannot always reach the bound.

`fixPorts(graph, rule, options?)` runs a plug rule, and gives each free port a fixed `at` and a `side` from the plugs of the rule. Then each router keeps those plugs.

- The rule is a plug strategy, or the name of one in `STRATEGIES` (or in the option `registry`). `plugOptions` gives its options.
- A fixed port keeps its values, and a port of no edge stays free. A port of several ends takes the plug of its first end.
- An end without a port stays free. With `newPorts: true`, it gets a new fixed port with the id `<edge id>:source` or `<edge id>:target`.
- The output is a new graph. The function does not change the input.
- With `plugs: true`, the output also has the field `plugs`: the node, the port, the point and the side of each port that the call fixed. So you do not read them back from the ports.
- The routes of `corners` on the output are the routes of `corners` with the option `plug` on the input.
- The option `ranges` tells what to do with a plug out of the range of its port. With `keep`, the plug moves into its range.
  - With `rule`, the plug stays where the rule puts it. The default is `keep`, but `rule` for `assign`.

```ts
import { fixPorts, sectionsRouter } from "@mark1russell7/highways";

// The rows of each card get plugs on the walls with at least 8 px between two plugs. Then `sections` routes between them.
const fixed = fixPorts(graph, "spread", { plugOptions: { plugGap: 8 } });
const result = sectionsRouter({ name: "sections" }).route(fixed);
```

### Frames

A node can name a frame node in `parent`. A frame is a node that holds other nodes, for example a card that holds rows.

- An inner edge goes from a plug of a frame to a node in the frame. `splitFrames(graph)` finds the inner edges.
- The router `corners` routes each inner edge inside its frame. The route stays in the box of the frame, smaller by the option `frameInset`.
- The route goes around the other nodes of the frame. It leaves the plug of the wall into the frame, along the normal of the wall.
- Each inner route has the id of its frame in `Route.frame`. The inner routes come after the outer routes.
- Each other router gives no route for an inner edge with a plug of a frame.
- To route both in one call, use `withFrames(router, options)`. Your router then routes the outer edges, and `frameRoutes` routes each inner edge. Each edge gets one route at most.
- An outer edge to a plug of the frame routes as before. The outer route and the inner route meet at the plug.
- A sibling edge is an inner edge too (FRAME-SIBLINGS). It joins two nodes with the same `parent`, and no end is a plug of a frame.
  - The `InnerEdge` of a sibling edge has no `plug`. Its `frame` is the parent of the two nodes.
  - The router `corners` routes it in the frame, around the other children. The two ends use the plugs of their nodes, as an outer edge does.
  - A port of the node at an end is not a plug of a frame. The route uses that port.
  - The siblings of a frame in a frame stay in the inner frame.
  - Each other router gives a sibling edge an outer route, as before. `outerGraph` keeps the sibling edges.
  - With `withFrames`, a sibling edge gets only its inner route.
  - A self-loop of a child is a sibling edge. In the mode `corners`, it gets the short stub out and back at one plug, as an outer self-loop does.
  - In the mode `gutter`, a self-loop goes out of one side of the node and comes back into a different side.
- An edge at two depths is an inner edge too (INTERIOR-ROUTE slice 2). It joins two nodes with different `parent` values, and a frame holds the two nodes.
  - The `InnerEdge` of such an edge has no `plug`. Its `frame` is the nearest common frame of the two nodes.
  - The router `corners` routes it in that frame, in the modes `corners` and `gutter`. The two ends use the plugs of their nodes.
  - The route enters each nested frame that holds an end. It goes around the other nodes and around each nested frame that holds no end.
  - A port of a frame that does not hold the other end is a port of a node. The route uses that port.
  - In a room with such an edge, the option `outside` also applies to a box out of the common frame.
  - Each other router gives such an edge an outer route, as before. With `withFrames`, the edge gets only its inner route.
  - An edge from a frame to a node in that frame, without a plug, stays an outer edge.
- An edge between frames stays an outer edge (CROSS-FRAME-ROUTE). It has an end in a frame, and no frame holds its two ends.
  - The router `corners` routes it in three legs. The first leg goes from the source to a plug of the wall of its top frame.
  - The outer leg goes from that plug to a plug of the top frame of the target, around the other top nodes.
  - The last leg goes from that plug into the frame of the target. An end at the top level has no inner leg.
  - The inner legs go around the other nodes of their frames, as the route of an edge at two depths does.
  - The route has no `Route.frame`, and it keeps its place among the outer routes.
  - When a leg has no route, for example with `outside: skip`, the edge gets the outer way between its two ends.
  - Each other router gives such an edge the outer route, as before.
- The default of `frameInset` is the margin of the router.
- A route takes its first stop on the bounds, and each other stop stays in them. A child closer to a wall than `frameInset` gives that wall half of its free strip.
- A parent that names no node, or a cycle of parents, makes each router throw a `RangeError`.
- The option `outside` sets the rule for a node box outside the box of its frame:
  - `throw` (the default) throws a `RangeError`.
  - `skip` gives no route to the edges of that node.
  - `clamp` cuts the box to the bounds of the frame.
- The option `inner` sets the mode of the inner routes:
  - `corners` (the default) finds each route in the corner graph, as above.
  - `gutter` gives orthogonal routes in the gaps between the nodes and in the strips at the walls.
- In the mode `gutter`, a route uses the whole box of the frame. The mode does not use `frameInset`.
- A route of the mode `gutter` goes into its row at the port, or at the left or right end of the row.
- The plug stub stays perpendicular to the wall. A plug that is level with its row gives only the stub.
- The option `bendCost` is the cost of one bend in units of length. A larger cost gives fewer bends. The default is 16.
- Each gap that two or more routes share gets one lane for each route. The lanes are evenly spaced, in an order with few crossings.
- The space between two lanes is the margin of the router. In a narrow gap, the space becomes smaller.
- Each way has the field `room`: the distance to the nearest box on each side. `laneRoutes` and `pullApart` keep the lanes of each side in it, in their order, and 1 unit from the box.
- Two lanes of a side stay at least `LANE_LEAST` apart. A lane that then reaches a box gets the field `outOfRoom`. So a renderer can show that lane, and a count can read it.
- Each way has its own room, so the lanes can change their width from one way to the next. `chainLanes(graph, open, laneWidth, maxWidth)` gives each chain of open ways its smallest width.
- The painted lanes then cross less, and they are nearer to each other. On the 84 boards of the families, the crossing points of `shared-all` go down by 4%. The mean distance of two lanes goes down from 2.2 to 1.2 units. So no default uses it.
- An edge with no way through the free room gets no route, as with `skip`. Rows that touch each other with gap 0 can block a way.

```ts
const nodes = [
  { id: "card", box: { x: 0, y: 0, w: 240, h: 200 }, ports: [{ id: "in", side: "west", along: 0.25 }] },
  { id: "row", parent: "card", box: { x: 20, y: 120, w: 200, h: 24 } },
];
const edges = [{ id: "inner", source: { node: "row" }, target: { node: "card", port: "in" } }];
const inner = cornersRouter({ name: "corners" }).route({ nodes, edges }).routes; // inner[0].frame is "card"
const gutters = cornersRouter({ name: "corners", inner: "gutter", bendCost: 24 }).route({ nodes, edges }).routes; // only H and V legs
```

### A route through a box

A route that goes through a box has the field `through`, with the ids of those boxes, sorted (CORNER-REACH).
Each built-in router sets the field. The controls `straight` and `plugs` go through boxes by design, and they set it too (UNMARKED-THROUGH).

- A margin is a preference, not a wall. When the whole margin gives no way, a router tries the steps of `OUT_STEPS`: one half, one quarter and one sixteenth of the margin (PLUG-OUT-BLOCKED).
- The lowest step is above 0. Boxes that touch stay closed, so a route does not run along their seam. A route with no way says so in `through`.
- A route of these steps can pass closer to a box than the margin. A route with a way at the whole margin keeps its bytes.
- The first step from a plug has the length of the margin. When it ends on a wall of a box, the route takes the next step of `OUT_STEPS`.
- The option `outSteps: false` keeps the whole margin, so a closed gap gives the straight line.
- A router gives a straight line when it finds no way at any step. The field tells you that the line goes through a box.
- The corner graph joins the parts that can see each other, so a way that exists stays in the graph. A limit of work bounds this join.
- The routers `shared` and `shared-all` give a shared link a lower cost in the search. Two path costs within 1e-9 then tie, and the geometry picks the path. So the search floor does not change a route.
- When the limit stops the join, the result has `joinStopped: true`. Then a route can miss a way that exists.
- With `trueShapes: true`, the router `corners` goes around the true `shape` of a node: a circle, an ellipse, or a polygon with its holes. Then `through` reads the shape too. [The true shapes](../../docs/research/SHAPES.md) gives the model and the read.
- The boxes at the ends of the edge do not count. The test is the rule `no-pass-through` of `checkProperties`.
- A clean route does not have the field, so its bytes do not change.
- A route that goes through no box, but passes nearer than `NEAR_WIDTH` (1.1 units) to a box, has the field `near` (THIN-GAP).
  - The field has the ids of those boxes, sorted. The drawn line of such a route can cover the wall of a box.
  - A route of a lower step of `OUT_STEPS` can get it. A route on the seam of boxes that touch at a corner gets it too.
  - A renderer draws a route in screen pixels at each zoom. So `NEAR_WIDTH` is a stated unit, not the drawn pixel.
  - A route has `through` or `near`, not the two. A route with room has neither field.
- `laneRoutes` keeps the two fields. The routers with the field are `corners`, `trunks`, `shared` and `sections`, and each plan that `follow` gives.

A margin promises these things:

- The corners of the graph stand one margin from their own box. The sight test uses half of the margin, so a leg between two corners keeps at least that half.
- The first and the last leg have no such promise. A plug between two near boxes takes a shorter step, and the leg after it can pass closer.
- A plug with no free corner in sight takes the corners that it sees with no clearance. Such a leg can touch a wall or a corner.
- A touch is not a pass, so `through` does not name it. At a margin of 20 with 3 seeds of each family, 2 routes of `sections` outside `packed-grid` touch a box this way.
- Give a margin below the least gap between two boxes when a route must keep a distance from each box.

### A session for many sets of edges

A caller that routes a few edges among the same nodes many times makes one session.

- `routerSession(router, graph)` gives a session on the nodes of `graph`. `session.route(edges)` routes one set of edges.
- `session.route(edges)` gives the same result as `router.route({ ...graph, edges })`: the same routes, points and notes.
- The session of `corners` keeps the obstacles and the corner graph of the nodes. Thus a route of 2 edges does not make them again.
- Each other router gets a session with no kept work. Its `route(edges)` is one whole `router.route`.
- A wrapped router, for example `withRepair(router)`, also gets a session with no kept work.
- The session holds a snapshot of the nodes. After a change of some nodes, `session.update(nodes)` gives it the whole new list.
- After an update, `session.route(edges)` gives the result of a new session on the new nodes. An update with the same nodes keeps the work.
- `edgesToReroute({ before, after, edges, routes })` gives the edges that need a new route after the change. Each other edge can keep its route.
- For a router with shared ways, give the option `key` too. Then the edges of one trunk stay together.
- `session.dispose()` releases the data of the session. After it, `session.route` throws an `Error`.

```ts
import { cornersRouter, edgesToReroute, routerSession } from "@mark1russell7/highways";

const session = routerSession(cornersRouter({ name: "corners" }), graph);
const first = session.route(graph.edges.slice(0, 2));
const second = session.route(graph.edges.slice(2, 3));

// The first node moves, and only the edges near it get a new route.
const before = session.route(graph.edges).routes;
const nodes = graph.nodes.map((node, i) => (i === 0 ? { ...node, box: { ...node.box, x: node.box.x + 80 } } : node));
session.update(nodes);
const again = session.route(edgesToReroute({ before: graph.nodes, after: nodes, edges: graph.edges, routes: before }));
session.dispose();
```

### Route again after a change

`reroute(router, { before, last, after })` takes the last result and a changed graph. It gives the new result, and `routed` names the edges with a new route.

- The mode `incremental` is the default. The router sees only the edges that the change touches. Each other route is the same object as before, so a renderer can skip it.
- A change touches an edge that is new or different, and an edge at a different node. It touches an edge near the old or the new box of such a node too.
- A route through a box had no clear way (`Route.through`). Each change of a node routes it again, because a clear way can open.
- A change also touches each edge that shares a run or a bundle with one of these edges. So a trunk does not mix old routes and new routes.
- For a router with shared ways, give its rule as `key`. Then a new edge joins the trunk of its key.
- The router does not see the kept edges. So a rule over all edges of one side of a box, as `plugGap`, does not hold between a kept edge and a new one. For such a router, use the mode `full` when edges come or go.
- The mode `full` routes each edge, as `router.route(after)` does. Start it at a quiet time, because a kept route can be longer than the best one after many changes.
- A result with kept routes has no `levels`. The mode `full` gives them.

```ts
import { byCollection, reroute, sharedRouter } from "@mark1russell7/highways";

const router = sharedRouter({ name: "shared", rule: byCollection });
const last = router.route(graph);
const moved = { ...graph, nodes: graph.nodes.map((node, i) => (i === 0 ? { ...node, box: { ...node.box, x: node.box.x + 80 } } : node)) };
const { result, routed } = reroute(router, { before: graph, last, after: moved, key: byCollection });
```

One small change of a board with 200 boxes and collections gives these counts, as the mean over 5 boards. The work is the corner steps and the sight tests of the three changes together.

| Router | Routed again: resize, add, remove | Work against `full` | Routes that moved: `incremental` | Routes that moved: `full` |
|---|---|---:|---|---|
| `corners` | 3.5%, 1.6%, 3.6% | 0.22 | 3.2%, 1.0%, 2.9% | 13.7%, 5.4%, 9.9% |
| `shared` | 43.9%, 39.8%, 55.9% | 0.55 | 20.5%, 15.3%, 23.3% | 45.5%, 25.7%, 34.7% |
| `trunks` | 51.9%, 55.3%, 76.2% | 0.71 | 8.2%, 3.6%, 9.8% | 13.1%, 4.7%, 11.0% |

The counts are the same on each computer, and `scripts/reroute-modes.test.ts` holds them and this table. The nightly benchmark adds the time of the two modes, with a verdict from paired rounds.

## Curve types

A router gives polylines. The curve layer turns a polyline into a curve of a type. The polyline can come from any router, from a lane of `laneRoutes` or from a link of a zoom level.

| Type | Curve | Ends |
|---|---|---|
| `straight` | The polyline as it is. | As the polyline. |
| `rounded` | A quadratic Bezier curve at each corner, as `roundCorners` draws it. The `radius` sets the size of the corners. | The first and the last legs stay. |
| `spline` | A centripetal Catmull-Rom spline through each point. It does not overshoot or make loops in a piece. The `tension` goes from 0 (the spline) to 1 (the polyline). | With `startNormal` and `endNormal`, the curve leaves and enters each plug along its normal. |
| `arc` | A circular arc at each corner, tangent to the two legs. On horizontal and vertical legs, each arc is a quarter circle. | The first and the last legs stay. |
| `smooth` | A cubic spiral, an arc and a second cubic spiral at each corner, as the corner smoothing of Figma. The `smoothing` goes from 0 (the curve `arc`) to 1 (no arc). | The first and the last legs stay. |
| `clothoid` | A clothoid, an arc and a second clothoid at each corner, as a transition curve of a road. The `spiral` goes from 0 (the curve `arc`) to 1 (no arc). Cubic pieces draw each clothoid within the `tolerance`. | The first and the last legs stay. |

The curves `smooth` and `clothoid` have no jump of the curvature. The curvature grows from 0 on a leg to `1 / radius` on the arc. A cubic spiral turns by 1 radian or less, so a sharp corner keeps a part of its arc. The free space tests the triangle of each corner of these curves: the start of the corner, the vertex and the end of the corner. The curve stays in this triangle, so the test needs no samples.

The curve strategy `elastic` (NAT-026) is an elastic band on the polyline. It is a strategy of the step `curve`, not a type of `curveOf`. Springs between samples `step` apart pull the route taut. Each box nearer than `clearance` pushes the band away. A centripetal spline goes through the band after `rounds` steps. The band starts and ends at a `lead` along the first and the last legs.

When the spline goes through a box that the polyline avoids, the band moves back toward the polyline. `elasticCurve` and `relaxBand` give the same curve without the registry.

Four more strategies of the step `curve` are not types of `curveOf`. Each one has its function without the registry:

| Strategy | Curve | Options |
|---|---|---|
| `hobby` | A Hobby curve through each point, as METAFONT draws it. The tangents make the mock curvature continuous. It leaves and enters each plug along its normal. | `tension` pulls the curve toward the polyline. `curl` sets the curvature at an end without a normal. |
| `bspline` | A clamped B-spline with the polyline as its control polygon. It cuts each corner. With the degree 3, the curvature has no jump. | `degree` is 2 or 3. `corner` is the distance from a vertex to its two added control points. `weight` pulls the curve to the vertex. |
| `biarc` | Two circular arcs at each corner, with one tangent at their joint. Each leg has its own tangent length, so a short leg does not make a corner small. | `radius` sets the size of the corners. `joint` selects the joint of the two arcs. |
| `superellipse` | A quarter of a superellipse at each corner. | `radius` is the distance from the vertex to each end of the corner. `exponent` is 2 for an ellipse and 4 for a squircle. |

The functions are `hobbyCurve`, `bsplineCurve`, `biarcCurve` and `superellipseCurve`. With a free space, each curve goes through no box that its polyline avoids.

The output is a list of segments: `move`, `line`, `cubic` and `arc`. A renderer maps them to SVG path data, to canvas calls or to the vertices of a mesh.

- `curveOf(points, options)` gives the segments of a curve. The `type` of `options` selects the curve type.
- `toSvgPath(segments, digits = 2)` writes the segments as SVG path data.
- `sampleCurve(segments, tolerance = 0.5)` gives a polyline within `tolerance` of the curve, for hit tests and measures.
- `pointAtFraction(line, t)` gives the point and the unit tangent at the share `t` of the length of a polyline or a curve.
  - A renderer uses it to put a label or an arrow along a route. The share 0.5 gives the middle.
  - The lengths of lines and arcs are exact. The Gauss-Legendre rule gives the length of each cubic step.
- `curveSpace(boxes)` makes the free space of a board one time. With `space`, a curve goes through no box that its polyline avoids.

Where the full curve goes through a box, the free space makes the curve smaller. It shrinks the radius of a corner, or the tangents of a piece of a spline. A corner with no clear radius stays sharp. A piece of a spline with no clear tangent is its straight leg.

```ts
import { curveOf, curveSpace, nearestSide, SIDE_NORMAL, toSvgPath } from "@mark1russell7/highways";

const space = curveSpace(graph.nodes.map((n) => n.box));
const box = new Map(graph.nodes.map((n) => [n.id, n.box]));
for (const route of result.routes) {
  const edge = graph.edges.find((e) => e.id === route.edge)!;
  const p = route.points;
  const curve = curveOf(p, {
    type: "spline",
    startNormal: SIDE_NORMAL[nearestSide(box.get(edge.source.node)!, p[0]!)],
    endNormal: SIDE_NORMAL[nearestSide(box.get(edge.target.node)!, p[p.length - 1]!)],
    space,
  });
  const d = toSvgPath(curve); // The data of an SVG path element: "M 80 20 C ..."
}
```

A canvas draws an `arc` segment with `ctx.arc(center.x, center.y, radius, start, start + sweep, sweep < 0)`.

Each type has its own function too: `straightCurve`, `roundedCurve`, `splineCurve`, `arcCurve`, `smoothCurve` and `clothoidCurve`.

### Curved highways

A curve of one lane does not know the other lanes of its bundle. So the lanes of `laneRoutes` lose their spacing at a bend. `highwayCurves` curves all the lanes together, and a bundle bends as one.

- At each bend of a bundle, the lanes are arcs with one center. The radius of a lane is the radius of the center line plus or minus its offset.
- The bend grows to keep the inner lane at `minRadius`. It shrinks to fit on its legs and in the free space.
- A lane joins or leaves a bundle on an S curve on the leg with fewer lanes. The tangent has no break there.
- The option `jog` sets the shape of the S curve. A `biarc` (the default) is two arcs. A `cubic` S curve is one cubic Bezier curve. A `quintic` S curve has no jump of the curvature, in `jogPieces` cubic pieces.
- The curvature of each S curve is `1 / radius` or less. So a `cubic` or a `quintic` S curve is longer than a biarc. Where it does not fit on its leg, the lane gets a biarc.
- A lane in no open bundle gets the curve of `arcCurve`.

```ts
import { highwayCurves, runKey, segmentsOf, toSvgPath, curveSpace } from "@mark1russell7/highways";

const graph = segmentsOf(result);
const open = new Set(graph.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges)));
const space = curveSpace(board.nodes.map((n) => n.box));
// The same input as laneRoutes(graph, open, 4, 16). The curves come in the order of laneRoutes.
for (const lane of highwayCurves(graph, open, 4, { maxWidth: 16, radius: 12, minRadius: 4, space })) {
  const d = toSvgPath(lane.segments);
}
```

The curve strategy `highway` is in the registry. For one polyline, it gives the curve of `arc`. `benchHighways` compares each lane curved alone with `rounded` to the lanes of `highwayCurves`. It gives the error of the lane spacing and the crossings in a bundle. It also gives the breaks of the tangent, the smallest radius and the curves through a box.

### Lane order through a bundle

Two edges can go along several runs one after the other. The option `laneOrder` of the routers `trunks`, `shared` and `sections` sets their lane order on these runs.

- With `bundle`, two edges keep one side on each run of their common stretch. Where they part, the edge that turns more to the left gets the left lane.
- Two edges can part on the left at one end and on the right at the other end. Then they must cross. The end with the smaller x, then the smaller y, sets the side. The crossing is where they part, not between two runs.
- With `run`, each run gets its order alone. Two edges can change sides between two runs.
- The default of `trunks` and `shared` is `bundle`. The default of `sections` is `run`, so its runs keep the lane order of version 0.2.0.
- `orderLanes(run, routes, order)` gives the order of one run. Its default order is `run`.
- The option changes only the lane order. The routes, the runs and their keys stay the same.
- The option `stretchOrder` of `shared` and `shared-all` gives one order to each stretch of runs: `none` (the default), `consensus`, `periphery` or `sifting`. The default of `shared-stretch` is `sifting`. `siftPasses` sets the passes of `sifting`.
- `stretchLaneOrders(runs, options?)` gives the order of each run. `laneStretches` gives the stretches. [One lane order for each stretch](../../docs/research/XPLAT.md#one-lane-order-for-each-stretch-lane-stretch) gives the numbers.

The benchmark measures the lanes of `highwayCurves` on the case boards, with each lane order. A crossing in the body is between the middles of the first and the last leg of a bundle. An end crossing is near a merge or a split.

| Router | Board | Body crossings, `run` → `bundle` | End crossings, `run` → `bundle` |
|---|---|---:|---:|
| `shared` | `case-dense-groups` | 1 → 1 | 392 → 172 |
| `shared-all` | `case-dense-groups` | 0 → 0 | 1663 → 884 |
| `shared-all` | `case-hub-chain` | 0 → 0 | 627 → 91 |
| `shared-all` | `case-many-groups` | 0 → 0 | 2375 → 720 |

This table reads version 2 of the bundle counter, at the head of LANE-ROOM. `BUNDLE_COUNTER` gives the version. Version 1 read the middle of a sampled piece, so its body counts were a fault of the counter. The counts of two versions do not compare.

With `bundle`, 90% or more of the end crossings that stay are necessary, by a read on version 1. Each comes from two edges that part on opposite sides at the two ends of their stretch. The order changes no crossing of the routes. The rows of `trunks` change by one end crossing at most. On the 9 rows of `sections`, 12 of the 18 crossing counts fall and 5 rise. Thus `run` stays the default of `sections`.

### Where the lanes leave a trunk

The router `trunks` gives each group one trunk from the plug to a split point. The option `leave` sets where each lane leaves the trunk.

- With `part`, the default, a lane leaves the trunk where its way parts from the ways of the other lanes.
- A lane that turns back over the trunk by more than 90 degrees leaves at an earlier point of the trunk. It does so only on a line that is clear of the boxes.
- On the second leg of the trunk, the lane leaves at the foot of its next point. A foot less than two margins from the start of that leg puts the edge out of the bundle.
- The bundle keeps the points that all its routes share. Past them, the lanes that go on together share a run, in the `runs` of the result.
- With `split`, each lane leaves at the split point, as in version 0.2.0. Lanes that go on together past the split point have no run.
- `leaveTrunk(trunk, branch, clear, min)` gives the place where one branch leaves its trunk.

The benchmark measures the lanes of `highwayCurves` on the case boards, with each value of `leave`.

| Router | Board | Samples with an error over 25%, `split` → `part` | Lane pairs in those samples, `split` → `part` | Mean error, `split` → `part` | Body crossings, `split` → `part` |
|---|---|---:|---:|---:|---:|
| `trunks` | `case-dense-groups` | 2 → 0 | 1 → 0 | 0.13% → 0.04% | 0 → 0 |
| `trunks-all` | `case-dense-groups` | 6 → 0 | 1 → 0 | 1.41% → 0.16% | 2 → 0 |
| `trunks-all` | `case-many-groups` | 6 → 4 | 3 → 1 | 0.45% → 0.15% | 0 → 0 |

The worst error is one sample, so this table does not show it as a headline. The worst errors, `split` → `part`, in the order of the rows, are 45.6% → 0.6%, 133.2% → 0.8% and 102.7% → 47.6%.

This table reads each pair of lanes against the gap of that pair, the method `pair-gap` (`SPACING_METHOD`). Before LANE-ROOM, each pair read against the fixed spacing of its segment, the method `fixed-spacing`. Errors of two methods do not compare, and each row states its method.

Each method answers a different question. The gap of the pair tells if a lane holds its assigned room. The fixed spacing tells what a reader sees between the lanes. Neither method alone is the claim:

- `trunks-all` with `part` on `case-dense-groups` reads 0.8% on the gap and 33.5% on the fixed spacing 3.2, with 0 and 40 samples over 25%. The lanes hold their gap of 2.15, and that gap is narrower than the fixed spacing.
- `trunks-all` with `split` on `case-many-groups` reads 102.7% on the gap and 62.7% on the fixed spacing 4. The table of 2026-10-27 read 68.2% in this cell, on the fixed spacing. The worst sample is on the same two lanes at each commit. Their distance fell from 6.73 to 6.51, and the denominator fell from 4 to 3.21. So the rise comes from the method. That sample is the only one of the 1,008 samples over 100% on the gap, and the fixed spacing reads none. Those lanes are too far apart at one sample, and they do not touch. This opening is older than LANE-ROOM.

The set `screen-v3` tells how often lanes open to more than two times their gap on `trunks-all`. With `part`, no sample of its 150 boards does. With `split`, 13 boards have such a sample: each of the 10 boards of `two-hubs`, 2 of `many-groups` and 1 of `dense-groups`. On `two-hubs`, 1,155 of the 13,212 samples are open, and the worst distance is 5.28 gaps. So the opening belongs to `split`, and the default does not have it.

Each figure of the table reads one board. The record `scripts/data/split-spacing/record.json` holds both methods on each row and the rows of the bisect. `scripts/split-spacing-bisect.ts` repeats the bisect.

This table reads version 2 of the bundle counter, at the head of LANE-ROOM. `BUNDLE_COUNTER` gives the version. Version 1 read the middle of a sampled piece, so its body counts were a fault of the counter. The counts of two versions do not compare.

The error of 47.6% is on a new run of two lanes. With `split`, these lanes go on one line with no lane spacing, and the benchmark does not measure them. The run starts at the plug of a bundle with a very short trunk. Its first leg is 13 units long, to the corner of a box.

The benchmark compares each curve type to the polylines of each router, on the fixtures of 100 nodes or fewer. It counts the curves that go through a box, with and without the free space. It also gives the ratio of the lengths.

### Options of the cost, the order and the merges

These options of `shared` and `trunks` are off by default. With the defaults, the routes do not change.

- `cost: flow` of `shared` sets the cost of a link with `f` edges to `len * f^alpha`. A smaller `alpha` gives more sharing and a longer stretch (EDA-029).
- `passes` of `shared` sets the number of passes. After the first pass, each edge finds its way again with the ways of the other edges fixed (HWY-039).
- `order` of `shared` sets the order of the edges of a key: `span` (the default, the longest first), `shortest`, `load` or `input` (NAT-024).
- `merge: snell` of `shared` moves each merge point to the angle `acos(d)` on the run (NAT-035). It cuts the sharp merges.
- `reuse` of `shared`, with `passes` 2 or more, routes each edge again in each later pass. The busy links of the pass before cost less (HWY-005).
- `capacity` of `shared` adds a cost for each lane that does not fit in the free space across a link. `laneWidth` sets the width of a lane (HWY-016).
- `splitAt: gilbert` of `trunks` puts the split point where the flow cost is least, with the exponent `alpha` (EDA-030).
- `fan: tree` of `trunks` grows a balancing-factor tree for each group, with the factor `bf` (NAT-017). 0 gives the least ink.

The screen `screen-v1` compares the options with the defaults on the boards `small-clustered`, `dense-groups`, `hub-chain` and `many-groups`. It has no control and it does not read the pair count, so no row of this table is a win.

| Option | Router | Result |
|---|---|---|
| `passes: 3` | `shared-all` | B1 rises 1% to 8%, and the B3 q95 falls or stays, on 4 boards. Crossings fall up to 28%. |
| `merge: snell` | `shared`, `shared-all` | The B6 max falls 8% to 27% on 6 board pairs. The ink rises 0.5% at most. Crossings rise 6% to 13%, and from 18 to 24 on `hub-chain`. |
| `cost: flow`, `alpha` 0.5 | `shared-all` | B1 rises 1% to 32%, but the B3 q95 rises up to 67%. |
| `fan: tree`, `bf` 0.2 | `trunks` | On `dense-groups`, B1 rises from 0.081 to 0.095 and the B3 q95 falls. |
| `splitAt: gilbert` | `trunks` | The B6 max rises. The ink changes 0.6% at most. |

## Room for the links

A host layout can pack the boxes of a far view in a grid, with no gap between them. Then the links have no channel, and they go through the boxes. The router knows the room that the links need. The room functions give that room, and they can open the gaps.

- `roomDemand(items, links, options)` gives the gaps of the board. A gap is a boundary between two columns (`axis: "x"`) or two rows (`axis: "y"`). Each gap has its current `width`, its `lanes` and its `need`.
- The need of a gap is `gutter + lanes × spacing`, and not less than its current width. The default gutter is 8, and the default spacing is 4.
- With the method `routes`, the default, the function opens each gap to the gutter and routes the links one time. The lanes of a gap are the most routes that go along it side by side.
- With the method `lines`, the lanes of a gap are the straight lines between the centers of the boxes that cross the gap.
- `openGaps(items, gaps)` moves each box by the growth of each gap before it. The boxes keep their size, their order and their alignment, so a grid stays a grid.
- `openBoard(graph, run)` opens the gaps of a graph that has frames. A frame is one box of the board, and each node in it moves with it. `run` gives the gaps, for example from a room strategy.
- `makeRoom(items, links, options)` gives the gaps and the open board. `maxGrowth` limits the growth of the board on each axis, as a share of its size.
- With `passes: 2`, `roomDemand` finds the lanes again on the open board and adds the growth that they need. `maxGrowth` limits the sum of the passes.
- The option `bends` gives room to the bends of the bundles (HWC-D). It is off by default. Its router routes the open board, and each segment with two or more edges is a bundle.
- With `bends`, a leg of a bundle that is too short for its arcs grows by one gap between its ends. A bend of the width `W` needs the radius `W/2 + minRadius` on its center line.
- `longStubs(result, graph, options)` makes the plug stubs of the bundles longer. A router makes each stub as long as its margin, so an open gap does not give more length to a stub.
- `longStubs` moves the end of a stub away from the box, up to `maxStub` (24). All the routes of the bundle move with it, and `clearance` (2.5) keeps them from the boxes.
- On `case-many-groups` with `shared-all` and `bends`, `longStubs` lowers the arcs under the smallest radius from 124 to 88. The area does not change.
- `roomLinks(graph)` gives the links of a graph, with the count of the edges of each pair.
- `strokeLanes(count, exponent)` gives the width of a highway in lanes: `count^(1/exponent)`. The default exponent is 3, the law of Murray for vessels.
- `strokeGaps(items, result, options)` gives the gaps that these widths need. Put them into `openGaps`. On `case-many-groups`, the area falls from 2.18 to 1.21 times the packed area.
- `gapLanes(items, links, options)` gives each link of a far view its own lane in each gap. The lanes are `spacing` apart, around the middle of the gap.
- The option `order` of `gapLanes` sets the lane order in a gap: `links` (the order of the list), `ends` (by the sides of the turns) or `crossings` (the default).
- The option `tracks` of `gapLanes` sets the rule that gives each piece its lane: `stack` (the default), `left-edge`, `free`, `dogleg` or `greedy`. `left-edge` needs fewer lanes than `stack`, with nearly the same crossings.
- With `dogleg`, a piece can change its lane `maxJogs` times (1). With `greedy`, a gap uses the fewest lanes, and one change must remove more than `jogCost` (1) crossings.
- With `greedy`, `spareLanes` (0) lets a gap use more lanes, up to the count of `left-edge`. With the two rules, `minPart` (0) is the shortest part of a piece that changes its lane, in lanes.
- The option `passes` of `gapLanes` (1) reads the gaps again with the lanes of the other gaps. A later pass adds no crossing.
- `laneBound(items, level, drawn)` gives the least crossings of all lane orders. With 8 passes, `gapLanes` is within 4% of that limit on each board of its record.

The host layout still packs the boxes. These functions do not place a box. They only open the gaps between the boxes.

```ts
import { cornersRouter, makeRoom, roomLinks } from "@mark1russell7/highways";

const room = makeRoom(graph.nodes, roomLinks(graph), { gutter: 8, spacing: 4 });
// Each gap tells its axis, its place `at`, its `width`, its `lanes` and its `need`.
const open = { nodes: room.items, edges: graph.edges };
const result = cornersRouter({ name: "corners" }).route(open);
```

The benchmark measures the board `packedGridBoard`: 96 touching boxes and 132 links, at gutter 8 and spacing 4. The links are the links of the far view. A lane route of the router `sections` gets a lane of 4 units for each edge of a shared segment.

| Board | Area | Through | Crossings | Mean detour | Worst detour | Lane routes through a box |
|---|---:|---:|---:|---:|---:|---:|
| Packed | 1.00 | 56 | 113 | 1.14 | 1.48 | 94 |
| Gutter only | 1.13 | 0 | 345 | 1.34 | 2.38 | 10 |
| Method `routes` | 1.50 | 0 | 276 | 1.32 | 2.09 | 2 |
| Method `lines` | 3.80 | 0 | 382 | 1.20 | 1.47 | 5 |

On the packed board, the links are short only because they go through the boxes. Before ER3d, 62 links went through a box, with 162 crossings. The method `routes` is the default, because it gives the fewest crossings for its area.

`sweepRoom` changes one knob at a time on the same board. `growthSettings`, `laneSettings` and `passSettings` give the settings of the benchmark.

| Knob | Setting | Area | Crossings | Mean detour | Worst detour | Lane routes through a box |
|---|---|---:|---:|---:|---:|---:|
| `maxGrowth` | 0.12 | 1.25 | 288 | 1.34 | 2.33 | 6 |
| `maxGrowth` | 0.25 | 1.46 | 284 | 1.32 | 2.14 | 2 |
| `maxGrowth` | 0.30 and more | 1.50 | 276 | 1.32 | 2.09 | 2 |
| Lane order | `links` | 1.50 | 585 | 1.34 | 2.30 | 2 |
| Lane order | `ends` | 1.50 | 551 | 1.33 | 2.19 | 2 |
| Lane order | `crossings` | 1.50 | 467 | 1.33 | 2.23 | 2 |
| Passes | 2 | 1.57 | 281 | 1.32 | 2.03 | 2 |
| Gutter | 12 | 1.58 | 282 | 1.32 | 2.03 | 2 |

The links of a gap without lanes share one line. Thus the crossings on that line do not count. With a lane for each link, the crossings show, and the order `crossings` removes 20% of them. The spacing changes the crossings less than 5%. The mean detour stays near 1.32 for each knob, because a link with legs parallel to the axes goes around the boxes.

### Room at each zoom level

At a far view, a group of nodes is one box. The boxes of the groups touch, so the level links have no channel. `levelRoom` gives each zoom level the gaps that its own links need.

- `levelRoom(nodes, links, root, options)` takes the nodes, the links and the tree of sections. The indices of the tree are the indices of `nodes`.
- The far levels open first. Each nearer level measures its links on the board of the level before it, and only adds growth. Thus a box moves with its parent.
- The nodes move by one monotone shift on each axis. Thus each level keeps the order and the alignment of the boxes, and no gap of a far level gets narrower.
- Each level of the result gives its `items` at their open places, its links (`pairs`), its demand (`gaps`) and its `nodes`.
- With `board: "shared"`, the default, each level uses the board of the nearest level. No box moves between two levels.
- With `board: "each"`, each level has its own board. The items of a far level stay nearer together, but a box moves in its parent when the level changes.
- `depths` sets the depths that get room. With `nodes: true`, the level with each node alone also gets room.
- The result also gives the `gaps` of the nodes: `openGaps(nodes, gaps)` gives the board of the nearest level. The room strategy `levels` gives these gaps.
- `levelCut(nodes, root, depth)` gives the items of one level, as the router `sections` makes them.

```ts
import { buildSections, levelRoom, roomLinks, sectionsRouter } from "@mark1russell7/highways";

const root = buildSections(graph.nodes);
const room = levelRoom(graph.nodes, roomLinks(graph), root, { gutter: 8, spacing: 4 });
// Each level gives its items at their open places.
const far = room.levels[1]!.items;
const result = sectionsRouter({ name: "sections" }).route({ nodes: room.items, edges: graph.edges });
```

The router makes the tree of sections again from the open board. To keep the tree of the packed board, give the router a `group` strategy that gives `root`.

`benchLevelRoom` measures each level with groups. The board `nestedGridBoard` has 256 touching boxes, and its quadtree has 4, 16 and 64 groups. The fair baseline opens each level to the gutter only. Each link gets a lane of 4 units in each gap, and the crossings count these lanes. The shift is the move of a box in its parent from the level before, in gutters.

| Board | Depth | Area | Through | Crossings | Worst detour | Order changes | Mean shift |
|---|---:|---:|---:|---:|---:|---:|---:|
| Packed | 2 | 1.00 | 6 | 14 | 2.36 | 0 | 0 |
| Packed | 3 | 1.00 | 36 | 122 | 1.87 | 0 | 0 |
| Gutter only | 1 | 1.01 | 0 | 0 | 1.32 | 0 | 0.71 |
| Gutter only | 2 | 1.03 | 0 | 290 | 2.45 | 0 | 0.71 |
| Gutter only | 3 | 1.07 | 0 | 836 | 2.37 | 0 | 0.71 |
| Room of the nodes alone (`makeRoom`) | 1 to 3 | 1.61 | 0 | 0, 273, 836 | 1.38, 2.27, 2.15 | 0 | 0 |
| `levelRoom`, board `shared` | 1 to 3 | 1.35 | 0 | 0, 273, 836 | 1.40, 2.18, 2.14 | 0 | 0 |
| `levelRoom`, board `each` | 1 | 1.02 | 0 | 0 | 1.41 | 0 | 1.12 |
| `levelRoom`, board `each` | 2 | 1.17 | 0 | 273 | 2.21 | 0 | 3.66 |
| `levelRoom`, board `each` | 3 | 1.35 | 0 | 836 | 2.14 | 0 | 2.63 |

The room removes each level link through a box, and no level changes the order of the boxes. Against the gutter only, the crossings with lanes fall 6% at depth 2 and stay the same at depth 3. Most crossings come from the links themselves, not from the width of the gaps. The board `shared` uses 16% less area than the room of the nodes alone, and no box moves between two levels. The board `each` keeps the far levels small, but the boxes move 1 to 4 gutters in their parents. Thus `shared` is the default.

## Options of the zoom levels

The router `sections` makes its hubs and its zoom levels from a tree of groups. Each rule and each limit of that tree is an option. The defaults give the output of version 0.1.5, but `throughCost` changes the links of a walled-in level.

| Option | Default | Where | What it sets |
|---|---|---|---|
| `group` | the quadtree | `sectionsRouter` | The grouping rule: a strategy of the step `group`. `groupOptions` gives its options. |
| `levels` | each depth | `sectionsRouter` | The depths of the tree that get a level with groups. The level of single nodes always comes last. |
| `stretch` | 2 | `sectionsRouter` | The hub limit. A way through the hubs is at most this many times the straight line. `Infinity` keeps each such way. |
| `stretchPad` | 4 | `sectionsRouter` | A way through the hubs can be this many margins longer than the hub limit. |
| `hubSlack` | 80 | `sectionsRouter` | A way skips a hub that is this many units farther from the target than the way was before. |
| `hubTest` | `line` | `sectionsRouter` | The base of the hub limit. With `direct`, a way that fails on the line is measured again on the direct way around the nodes. Use it for boards with closed walls. |
| `hubs` | `Infinity` | `sectionsRouter` | The number of hubs on each side of the lowest common section that a way passes. |
| `cap` | 8 | `buildSections` | The section limit. A section with more nodes splits in four. |
| `maxDepth` | 16 | `buildSections` | The depth limit of the tree. |
| `collapse` | 32 | `buildSections` | A cell shrinks to one quarter at most this many times without a split. |
| `tightMargin` | 1 | `levelLinks` | The margin of the second corner graph of the level links. |
| `plugInset` | 6 | `levelLinks` | A plug of a level link stays this far from the corners of its side. |
| `throughCost` | 8 | `levelLinks` | The cost of a level link through a far box, in mean box sizes. A link that still goes through a box takes a clear way, if one exists. The value 0 gives the links of version 0.1.5. |
| `levelJoinWork` | 0 | `levelLinks` | The limit of the work of the join of parts on the level graphs. At 0, a level link of walled items takes its clear way from the free space of the level. |
| `routesAt`, `itemAt` | 22, 120 | `pickLevel` | The far-view thresholds, in pixels on the screen. `PICK` holds them. |

`SECTIONS_DEFAULTS`, `SECTION_DEFAULTS`, `LEVEL_LINK_DEFAULTS` and `PICK` give the default numbers. `itemSizes(levels)` gives the sizes that `pickLevel(sizes, scale, options)` reads.

`itemSizes(levels, "short")` measures the short side of each item. `pickLevelOf(levels, scale, options)` picks from the levels themselves, with `side` and `minItems`.

- Without `side` and `minItems`, `pickLevelOf` gives the result of `pickLevel`.
- With `minItems`, the search from fine to coarse stops at a level with fewer items. When no level passes, the pick is the coarsest level with enough items.
- One value for `routesAt` and `itemAt`, `side: "short"` and `minItems: 2` give a rule with one threshold.

Two helpers make a zoom calm. They are for a host, and no router reads them.

- `holdLevel(sizes, scale, previous, options)` keeps the level `previous` until the scale leaves a dead band around the threshold. The option `band` is 0.1, and the value 0 gives `pickLevel`.
- `morphLine(coarse, fine, t, options)` gives the line between a level link and a route. The share `t` goes from 0 to 1.
- `morphShare(scale, from, to)` gives a smooth share for a scale between two thresholds.
- With the option `clear`, `morphLine` keeps the line out of these boxes. Then a point moves in larger steps.

```ts
import { holdLevel, itemSizes, morphLine, morphShare } from "@mark1russell7/highways";

let level: number | undefined;
const onZoom = (scale: number) => (level = holdLevel(itemSizes(levels), scale, level));
const line = morphLine(link.points, route.points, morphShare(scale, 1, 2));
```

The built-in grouping rules are in `groupStrategies`. The rule `quadtree` splits the plane, as `buildSections` does. The rule `keys` makes one group for each key of the nodes. Its default key is the string `data.group` of a node, and a node without a key is a group alone. With the option `split`, a large group splits into a quadtree.
With the option `nest`, a key is a path, and each `/` starts a group in a group. Thus the key `G1/g2` gives the group `g2` in the group `G1`.

The rule `kd` splits the plane with lines across one axis, as a k-d tree does. The option `line` sets the place of each line. The value `median` puts half of the nodes on each side. The value `middle` cuts the cell in half. The value `slide` cuts the cell in half and moves a line with an empty side to the nearest node. With the fan-out 4, each half splits again on the same level.

The rule `cut` also splits the plane with lines, but each line cuts the fewest edges. The option `balance` gives the smallest share of the nodes on each side. The option `objective` sets the cost of a line, and the option `pull` moves the line to the middle of the cell. With the option `guard`, each section also tries the split of the quadtree and keeps the split that cuts fewer edges. With `boxCost` above 0, each box on a line costs that many edges, so a line goes between the boxes. The option `refine` moves nodes across a line when that cuts fewer edges, and `band` keeps the moves near the line.

The rule `agglomerative` merges the two nearest groups, again and again, so a group follows the shape of the layout. The option `linkage` sets the distance of two groups. With `alpha` above 0, the distance also reads the edges. Only two groups that touch in a graph of neighbours merge. The option `ratio` sets how many times fewer groups each level has.

The rule `leiden` finds the groups that keep the most edges inside them. Such a group has any shape, so the boxes of two groups can overlap. The option `resolution` sets the size of the groups, and `spatial` gives a part of the weight to near nodes. With `contiguous`, each group is one region. The option `runs` takes the consensus of more than one seed.

The rule `pack` sorts the nodes and fills each group from the bottom up, as a packed R-tree does. It is the fastest of these rules, for boards of 100 000 nodes. It reads the positions only. The option `order` picks the sort, `leaf` and `fanout` set the size of the groups, and `fill` leaves room in each group.

The rule `termites` of NAT-010 keeps the tree of the quadtree. Only the hubs move. Each section puts its hub on the strongest peak of a deposit of the edge lines. The deposit grows with feedback and decay. The options are `radius`, `steps`, `decay` and `cell`.

A consumer rule groups the nodes by its own field. Then the far view shows one item for each group:

```ts
import { defineStrategy, keyedSections, sectionsRouter } from "@mark1russell7/highways";

const byTeam = defineStrategy({
  step: "group",
  name: "team",
  describe: "One group for each team.",
  defaults: {},
  run: (graph) => keyedSections(graph.nodes, { key: (node) => String(node.data?.["team"]) }),
});
const result = sectionsRouter({ name: "teams", group: byTeam }).route(graph);
// result.levels[1] has one item for each team. The id of an item is "s:" and the team.
```

The router examines the tree of a consumer rule with `checkSections`. Each node must be in exactly one leaf. The children of a section split its nodes, and a child is one level deeper than its parent.

The benchmark sweeps the hub limit, `hubSlack`, `cap` and the grouping rules on the case boards. Each table starts with the defaults. On `case-hub-chain`:

| `stretch` | Worst detour | Routes through hubs | Shared runs | Out and back |
|---|---:|---:|---:|---:|
| 1.25 | 1.19 | 14 | 4 | 0 |
| 1.5 | 1.39 | 20 | 8 | 0 |
| 2 (default) | 1.78 | 24 | 10 | 0 |
| 3 | 2.05 | 25 | 11 | 0 |

A smaller hub limit gives shorter routes and fewer shared runs. No route goes through a box or out and back at any value. On `case-many-groups`, the rule `keys` has one key for each group of cards. It gives 32 items at the far view, and no level link goes out and back.

### Links through a walled-in level

On a walled-in level, each group overlaps its neighbours, so some level links find no way around the groups. The measures split the level links through a box in two:

- An unavoidable link goes only through boxes that overlap its source or its target.
- An avoidable link also goes through a far box. A far box overlaps neither end of the link.

A level link through a far box gets a second way. That way can go through boxes, and each far box costs `throughCost` mean box sizes. The link keeps the way with fewer far boxes. The benchmark sweeps `throughCost`. On `mid-clustered`, at depth 3, in CI:

| `throughCost` | Through | Unavoidable | Avoidable | Out and back | Worst detour |
|---|---:|---:|---:|---:|---:|
| 0 (version 0.1.5) | 208 | 94 | 114 | 124 | 5.88 |
| 2 | 208 | 123 | 85 | 124 | 5.88 |
| 4 | 208 | 141 | 67 | 124 | 5.88 |
| 8 (default) | 208 | 154 | 54 | 124 | 5.88 |
| 16 | 208 | 157 | 51 | 124 | 5.88 |

The second way does not change the number of links through a box. It moves them from far boxes to the boxes next to their ends.

## A zoom ladder

A zoom ladder is a list of steps, from the full graph as one shape to each small part. The ladder is data. The function `zoomPlan` reads a graph and a ladder, and it gives the strokes, the markers and the labels of each scale. It knows no topic.

Each step (a rung) has a rule for the strokes:

| Rule | What the rung shows |
|---|---|
| `area` | One wide shape for each area of the graph, or one shape for all. |
| `merge` | One trunk for the tracks that run side by side. The trunk is wider when it has more lines. |
| `lanes` | One lane for each group of lines, side by side on each track. |

- A track keeps its true place. Only the lanes move from the middle of the track, by some pixels.
- `pickLevel` finds the rung of a scale. Near a change of rungs, the two rungs share the picture, and the shares add to 1.
- Each label has one range of scales. It stays from its first scale to its last scale, at one side of its node. Thus no label goes over another label at any scale, and the way back shows the same frames.
- A view between the tracks can have no stroke. Its frame then has the field `nearest`: the nearest track, the nearest point of its stroke and the distance. Each layer with no stroke has this field too, and a rung that draws nothing has none. A renderer shows the way to it, so the view is not empty.
- `ZOOM_RULES` has the rules of a plan. Each older rule is still there as a control for a test.

```ts
import { checkZoom, recordZoom, zoomPlan, type ZoomGraph, type ZoomLadder } from "@mark1russell7/highways";

const graph: ZoomGraph = {
  nodes: [
    { id: "a", kind: "stop", rank: 1, name: "A", x: 0, y: 0 },
    { id: "b", kind: "stop", rank: 2, name: "B", x: 1000, y: 0 },
  ],
  lines: [{ id: "red", groups: { line: "red" } }],
  tracks: [{ id: "a-b", points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }], lines: ["red"] }],
};
const ladder: ZoomLadder = {
  format: "zoom-ladder/1",
  itemAt: 120,
  blend: 0.1,
  scales: [0.05, 4],
  rungs: [
    { id: "shape", title: "One shape", size: 1000, strokes: { rule: "area", one: true, width: 20, link: 4 }, nodes: [] },
    { id: "lines", title: "Each line", size: 200, strokes: { rule: "lanes", by: "line", width: 3, gap: 1 }, nodes: [{ kind: "stop", radius: 4, label: "name", text: 12 }] },
  ],
};
const plan = zoomPlan(graph, ladder, (text, size) => text.length * size * 0.6);
const frames = recordZoom(plan, { x: 500, y: 0, width: 390, height: 844, from: 0.05, to: 4, steps: 100 });
console.log(checkZoom(plan, frames)); // []
```

`checkZoom` finds an empty frame, a label over another label, a rung that no frame shows, and a way back that is different. A `ZoomMark` is a moment and a place that looked wrong. `checkZoomMark` tells if the fault is there. `zoomMarkControl` gives the older rule that has the fault, so a test can show that the mark fails when the rule changes back.

## Strategies

The steps of the pipeline that vary have strategies. Each step has one interface, so a consumer chooses a strategy by its name or adds its own.

| Step | Input | Output | Built-in strategies |
|---|---|---|---|
| `group` | `Graph` | `Section`: the tree of groups of the router `sections` | `quadtree`, `keys`, `kd`, `cut`, `agglomerative`, `leiden`, `pack`, `termites` |
| `plugs` | `PlugInput`: the graph, and optionally the ways of the router | `PlugPair[]`: the two plugs of each edge | `facing`, `side`, `justify`, `spread`, `leaders`, `assign`, `escape`, `charges`, `auction` |
| `router` | `Graph` | `Result` | `straight`, `plugs`, `corners`, `corners-smooth`, `trunks`, `shared`, `shared-all`, `sections`, `sections-tree` |
| `highway` | `HighwayInput`: the graph, optionally the first routes of a router, and optionally the plan before an edit | `HighwayPlan`: the highways as data | `keys`, `shared-ways`, `corridors`, `meet`, `weiszfeld`, `stubs`, `zipper`, `level-links`, `quickbundles`, `road-classes`, `flow-field`, `wspd`, `od-cells`, `select`, `mingle`, `spiral`, `flow-clusters`, `traclus`, `diffusion`, `nested`, `lanes`, `growth`, `edge-paths`, `soft-keys`, `hough`, `ridges`, `hdbscan`, `hub-arcs`, `divided`, `hierarchy`, `fdeb`, `mesh`, `kdeeb`, `cubu`, `mlseb`, `sbeb`, `areas`, `confluent`, `power`, `crossbars`, `frechet`, `spectral`, `resistance`, `link-communities`, `territories`, `consensus`, `p-hub`, `scale-space`, `gaps`, `streets`, `search`, `interchanges`, `knee`, `bronchial`, `balance`, `manifolds`, `slots`, `two-way`, `global-order`, `approval`, `corridors+breakeven`, `corridors+stretch`, `corridors+ambiguity`, `corridors+hysteresis`, `corridors+ids`, `corridors+split-hysteresis`, `savings`, `current-corridors`, `grassfire` |
| `levels` | `LevelInput`: the graph, the tree of groups and the routes | `Level[]`: the zoom levels of the router `sections` | `depths`, `venation`, `detail` |
| `curve` | `CurveInput`: the points, the normals of the plugs, the free space and the lane on its board | `CurveSegment[]` | `straight`, `rounded`, `spline`, `arc`, `smooth`, `clothoid`, `highway`, `elastic`, `hobby`, `bspline`, `biarc`, `superellipse` |
| `room` | `RoomInput`: the boxes and the links of a board, and the tree of sections for `levels` | `Gap[]` | `routes`, `lines`, `levels` |
| `whole` | `Graph` | `WholeOutput`: the board and its `Result` | `pipeline`, `board-portfolio`, `curriculum`, `preferences`, `fireflies`, `tracing`, `crops`, `choice`, `moats`, `layers` |

`STEPS` gives the steps in the order of the pipeline: `group`, `plugs`, `router`, `highway`, `levels`, `curve`, `room`, `whole`.

- The plugs come before the router, because the router finds its ways between the plugs.
- The levels come after the routes, because the last level uses the routes.
- The step `whole` runs the other steps, so it comes last.

A strategy has a `step`, a `name`, a `describe` text, its `defaults` and the method `run(input, options?)`. The type of the options comes from `defaults`. Each option that a call does not give gets its default value.

- `defineStrategy({ step, name, describe, defaults, schema?, run, maxNodes? })` makes a strategy. The function `run` gets each option.
- `createRegistry(strategies)` makes a registry. Two strategies with one step and one name are an error.
- `register(registry, ...strategies)` gives a new registry. It does not change the registry before it.
- `listStrategies(registry, step)` gives the strategies of a step, in order. `findStrategy` and `getStrategy` give one strategy by its name.
- `keyOfStrategy(strategy)` gives the key of a strategy: its step, a slash and its name, for example `router/adam`. `strategyOfKey(key)` gives the strategy of a key, or a reason. It reads `KEYED_STRATEGIES`, which holds each built-in and each opt-in strategy. `BASELINE_STRATEGIES` gives the strategies of that registry that no chooser offers. `UNSCREENED_STRATEGIES` gives the opt-in strategies that wait for their gain test.
- `asRouter(strategy, options?)` gives a `Router`, and `routersOf(registry)` gives the routers of a registry.
- `OPT_IN_STRATEGIES` lists the 15 opt-in routers. `STRATEGIES` does not hold them, so the default race and the screens do not change.
- `ALL_STRATEGIES` is the registry of `STRATEGIES` and `OPT_IN_STRATEGIES`. A page that shows each strategy reads it.
- `STEP_DEFAULTS` gives the default strategy of each step. The steps `highway` and `curve` have no default.
- `STRATEGIES` is the registry of `BUILT_IN_STRATEGIES`. The records `groupStrategies`, `plugStrategies`, `routerStrategies`, `highwayStrategies`, `levelStrategies`, `curveStrategies`, `roomStrategies` and `wholeStrategies` give each built-in strategy with its typed options.

### Operators by key

These 52 strategies have a key and no place in `STRATEGIES`. The record `catalogOperators` gives the first 50 with their typed options, and `CATALOG_OPERATORS` lists them.
They wait for a gain test, so a caller chooses them by hand. `router/energy` and `router/xpbd` have a time from CI, so `OPT_IN_STRATEGIES` also lists them. [The catalog](../../docs/research/CATALOG.md) has the first numbers of them.

- `router/stress` pulls the bends of `shared` straight, up to a distance from each box. Its routes turn less and cross as often.
- `plugs/golden` puts the plugs of a side on the places of the golden ratio. A new edge moves no old plug.
- `plugs/spill` moves the plugs of a full side to the next side.
- `group/lines` breaks a Hilbert curve through the nodes into groups, as a text breaks into lines.
- `group/foam` makes groups of equal size with compact shapes.
- `group/sorting` puts linked neighbours in one group.
- `highway/drainage` merges the edges of a node into trunks along the gaps, as a river basin does.
- `highway/branched` merges the edges of a node at Y junctions, where the pulls of the links balance.
- `highway/vascular` grows the tree of a node one target at a time, as an artery does.
- `highway/colonies` grows the tree of a node toward its targets in small steps, as the veins of a leaf do.
- `levels/ladder` picks the depths that give even steps between the zoom levels.
- `levels/frontier` opens the most useful groups of each level, up to a budget of items.
- `room/fill` gives the free growth to the lowest gaps first.
- `room/remodel` grows the gaps with a high load and shrinks the gaps with a low load, inside a fixed area.
- `plugs/diagonal` also puts plugs on the four corners of a box, for the edges near 45 degrees.
- `group/vote` joins the neighbours that most of the other grouping rules join.
- `group/corridors` joins the neighbours whose edges use the same parts of the board.
- `levels/simplify` removes the small steps of the links of the far levels.
- `levels/medoid` gives a link of a far level the most central route of its edges. With `most: 1`, only a link with one edge takes the route of that edge.
- `room/rudy` spreads the wire of each link over its box, so it needs no route.
- `room/desire` opens the gaps on the straight lines of the edges with a long detour.
- `room/sandpile` moves the lanes of a full gap to the gaps next to it.
- `room/prices` opens the gaps with the largest share of lanes that do not fit, until the area is spent.
- `curve/schematic` draws a route with few directions and few legs.
- `curve/pegs` pulls a rubber band around round pegs at the box corners.
- `curve/rod` bends the route as an elastic rod does.
- `curve/pick` tries four curves for each route and keeps the best one.
- `curve/glide` gives a lane a long S curve where it joins or leaves a bundle. The length grows with the shift.
- `curve/optical` puts the lanes of a bundle a little farther apart at the middle of a tight bend.
- `curve/river` moves the lanes from one bundle to the next one in one shift, so they keep their distance.
- `room/springs` balances the push of the lanes of each gap against the pull of the board. It has a price of the area, and no limit.
- `room/squeeze` moves the lanes of a gap closer before it opens the gap.
- `room/displace` moves each box by the least amount that gives the lanes their room. The far boxes stay in their places.
- `room/seams` adds width along a path through the crowded gaps, and the path crosses no box.
- `room/gusset` opens a gap near the place of its need. The shift fades along the gap.
- `room/market` gives each place of a gap a price, and the links go around the costly places. It takes some seconds on a board of 1,000 nodes.
- `room/badges` opens the gap of a short shared line that has no place for its count badge. `placeBadges` gives the places of the badges.
- `group/cracks` splits each section along a crack through the gaps between the boxes. The crack can bend around a group.
- `levels/anchor` pulls each link of a level toward the link of the level before it.
- `levels/gate` keeps the sides of a link from the level before it, or from the drawing before an edit. Give it the old levels in the option `previous`.
- `levels/follow` searches each link again over all sides of its two items. The link of the level next to it sets a corridor, and a way outside the corridor costs more. The option `pass` gives the direction.
- `group/spots` puts the hubs on the spots of a reaction-diffusion pattern. The spots keep an even spacing.
- `group/incumbent` keeps the groups of the drawing before an edit. Give it the old board and its tree in the option `previous`.
- `router/multilevel` moves the routes with the forces of `repel`, first on long legs and then on short legs.
- `router/skeleton` moves the bends of `shared` to the middle line between the boxes. The routes get longer.
- `group/hub-springs` puts the hub of each section between its boxes and the far ends of its edges. The router `sections` reads the hubs.
- `plugs/divided` puts the edges that leave a box and the edges that come in on two halves of a side.
- `levels/repel` pushes the links of a level away from each other and from the groups.
- `levels/nudge` gives the parallel links of a level even gaps.
- `levels/divided` puts the two links of a pair of groups on two sides of a road, one for each direction.
- `router/energy` moves the bends of `shared` down one energy. The routes turn less, each crossing stays, and no step takes a route into a box.
- `router/xpbd` moves the same bends one rule at a time, with no slopes. The option `least` asks for a gap between two routes with no compliance. The limits of a step can leave a smaller gap.
- `router/best-response` gives each edge its cheapest way against the ways of the other edges, round by round. It starts from the shortest ways. The routes have fewer crossings, and they get a little longer.
- `router/elbow` gives each edge at most two bends, and it does not read the other boxes. Import `elbowStrategy` or `elbowRouter`.
- `router/around` gives horizontal and vertical ways around the other boxes with few bends. Import `aroundStrategy` or `aroundRouter`. The search of an edge reads only its 32 nearest boxes (`nearest`), and it keeps the full `margin`. An edge with no such way gets its elbow.

```ts
import { catalogOperators, sectionsRouter } from "@mark1russell7/highways";

const result = sectionsRouter({ name: "even", level: catalogOperators.ladder }).route(graph);
```

### Variants of a strategy

`variantsOf(strategy)` gives new strategies from one strategy. Each variant changes one thing, and its name has a plus sign: `shared+k16`.

| Kind | Suffix | What changes |
|---|---|---|
| `metric` | `diamond`, `rank` | A grouping rule sees the nodes in other coordinates |
| `neighbors` | `gabriel`, `k4`, `k16` | The strategy reads another graph of near points |
| `edge-order` | `stable`, `short`, `long` | The strategy gets the edges in another order |
| `repair` | `repair` | One repair step runs after the routes |
| `cost-term` | `links` | Each corner of a way costs more (`linkCost`) |

A variant is not an operator of its own. It counts only when its output differs from each operator of its step, and [the catalog](../../docs/research/CATALOG.md) gives the counts.
The registry holds no variant, so a caller makes it by hand.

```ts
import { routerStrategies, variantsOf } from "@mark1russell7/highways";

const short = variantsOf(routerStrategies.shared).find((v) => v.strategy.name === "shared+short");
```

The option `linkCost` of the routers adds a cost to each link between two corners. The default is 0, which changes no route.

### The steps `plugs`, `levels` and `whole`

Each of these steps has one default strategy. The default gives the output of the code before the step, so each route stays the same.

- `facing` (the step `plugs`) puts each free plug on the side that faces the other end of its edge. The router `corners` uses it by default.
  The option `plug` of `corners` takes a plug strategy, and `plugOptions` gives its options.
- `depths` (the step `levels`) makes one zoom level for each depth of the tree, and a last level with each node alone (`depthLevels`).
  The option `level` of `sections` takes a level strategy, and `levelOptions` gives its options. The strategy also gets the level options of the router.
- `pipeline` (the step `whole`) runs a room strategy, then a router or a highway plan, with the rules that the router reads (`runPipeline`).
  Without options, it routes with `corners`. The demo of the site runs it. It does not draw the curves.
- `venation` (the step `levels`, NAT-016) keeps the levels of `depths`. Its level links take their ways on a closed backbone of the items.
  The backbone is the relative neighbourhood graph (`rng`) or the Gabriel graph. A backbone link that a level link uses costs less for the next level links.
  The routes do not change, so only the level links (Z3) change.
- `board-portfolio` (the step `whole`, WILD-045) runs a short list of settings on the board and keeps the best one.
  The list `BOARD_PORTFOLIO_SETTINGS` holds 12 routers and highway plans. The option `settings` sets how many of them run.
  A setting with a break of a hard rule does not count. The score adds the rank shares of the crossings, the median detour and the ink saved.
  It reads no screen record and has no fit. With `budget: 0`, the default, the pick does not depend on the speed of the machine.
- `detail` (the step `levels`, WILD-016 with EDA-038) keeps the levels of `depths`. Close legs of level links become one stroke.
  At the scale where a level first shows, two parallel legs closer than `pxMin` pixels collapse onto the leg with the larger count.
  `detailWidth(count, options)` gives the width of a stroke for a renderer. The routes do not change, so only the level links change.
- `curriculum` (the step `whole`, RULE-048) adds the rules one at a time: the crossings, the lane separation and the crossing angle.
  The pool `CURRICULUM_POOL` holds the routes of `corners`, `shared` and `trunks`. The first answer is the routes of `corners`.
  In each stage, an edge takes a route of the pool that improves the new rule with no loss on the earlier rules.
  The output has the routes alone, with no runs or bundles.
- `preferences` (the step `whole`, RULE-038) fits the weights of five rules to made-up pairs of routes, with a Bradley-Terry model.
  A made-up panel labels the pairs (`PREFERENCE_PANEL`). The pairs do not come from the screen or from a board.
  `fitPreferences()` gives the weights and the agreement with 50 held-out pairs. Each edge takes the route of `CURRICULUM_POOL` with the least weighted cost.
- `board-portfolio`, `crops`, `fireflies`, `search` and `adam` have the option `crossingCount`.
  The value `drawn` counts the crossings of the drawn lines, and `pairs` counts the pairs of routes that cross. The default is `drawn`. A shared line lowers the drawn count, and `pairs` does not change with it.
- `fireflies` (the step `whole`, NAT-047) searches the options `discount` and `margin` of `shared` on the board, with a seeded swarm.
  The option `search` is `firefly` or `bees`. The option `budget` (4 to 40) is the largest number of different settings that the search routes.
  The first setting is the default of `shared`. The attraction of a firefly is rational, so it uses no `Math.exp`.
- `tracing` (the step `whole`, WILD-057) runs the settings of `BOARD_PORTFOLIO_SETTINGS` and keeps the one with the least tracing load.
  The load of an edge is `crossing × crossings + merge × merges and splits + bend × bends`. A merge counts only where the edge is not an outer lane.
  `tracingLoads(result, weights)` gives the load of each edge, as the measure W4. The pick reads the quantile 0.95 of the loads by default.
- `crops` (the step `whole`, WILD-048) cuts `windows` seeded windows of `nodes` nodes from the board, and ranks the settings of `BOARD_PORTFOLIO_SETTINGS` on them.
  The score of a setting on a window is the score of `board-portfolio`. The whole board routes once, with the setting of the least sum.
  `cropWindow(graph, at, size)` gives one window. A cut edge ends at a small stub node at the border of the window.
- `choice` (the step `whole`, WILD-046) reads 9 features of the board and picks one setting by the vote of the `k` nearest rows of `CHOICE_TABLE`.
  The table holds made-up boards only. `scripts/choice-train.ts` makes it from the families with seeds from 100 000, outside the screen sets.
  With an empty table, `choice` routes the first setting of the list. A setting with a break of a hard rule gives its place to the next one.
- `moats` (the step `whole`, WILD-054) routes the first `settings` settings of `BOARD_PORTFOLIO_SETTINGS` and picks the setting with the largest ink share.
  `moatFloor(pairs)` grows moats around the plugs, as in the bound of Goemans and Williamson. The floor is a lower bound of the ink of each drawing.
  The ink share is the saved ink over the most ink that a drawing can save: `(length − ink) / (length − floor)`. The bound reads the first 400 plugs.
- `layers` (the step `whole`, RULE-017) ranks the settings by the rules of `order`, one layer at a time. Each layer keeps the settings within the share `slack` of its best value.
  The first setting of the last layer wins. So no sum of ranks trades a high layer for a low layer.
- `strategyKey(router, step)` gives the option of a router that takes a strategy of the step. `pipeline` uses it for the steps `group`, `plugs` and `levels`.
- `stepRouterStrategy(strategy)` runs a strategy of a step of `RoutedStep` as a router. `stepRouters(registry, step)` gives one router for each strategy of the step.

```ts
import { asRouter, CASES, plugStrategies, routerStrategies, wholeStrategies } from "@mark1russell7/highways";

const graph = CASES.find((c) => c.name === "case-hub-chain")!.make();
// The two calls give the routes of `corners` with no option.
const a = asRouter(routerStrategies.corners, { plug: plugStrategies.facing }).route(graph);
const b = wholeStrategies.pipeline.run(graph).result;
```

### The step `highway`

The step `highway` decides which edges share a way. It gives a plan, not routes. `follow` routes the plan.

- A `Highway` has an `id`, a `key`, a `spine`, its `lanes` and its `members`. Lane 0 is on the left of the spine.
- A `HighwayMember` is an edge with its merge point and its split point. `on` and `off` give their places on the spine.
- `checkPlan(graph, plan)` lists the problems of a plan. A good plan gives an empty list.
- `follow(graph, plan, options?)` routes each member from its plug to its merge point, along the spine, and from its split point to its target.
- `follow` routes an edge that is not a member with its first route, or with the way finder. It gives one run for each stretch that two members or more share.
- `highwayRouter(strategy)` and `highwayRouterStrategy(strategy)` give a router that makes the plan and then calls `follow`.

| Strategy | Decision |
|---|---|
| `keys` | The trunks and the runs of the router `trunks`. `planOfResult` reads them. The router does not change. |
| `shared-ways` | The runs of the router `shared`. `planOfResult` reads them. The router does not change. |
| `corridors` | The corridor signatures of HWY-031. The links of the first routes get a MinHash signature, and each cluster of ways gives a highway. |
| `meet` | The merge points and split points of HWY-050. Each member joins its spine where its first route meets the spine, and leaves where they part. |
| `weiszfeld` | The meeting points of HWY-043. Each highway gets the merge and split points with the least ink, with the weight `k^alpha` on the trunk. |
| `stubs` | The stubs of HWY-015. The ends on one side of a box that go in near directions share one plug and one short stub. |
| `zipper` | The axon zipper of NAT-022. Two near, nearly parallel legs zip into one line when the shared length pays for the jogs. |
| `level-links` | The level links of HWY-056. The edges between two items of a zoom level ride the link of the level. |
| `quickbundles` | The QuickBundles of HWY-026. One pass puts each edge in the nearest cluster of resampled lines. Each cluster gets highways. |
| `road-classes` | The road classes of HWY-034. The links that most ways use become main roads. A second pass routes the edges onto them. |
| `flow-field` | The flow field of EDA-046. The edges into one side of a box merge like streams on shortest ways to one root. |
| `wspd` | The well-separated pairs of HWY-018. The edges between the two sets of one pair share one highway. |
| `od-cells` | The origin and destination cells of EDA-033. The edges between two cells of a zoom level share one trunk. |
| `select` | The candidate selection of HWY-045. Some strategies propose highways, and a greedy pass with swaps keeps the best set. |
| `mingle` | The agglomerative bundles of HWY-003 (MINGLE). Two bundles that are near in 4D merge when the merge saves ink. |
| `spiral` | The spiral trees of HWY-017 and EDA-035. The edges of a hub with many targets share the branches of one tree of spirals. |
| `flow-clusters` | The end point clusters of HWY-023. A hierarchical clustering puts the edges with near ends in 4D into one highway. |
| `traclus` | The segment clusters of HWY-025 (TRACLUS). The near segments of the first routes make clusters, and each cluster gives its mean line. |
| `diffusion` | The route-aware bundling of HWY-020. The use of each link spreads to the links next to it, and dense links cost less. |
| `nested` | The nested levels of HWY-052. Each level puts the edges of each cluster of the level above in finer clusters. The option `level` selects the plan. |
| `lanes` | The lanes and the capacity of HWY-051. A highway that does not fit in its channels splits into two highways by lane order. |
| `growth` | The local growth of HWY-055. Each edge, the longest first, joins the highway with the largest saving, or starts a highway. |
| `edge-paths` | The edge-path bundling of HWY-012. An edge with a short path of other edges follows their ways. |
| `soft-keys` | The soft keys of HWY-019. The key of an edge adds a distance, so near edges of two keys can share a highway. |
| `hough` | The Hough votes of HWY-024. The straight lines of the edges vote for corridors, and each peak becomes a highway. |
| `ridges` | The density ridges of HWY-032. The ridges of the blurred density of the edges become highways. |
| `hdbscan` | The density clusters of HWY-028 (HDBSCAN). The clusters of edges that live over a long range of densities become highways. |
| `hub-arcs` | The hub arc location of HWY-042. A greedy pass with swaps chooses at most `q` arcs, and each edge rides its best arc. |
| `divided` | The divided edge bundling of HWY-011. Each highway of two-way traffic splits into two carriageways, one for each direction. |
| `hierarchy` | The hierarchical edge bundling of HWY-001. Each edge goes near the hubs of the sections between its two leaves. |
| `fdeb` | The force-directed edge bundling of HWY-002 with the box field of RULE-002. The bundled points snap back to legal ways. |
| `mesh` | The control mesh of HWY-004. The crossings of the edges with the mesh form clusters, and a cluster shares one point. |
| `kdeeb` | The density bundling of RULE-028 with HWY-006. The edges move up a density that is 0 in the boxes. |
| `cubu` | The fast density bundling of HWY-007. The steps of `kdeeb` with a separable blur or a Fourier transform. |
| `mlseb` | The moving least squares bundling of HWY-008. Each point moves to a local fit of the near edges, and snaps back to a legal way. |
| `sbeb` | The skeleton-based edge bundling of HWY-009. The edges of a group move toward the skeleton of their shape. |
| `areas` | The image-based edge bundles of HWY-010. Each group of edges is one area around the longest path of its skeleton. |
| `confluent` | The confluent drawings of HWY-013. Each biclique of a greedy search is one track with two junctions. |
| `power` | The power graphs of HWY-014. The edges between two modules of nodes are one power edge, and one highway. |
| `crossbars` | The bundled crossings of HWY-022. Two sets of edges that cross near one place cross as two bundles. |
| `frechet` | The subtrajectory clusters of HWY-027. The parts of the first routes near one reference part, by the discrete Fréchet distance, become highways. |
| `spectral` | The spectral clusters of HWY-029. The largest eigengap of the compatibility graph of the edges gives the number of clusters. |
| `resistance` | The spectral bundling of HWY-021. The effective resistance of each edge lowers the weight of a pair of two bridges. |
| `link-communities` | The link communities of HWY-030. The edges with a common node and similar neighbours form one community. |
| `territories` | The territories of HWY-033. The plugs and the bends form cells, and the strong flows between two cells become highways. |
| `consensus` | The consensus of HWY-035. The finders vote on the pairs of edges, and the pairs that most finders agree on stay. |
| `p-hub` | The p-hub median of HWY-041. The p-median of the plugs gives the hubs, and the links between two hubs become highways. |
| `scale-space` | The scale space of HWY-053. Only the clusters that live over a long range of scales get highways. |
| `steiner` | The Steiner trees of HWY-036. Each group of edges gets one rectilinear tree around the boxes, and the shared parts of the tree become highways. |
| `gaps` | The gap highways of HWY-057. A free line in a gap between boxes holds a highway when enough edges can ride it. |
| `streets` | The orthogonal streets of HWY-058. A greedy set cover picks the free horizontal and vertical lines that carry the most edge length. |
| `search` | The local search of HWY-059. It adds, drops and changes the highways of a start plan, and it keeps the plan with the best score. |
| `interchanges` | The interchanges of HWY-060. An edge can change from one highway to another at an interchange, where two spines come near. |
| `knee` | The knee tree of NAT-018. A sweep of the balancing factor gives trees from the least ink to the most direct paths, and the knee of that front is the pick. |
| `bronchial` | The bronchial tree of NAT-019. The tree grows toward the center of its targets, then splits them in two sectors, again and again. |
| `balance` | The stretch balance of EDA-017. A price for each edge grows while its stretch is above `tau`, and the price moves the exit of its ride forward. |
| `manifolds` | The manifolds of WILD-036. A fan from one node to a row of nodes gets a straight header in the gap before the row, with taps at right angles. |
| `slots` | The lane slots of RULE-047. An edge whose first route runs near a trunk joins it on a new outer lane, when the pull is larger than its detour. |
| `two-way` | The two-way lanes of NAT-009. Each run puts the edges of one direction side by side. The option `side` is `right`, `left` or `outer`. |
| `global-order` | The global lane order of WILD-039. A Hilbert key or an angle key, then sifting, gives one order of the edges for all the runs. |
| `approval` | The approval corridors of WILD-031. Each edge approves the links of its ways within `1 + eps` of its shortest way. The links with the most approvals become corridors. |
| `cut-streets` | The streets along the cuts of WILD-035. The free pieces of the cut lines of a guillotine tree become streets. The edges between groups ride them. |
| `concave-convex` | The concave then convex link cost of EDA-032. Below the capacity of a link each more edge costs less. Above it each more edge costs much more. |
| `currents` | The summed currents of RULE-051. The edges of one direction class drive a current through the free cells, and their ways follow it. |
| `savings` | The savings merge of WILD-033 with a fair share. The pairs of edges merge in the order of their saving. Each edge pays its share of the trunk, and a merge stops when an edge pays more than its way alone. |
| `current-corridors` | The current corridors of NAT-037. The corner graph is a network of resistors, and each edge drives one unit of current. The links with the most current become corridors. |
| `grassfire` | The grassfire corridors of NAT-034. Fronts burn out from the boxes, and they meet on the medial axis. The highways ride that axis, so they keep the most room from the boxes. |

The strategy `corridors` joins two ways when they share a long length. The length is `BREAK_EVEN` times the lane width or more, and the share `rho` of the shorter way or more.
The strategies `meet`, `weiszfeld`, `stubs`, `zipper`, `level-links`, `lanes`, `divided`, `crossbars`, `slots`, `two-way` and `global-order` change the plan of the option `from`.
The value of `from` is `shared-ways` (the default), `corridors` or `none`.
The strategies `two-way` and `global-order` do not change the highways. They give the plan a lane rule (`HighwayPlan.laneRule`), and `follow` then gives each run its lane order.
A plan with no lane rule gives the runs of the bundle order, as before. `ruleLanes(rule, highway, bundle)` gives the lane order of one run.
The routers `trunks` and `shared` keep their own code. A test pins their output, so the strategies `keys` and `shared-ways` read the same decision.

The option `work` of `search` is a work budget, in millions of counted steps. The search measures no new plan after its plans took that work.
Counters in the hot loops count the steps, so a budget stops at the same plan on each machine. The value 0 is no limit, and it is the default.
`searchRun` gives the plan, the number of the measured plans and their work. One million steps take 1.5 ms to 2.7 ms on a CI runner.
The third argument of `searchRun` is an observer. It gets each measured plan with its routes and its score, and it does not change the search.
The option `crossingWeight` of `search` adds the crossings of the routes (R1) to the score, divided by the number of routes. The default is 0.

The option `turnWeight` adds the mean total turn of the routes (R4) to the score. The default is 0, no turn term.
The option `inkBase` `first` divides the drawn ink of B1 by the length of the first routes. The default `routes` divides it by the length of the routes of the plan.
When one of these terms is on, `searchRun` also gives `terms`: the calls and the route points of each term (SEARCH-CROSS).

A gate keeps, drops or changes the highways of a plan. `gateStrategy(strategy, gate)` puts a gate after a highway strategy, with the name `<strategy>+<gate>`.
The new strategy has the options of both. The keys of the options of a gate are not keys of the strategy before it. Gates can follow gates.

| Gate | Rule |
|---|---|
| `breakeven` (HWY-047) | An edge stays on its highways only when its share of the shared ink is larger than its detour. The option `shareAlpha` sets the cost `n^shareAlpha` of a stretch for `n` edges. |
| `stretch` (HWY-048) | An edge stays only when its route is at most `budget` times its route alone, plus `pad`. |
| `ambiguity` (HWY-049) | Each highway keeps its largest group of edges whose end nodes have an ambiguity of `maxAmbiguity` or less. The ambiguity is the share of the pairs of end nodes without an edge. |
| `hysteresis` (HWY-046) | A new highway needs `kOn` edges. A highway of the plan before the edit stays while it has `kOff` edges. |
| `ids` (HWY-054) | Each highway takes the id of the highway of the plan before the edit with the most common edges. The routes do not change. |
| `split-hysteresis` (HWY-061) | An edge leaves its highway after `pressEvaluations` runs with a narrow gap or a long detour. It joins again after `mergeEvaluations` calm runs with a lower lane demand. |

The gates `hysteresis` and `ids` read `HighwayInput.previous`: the graph and the plan before an edit. Without it, `hysteresis` uses the limit `kOn` and `ids` changes nothing.

The gate `split-hysteresis` does one evaluation of its policy (`decideSplits`) for each run. A link joins each member edge to its highway, and its id holds the stable id of the highway.
The plan gives the memory of the gate in `splits`. `previousOf(graph, plan)` puts it in `previous.splits` for the next run. A run without it starts from an empty memory.
The gate forgets the links of each edge that the graph before the edit has and the graph does not have. The gate reads these values of the plan:

| Value of the policy | Value of the plan |
|---|---|
| An end | A highway, or the gap that its spine goes through |
| `size` | The width of the gap: two times the distance from the spine to the nearest box that is not an end of a member |
| `restSize` | The width of all the lanes of the highway: `laneWidth` times the lanes |
| `minSize` | The width of `minLanes` lanes. The default 2 is the `minSize` of the router `trunks`. |
| `pressure` | The width of the lanes over the width of the gap. The yield pressure is 1. |
| `closure` | The permitted detour of the edge less its actual detour. The need is the permitted detour: `detourBudget - 1` times the route alone, plus `detourPad`. |
| `forced` | An edge between two nodes of different frames |
| `demand` | The width of all the lanes of the plan |
| `order` | The lane of the edge in its highway |
The functions `keepMembers`, `edgeLengths`, `matchHighways`, `jaccard` and `commonEdges` help a new gate.

A registry is data. No import changes it. The benchmark and the site take their lists from `STRATEGIES`, so a new built-in strategy gets its rows and its button with no other edit. A consumer makes its own registry:

```ts
import { BUILT_IN_STRATEGIES, center, createRegistry, defineStrategy, FIXTURES, routersOf, runBenchmark } from "@mark1russell7/highways";

const elbow = defineStrategy({
  step: "router",
  name: "elbow",
  describe: "Each edge goes along one axis, then along the other, from center to center.",
  defaults: { turn: "x" as "x" | "y" },
  schema: { turn: { type: "enum", values: ["x", "y"], describe: "The axis of the first leg." } },
  run(graph, o) {
    const box = new Map(graph.nodes.map((n) => [n.id, n.box]));
    const routes = graph.edges.map((e) => {
      const a = center(box.get(e.source.node)!);
      const b = center(box.get(e.target.node)!);
      return { edge: e.id, points: [a, o.turn === "x" ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, b] };
    });
    return { routes };
  },
});
const registry = createRegistry([...BUILT_IN_STRATEGIES, elbow]);
const rows = runBenchmark(routersOf(registry), FIXTURES.slice(0, 1)); // The rows include the router `elbow`.
```

The built-in strategies give the same output as their functions. `curveStrategies.rounded.run({ points, space }, { radius: 8 })` gives the segments of `curveOf(points, { type: "rounded", space, radius: 8 })`. `benchCurveStrategies` and the fourth argument of `benchRoom` take a list of strategies.

### Wrappers of a router

Two functions wrap a router strategy. The wrapped strategy has a new name, and the router does not change.

- `stableOrderStrategy(strategy)` gives `<name>+stable`. It routes the edges in a stable order: by a hash of their ids, then by the ids. Thus each order of the input edges gives the same output.
- `repairStrategy(strategy, repair?)` gives `<name>+repair`. After the router, `repairResult` repairs the breaks of the hard rules.
  - It moves each free end back to its plug, and pushes each inner leg out of a box.
  - It replaces each other leg through a box with a detour through the corner graph.
  - When a leg does not repair, it routes the whole route again. Else it walks along the boundaries of the boxes, so boxes that touch do not block it.
  - A route that it cannot repair keeps its base route.
- `withStableOrder(router)` and `withRepair(router, repair?)` wrap a `Router` in the same way.

```ts
import { repairStrategy, routerStrategies, stableOrderStrategy } from "@mark1russell7/highways";

const shared = stableOrderStrategy(routerStrategies.shared);
const result = repairStrategy(shared).run(graph); // The router `shared+stable+repair`.
```

### The router `attraction`

The router `attraction` is opt-in. It is not in `STRATEGIES`, so the default outputs do not change.

- `attractionRouter(options)` gives the negotiated attraction of HWY-044, and `attractionStrategy` is its router strategy.
- Each pass after the first routes each edge again. A link that many edges used in the passes before gets a lower cost.
- The options are `passes` (1 to 10), `attraction` (0 to 1), `capacityWeight` (0 to 10) and `laneWidth` (1 to 12).
- A capacity term raises the cost of a link when its users are more than its width holds.
- With 1 pass, `attraction: 0` and `capacityWeight: 0`, the routes are the routes of `shared`.

### The router `image`

The router `image` is opt-in, and it is not in `STRATEGIES`. It draws the routes of `shared` into a small image and reads a loss from the image. The free points of the routes then move down the gradient of the loss.

- `imageLoss(boxes, lines, options, bounds)` gives the loss, its parts and its gradient by each point. Any other solver can use it as a term.
- `density` and `boxInk` weigh the ink over the cap `cap` and the ink in the boxes (RULE-027). `clutter` weighs the ink with no common direction in a window (RULE-029).
- With `symmetry: 4`, legs at right angles have a common direction. With the default 2, only parallel legs have it.
- `levels` takes the mean of the loss over up to 4 zoom levels, each at half the scale of the level before it (RULE-031).
- `imageRoutes(graph, result, options)` moves the routes of any router, and gives the loss before and after and the counts of the moved routes.
- The runs, the trunks, the ends and the angles at the plugs stay. The repair step (RULE-046) mends a route that breaks a hard rule.
- The output has no larger loss, no more crossings and no more breaks of a hard rule than its input.

The record [`image-read`](scripts/data/image-read/record.json) has the medians on the 15 families of `screen-v3`. On these boards, no family reaches the fall of 30% of the peak ink that the idea asks for. The best family is `local-mesh` with 13%. The ink over the cap falls by 49% there and by 42% in `pipeline`, and by 28% in `sparse-long`. The router has no screen yet, so no chooser offers it. The screen module is `scripts/screens/image.ts`.

### The router `seams`

The router `seams` is opt-in, and it is not in `STRATEGIES`. It is for boards with boxes that touch. The plain corner graph has no way on such a board, so each edge gets a straight line through the boxes. The router `seams` gives such an edge a way along the sides of the boxes, with a second corner graph on the real corners. The router makes that graph at the first edge that needs it. Many routes can share one seam, because a seam has no room for lanes. Use `makeRoom` first when the layout can move.

A seam has no room for lanes. On the packed boards of the record, 84% to 92% of the length lies on a line with another route. Up to 10 routes share one line. The total length is 1.28 to 1.33 times the length of `corners`. Use this router when a pass-through is a worse fault than shared lines.

### The routers `tight`, `annealing`, `reroute`, `rip-up`, `canals`, `adam` and `angle-cross`

The routers `tight`, `annealing`, `reroute`, `rip-up`, `canals`, `adam` and `angle-cross` are opt-in. They are not in `STRATEGIES`, so the default outputs do not change. Each one starts from the router `shared`.

- `tightRouter(options)` gives the order of WILD-023: the edges whose second way costs much more than their first way go first.
  Its options are `penalty` (2 to 10), `first` (`tight` or `loose`) and `ties` (`id` or `length`). `tightStrategy` is its router strategy.
- `annealingRouter(options)` gives the simulated annealing of RULE-021, with the candidate routes of WILD-028. Each edge picks one of a few ways.
  The energy adds the ink, the path length and the crossings. The chance to keep a worse state is rational, so it uses no `Math.exp`.
  Its options are `candidates` (3 to 8), `crossing` (0 to 20), `temperature` (0.1 to 10), `cooling` (0.9 to 0.99), `budget` (20 to 200) and `seed`.
  The same seed gives the same routes. `annealingStrategy` is its router strategy.
- `rerouteRouter(options)` gives the rule prices and the rip-up of RULE-044. A link costs more in a narrow channel and with edges of other keys.
  A link with an edge of the same key costs less. Each round routes again the share `q` of the edges with the largest prices.
  Its options are `alpha`, `beta`, `gamma` and `tau` (0 to 2), `rounds` (1 to 5), `q` (0.05 to 0.3) and `clearance`. `rerouteStrategy` is its router strategy.
- `ripUpRouter(options)` gives the rip-up and reroute of EDA-010. Each round takes the ways with faults: crossings with other keys, and a way that goes out and back.
  With `scope: "neighbours"`, the round also takes the ways that cross them. A link costs more with edges of other keys and with crossings.
  A round stays only when the sum of the faults falls. Its options are `rounds`, `scope`, `order`, `seed`, `beta`, `gamma` and `cross`. `ripUpStrategy` is its router strategy.
- `canalRouter(options)` gives the feeder trees of NAT-004. The edges of one key at a hub are sources of flux, and a link with more flux gets cheaper.
  Its options are `mu` (1 to 3), `steps` (30 to 150), `decay` (0.5 to 2) and `minMembers` (2 to 8). `canalStrategy` is its router strategy.
- `adamRouter(options)` gives the steps of Adam of RULE-020. The free legs of the routes move away from near legs and boxes, along their normals.
  No point of a run, of a trunk or of two routes moves. A route goes back when it gets more crossings or a break of a hard rule.
  Its options are `eta` (0.01 to 1), `samples` (4 to 32), `steps` (100 to 2000, the budget), `seed` and `clearance`. The same seed gives the same routes. `adamStrategy` is its router strategy.
- `angleCrossRouter(options)` gives the angle prices of WILD-025. A crossing costs `alpha0`, and a shallow crossing costs up to `alpha` more. Each round moves a way when its length and its crossing prices fall.
  Its options are `alpha0`, `alpha`, `p` (the power of the cosine) and `rounds`. `angleCrossStrategy` is its router strategy.

### The router `rules`

The router `rules` is opt-in. It is not in `STRATEGIES`, so the default outputs do not change. A rule file is data: each rule has a selection, a term and a weight. `compileRules` turns a file into one energy, and `solveRules` moves the free legs of `shared` down it with the steps of Adam. A hard rule is not a term: a route that breaks one goes back to its first points.

- `rulesRouter({ name, rules })` takes a rule file. `checkRules(file)` gives one text for each fault.
- The preset `energy` holds the energy of RULE-019, with the term `angle` at each crossing. The option `descent: "gradient"` takes plain steps over all near legs, and no sample.
- The term `angle` alone raises the crossing angle on 10 of the 15 families of `screen-v3`. Inside `energy`, the other terms outweigh it, and the angle rises on 4 families and falls on 1. The record is `scripts/data/rules/energy.json`.
- The selections are `free`, `free-pairs`, `free-boxes`, `free-crossings` and `free-image`. The terms are `hold`, `spring`, `gap`, `angle`, `direction` and `image`.
- The term `image` is the loss of the router `image` (RULE-027) as a term. The field `image` of its rule holds the options of the image.
- The field `window` of a rule with the term `angle` tells how many legs on each side of a crossing the term reads.
- The term `direction` turns each leg toward the nearest direction of a field (RULE-004). The field `directions` of its rule is 4 for orthogonal legs and 8 for octilinear legs. The preset `magnetic` holds it, with 8 directions.
- The preset `torque` holds the crossing torque of RULE-049, and the preset `image` holds the image loss with a `hold`.
- The field `variable` of a rule file tells what the solver moves. `legs` moves each free leg along its normal, and `points` moves each free point in x and y. The default is `legs`.
- The field `guard` of a rule file tells what happens when the crossings of a board rise. `board` gives back the first routes of the whole board. `routes` sends back one moved route at a time, and each step costs one count of the board for each moved route. The default is `board`.
- `freeVariables(graph, result, set, clearance)` gives the variables of a rule file on a result.
- `ADAM_RULES` is the energy of the router `adam`, and `adam` runs that file. `ELASTIC_RULES` is RULE-001, and `REPULSION_RULES` is RULE-003.
- The terms are TypeScript at this time, because the solver needs the slope of each term.

### The physical routers `repel`, `springs` and `nudge`

The routers `repel`, `springs` and `nudge` of PHYSICAL are opt-in. They are not in `STRATEGIES`, so the default outputs do not change.
They move the points of the routes with no grid and no search. So a small move of a node gives a small move of the routes.

- `relaxRoutes(graph, routes, options)` gives the forces of PHYSICAL. Each route first gets `legs` legs of equal length, and its two ends stay.
  The boxes push the points (`boxPush`, `clearance`). The points of other routes push the points (`edgePush`, `gap`). A spring pulls each point to the middle of its neighbors (`spring`).
  All the points move together in each step, so the order of the edges does not change the result.
- `keepRules(graph, routes, backup)` keeps the rule `no-pass-through`. A route through a box gets its route of `backup`, and then the route of `corners`.
- `repelRouter(options)` starts from the straight lines of `straight`, and the forces of `relaxRoutes` move them. `repelStrategy` is its router strategy.
- `springsRouter(options)` smooths the routes of `shared` with springs, and the boxes push the points. The corners become curves. `springsStrategy` is its router strategy.
- `nudgeRouter(options)` moves the parallel legs of the routes of `shared` to even gaps, after the nudging of Wybrow, Marriott and Stuckey (2009).
  A track is the legs of one axis on one line, so each lane of `shared` stays one lane. A track at an end of a route stays.
  Its options are `reach` (4 to 96), `lane` (0 to 16) and `spacing` (0 to 32). `nudgeStrategy` is its router strategy.

### The portfolio router

The router `portfolio` is opt-in. It is not in `STRATEGIES`, so the default outputs do not change. [`PORTFOLIO.md`](../../docs/research/PORTFOLIO.md#the-portfolio-router-portfolio-api) gives its tables.

- `routePortfolio(graph, options?)` runs the router `shared` first, then more members for the size band of the graph. It gives the output with the fewest guard breaks, then the most ink saved (B1).
- The options are `rule` (`collection` or `all`), `cap` (1.1, 1.25 or 1.5), `k` (3, 5 or 8), `budgetMs`, `maxMembers` and `hashes`.
- `hashes` sets the members with an `outputHash` in the trace. With `pick` (the default), only the base and the winner get a hash, and only when the winner is not the base. With `all`, each member that ran gets a hash. The output and the winner do not change. [The hash of the router](../../docs/research/PORTFOLIO.md#the-hash-of-the-router-hash-lazy) gives the times.
- The size bands are 1 to 12, 13 to 24, 25 to 40, 41 to 64 and 65 to 128 nodes. An input above 128 nodes uses the last band.
- Without `k`, the members are the fit of the band. Each member has a node limit, so the default is deterministic. The limits keep the model time at or below 45 ms. The model counts the key on the output of each member, and the hashes of a pick that moves.
- At 41 to 64 nodes, the fit runs one member at the cap 1.5 under the rule `collection`. Above 64 nodes, the fit is `shared` alone.
- With `k`, the members are the first `k` names of the greedy set of the band.
- A member passes the guard when it has no more breaks of each hard rule than `shared`. It also has no edge with a stretch above the cap. Under the rule `collection`, it also has no shared segment with edges of two collections. The base `shared` always passes.
- `budgetMs` is an opt-in ceiling. A cut by the budget makes the output depend on the speed of the machine.
- `budgetMs` is a soft limit between members. The router examines it only before each member, so a slow member runs to its end. With `budgetMs: 50`, the median on large boards was 142 to 239 ms.
- Version 0.6.0 changes the default of `routePortfolio`. [The defaults of 0.5.1 and 0.6.0](../../docs/research/PORTFOLIO.md#the-defaults-of-051-and-060) gives the old and the new members of each band.
- Version 0.7.0 changes it again. [The defaults of 0.6.0 and 0.7.0](../../docs/research/PORTFOLIO.md#the-defaults-of-060-and-070) gives the members that change.
- The router picks with `selectBest` of `@mark1russell7/layout-contract`, the one run-time dependency of the core.
- The result has the output, the winner, the trace of the pick and the move count `move.pick`.
- `exactStretches(graph, options?)` gives a function from the routes to the stretch of each edge in the exact model. The router uses it for the cap. `exactStretch` gives the largest stretch.
- `portfolioRouter(options?)` gives a `Router`, and `portfolioStrategy` is the router strategy. Add `portfolioStrategy` to a registry of your own to race it.
- `portfolioStrategy.schema` declares each option except the clock `now` (SCHEMA-GAPS). The lists of `rule`, `cap`, `k` and `hashes` come from `PORTFOLIO_RULES`, `PORTFOLIO_CAPS`, `PORTFOLIO_KS_API` and `PORTFOLIO_HASHES`.

```ts
import { routePortfolio } from "@mark1russell7/highways";

const { result, winner } = routePortfolio(graph, { rule: "all", cap: 1.25, k: 5, budgetMs: 50 });
```

### The router `shared-stretch`

The router `shared-stretch` is opt-in. It is `shared` with the stretch order `sifting`. It is not in `STRATEGIES`, so the default outputs do not change.

- `sharedStretchStrategy` is the router strategy. Add it to a registry of your own to race it.
- Its routes are the routes of `shared`. Only the lane order of the runs changes.
- On `screen-v1`, the order `sifting` cuts the lane crossings and the broken pairs of `shared` from 21 to 16.
- Each run calculates the relation of each pair of its lanes. On a dense board of 1000 boxes, a route takes 25 times the time of `shared`.

### Declarations of the options

Each strategy declares its options in `schema`. A declaration tells the type, the range, the step and the meaning of one option. Tools make controls and sweeps from these declarations, with no other data.

| Type | Fields | Values |
|---|---|---|
| `number`, `integer` | `min`, `max`, `step`, `scale`, `special`, `marks`, `values` | A number. An `integer` takes only whole numbers. With `values`, only one of `values`. |
| `boolean` | | `false` or `true`. |
| `enum` | `values`, `custom` | One of `values`. With `custom: "function"`, also a rule of the caller. |
| `function`, `strategy`, `list`, `object` | `step` (for `strategy`) | A rule, a strategy, an array or an object. A sweep cannot set them. |

Each declaration has a `describe` sentence and an optional `default`.

- The range from `min` to `max` is the range of a control and of a sweep. The strategy can take a value outside it.
- The `scale` is `linear` or `log`. A sweep on the scale `log` gives values with equal ratios.
- The `special` values are valid outside the range. `Infinity` sets no limit.
- The `marks` are the notable values: the default and the values of the sweeps of the benchmark.
- The `values` of a number option are its only valid values. A control shows them as a list, and a sweep gives them. The `cap` of the portfolio router uses them.
- An enum with `custom: "function"` names the known rules of an option that also takes a rule. A control sets the names, and a caller can still give its own rule.
- The `default` is the value that the strategy uses when the caller and `defaults` give no value. A value of `defaults` comes first.

The type `OptionSchema<O>` needs one declaration for each key of the options, and no other key. A number option needs a number declaration, and an enum declaration takes only the values of its type.
An option of a rule or its name, for example `GroupRule | "collection" | "all"`, takes an enum of the names or a declaration of the rule.

The option `rule` of the routers `trunks`, `shared` and `shared-all`, and of the highway strategies `keys`, `shared-ways` and `soft-keys`, takes a name (SCHEMA-GAPS):

- With `collection`, the rule is `byCollection`. With `all`, each edge has one key. For the router `shared`, `all` is the same as no rule.
- The `defaults` of each strategy keep the rule `byCollection`, as before. The declaration gives its name `collection` as its `default`. The router `shared-all` sets no rule.
- A rule of the caller stays valid. The name `collection` gives the same output as the rule `byCollection`.

The helpers read the declarations:

- `optionDefaults(strategy)` gives the effective default of each option. The strategy gives the same output with this object as with no options.
- `listOptions(strategy)` gives each option with its key, its declaration and its default, in the order of the schema.
- `checkOptions(strategy, options)` reports each value without a declaration, of the wrong type, out of the range, not a whole number or not one of `values`. It changes no value.
- `clampOptions(strategy, options)` moves each number into its range, for a control. A number with `values` moves to the nearest value. A special value stays.
- `checkSchema(strategy)` reports each option of `defaults` without a declaration, and each bad declaration.
- `sweepValues(declaration, { count, special })` gives the values of a sweep. Without `count`, a number option gives its `marks`. Else, a number option with `values` gives its `values`.
- `sweepOf(strategy, key, options)` gives one setting for each value of a sweep. The name of a setting is the key and the value.
- `sweepGrid(strategy, keys, options)` gives one setting for each combination of the values of the keys.

`OPTION_RECORDS` lists the options of three functions that are not strategies. Each record has a name, one sentence, its defaults and its schema:

- `pick` has the thresholds of `pickLevel`. `PICK_SCHEMA` gives them the range 1 to 16,384 pixels, the largest side of a canvas.
- `gutter` has the options of `gutterRoutes`. `GUTTER_SCHEMA` holds the one declaration of `bendCost`, and the router `corners` reads it.
- `lane-stretch` has the options of the stretch order. `LANE_STRETCH_SCHEMA` declares them.

`listOptions`, `optionDefaults`, `checkOptions`, `clampOptions` and `checkSchema` take a record in the place of a strategy.

The benchmark functions take these settings. A sweep from the declarations gives the same table as the hub-limit sweep of CUSTOM:

```ts
import { CASES, routerStrategies, sweepOf, sweepSections } from "@mark1russell7/highways";

const graph = CASES.find((c) => c.name === "case-hub-chain")!.make();
const rows = sweepSections("case-hub-chain", graph, sweepOf(routerStrategies.sections, "stretch"));
// The settings are "stretch 1.25", "stretch 1.5", "stretch 2", "stretch 3" and "stretch Infinity".
```

A test examines each built-in strategy with `checkSchema`. Thus an option of `defaults` without a declaration makes the test fail.

### The strategy catalog

`strategyCatalog` is each strategy that has a key and each member of the router `portfolio`, as data. It has the shared form of `@mark1russell7/layout-contract`, so a chooser or a sweep reads each engine in one way.

```ts
import { strategyCatalog } from "@mark1russell7/highways";
import { catalogDefaults } from "@mark1russell7/layout-contract";

const shared = strategyCatalog.strategies.find((s) => s.key === "router/shared")!;
catalogDefaults(shared); // the default of each option that has one
```

The npm package holds the same catalog as the file `@mark1russell7/highways/strategy-catalog.json`. The build writes it, with the version of the package.

- `optIn` is `true` for each strategy outside `STRATEGIES`. A baseline has `baseline: true` too, and a chooser does not offer it.
- `deterministic` is `true` for each strategy at its defaults. A test runs each strategy two times, and then in two other processes. It compares each bit.
- `determinismNote` names an option that starts a clock: `budgetMs` of the router `portfolio` and `budget` of `board-portfolio`.
- `supports.nodePositions` is `engine` for the room strategies and `host` for the others, at their defaults. A curve strategy gets no node, so it has no value.
- `limits.nodes.max` is `maxNodes` of the strategy.
- A list option that names plans, for example `generators` of `select`, holds bare names of the step `highway`.
- A member of the router `portfolio` has the step `member`, for example `member/hw:cubu`. `portfolioMember(id)` gives its router, and `strategyOfKey` does not read its key.
- The text of a member with fixed settings names the strategy that it runs and the values that it sets. Each other member has the text of its strategy. Its `options` are the ones that stay open.

The test of the catalog states two counts. No run can examine the owner of the node positions for a curve strategy, and each place of `routeSpace` matches an option.

The step `plugs` gives the plugs of the router `corners`. The step `group` gives the grouping rule of the zoom levels, and the step `levels` makes the levels.

### The strategy space `routeSpace`

`routeSpace` gives the stages of the routers and their options as data of the schema `strategy-space/1` of `@mark1russell7/layout-contract`. Its engine is `highways`.

| Stage | Options | Routers that read it |
|---|---|---|
| `grouping` | `edge-key`, `quadtree`, `kd`, `cut`, `agglomerative`, `leiden`, `pack`, `data-keys` | `edge-key`: `trunks`, `shared`, `keys`, `shared-ways`, `soft-keys`. The other options: `sections`. |
| `plugs` | `facing`, `side`, and `rule-<name>` for each plug strategy | `corners` |
| `routing` | 6 routers, 11 opt-in routers, 67 highway plans, and the 18 routers and plans of `ROUTE_SPACE_NOT_DRAWN` | Each config |
| `gate` | `breakeven`, `stretch`, `ambiguity`, `hysteresis`, `ids` | Each highway plan without the keys of the gate |
| `lane-order` | `bundle`, `run`, `stretch` | `trunks`, `shared`, `sections`, `keys`, `shared-ways`. Only `shared` and `shared-ways` take `stretch`. |
| `smoothing` | `smooth` | Each router with the option `smooth` |
| `levels` | `depths`, `venation`, `detail` | `sections` |
| `combine` | `portfolio` | No router: the portfolio replaces the other stages. |

- Each router of the router table is a point of `routeSpace.named`, with its name. `routeConfig` of the point gives the same routes as the router.
- `routeConfig(graph, config)` checks the config with `checkConfig`. A config with a break causes a `RangeError`.
- A param that a config leaves out takes its default. Two spellings of one config give one `configId`.
- A router that does not read a stage has `null` there. The constraints of the space keep the other options out.
- An infinite limit is a `bool` param `limit<Key>` and a conditional param. An option without a default is a `bool` param `set<Key>` and a conditional param.
- A list of other plans, for example the `generators` of `select`, is one `bool` param `<key>:<source>` for each source.
- Each option declares `supports: { shape: ["rect"] }`, because each router reads a node as its box. `spaceShapeKinds(routeSpace)` gives `rect`, and a draw with `shapes: ["circle"]` gives an error.
- `ROUTE_SPACE_LEFT_OUT` gives each option that the space does not hold, with its reason. The router gets the default of that option.
- `ROUTE_SPACE_MISFITS` gives each keyed router and each keyed plan that is not a named point. The list is empty.
- `ROUTE_SPACE_NOT_DRAWN` gives each control, and each router or plan that waits for a screen, with its reason. `energy` and `xpbd` wait there for the first grammar screen. Each one is a named point with typed params.
- `routeDrawSpace` is `routeSpace` without the rows of `ROUTE_SPACE_NOT_DRAWN`. Draw a sample, a sweep or a search from it, because a control is not a choice.
- A config of `routeDrawSpace` has the same id in `routeSpace`, and `routeConfig` routes it.
- `configOfMember(name)` gives the point of a member of `MEMBER_FORMS`, or a reason. `routeConfig` of the point gives the routes of the member.
- `routerOfConfig(config)` gives the `Router` of a config. Its name is the key of the named point, or the `configId`. It keeps the `maxNodes` of the strategy.
- A name without a form gets its named point. Thus each opt-in router and the control `shared-ways-all` have a point.
- `MEMBER_MISFITS` gives each name with no point, with its reason. The list is empty.
- Each form of `MEMBER_FORMS` is a point. The name `portfolio` gives the point of the stage `combine`.
- A wider range of an option changes the digest of the space. A config from before the change keeps its id and its routes.
- The seeded points of `grammar-points.ts` can change with the range, because a draw takes its value from the range.
- The portfolio router is the point `portfolio` of the stage `combine`, with the params `rule` and `cap`. It chooses its members from the size of the input, so its config has an empty list `members`.
- The stage `combine` replaces the other stages. A sample or a count without meta options does not hold it, so name the point when you race it.

```ts
import { checkSpace, configId } from "@mark1russell7/layout-contract";
import { CASES, routeConfig, routeSpace } from "@mark1russell7/highways";

checkSpace(routeSpace); // []
const graph = CASES[0]!.make();
const result = routeConfig(graph, routeSpace.named!["shared-all"]!);
// The config of `shared-all` is the router `shared` with the key rule `all`.
configId(routeSpace, { space: "highways", stages: { routing: { option: "corridors" } } });
```

## Measures and the report

The [note on the measures](https://github.com/metrograph-labs/highways/blob/main/docs/research/MEASURES.md) gives an id, a formula and a scale to each measure. Each measure is a pure function, and its TSDoc names its id.

| Ids | Functions |
|---|---|
| R1, R2 | `crossingAngles`: the crossings and their angles. `countCrossings` stops its full count above `CROSSING_BUDGET` and then gives an estimate with its interval. |
| R4, R5 | `totalTurn`, `detourSpread` |
| R11 | `plugSpacing`: the gaps between the plugs of each side |
| B1, B4 | `inkSaved`, `ambiguity` |
| B5, B5b | `laneCrossings`: the lanes that flip between two shared segments. `laneBreaks`: the lanes against the sides where their routes part, and all the lane crossings of a way |
| B12 | `falseJoins`: the share of the ink where edges of two groups or more read as one line, for all routes and for each edge |
| C1, C2, C3 | `g1Defect`, `g2Defect`, `bendingEnergy` |
| C4, C8 | `curvatureVariation`, `curveDeviation` |
| C12 | `curveAgreement`: the gap between the curves of the routes on each run of points that they share |
| Z5 | `levelRatio`: the largest ratio of the item counts of two levels, and the spread of the ratios |
| Z6, Z7, Z8 | `nestingFaults`, `positionStability`, `orderStability` |
| Z10 | `changeGraph` makes a seeded small change, and `routeStability` compares the routes |
| Z11, Z11b | `moveResponse`: the moves of the routes after one node moves, for the routes of that node and for the others |
| G1, G2, G8, G9 | `modularity`, `cutShare`, `treeCost`, `groupStability` |
| G4, G5, G7 | `groupFill`, `itemOverlaps`, `silhouette` |
| M2, M3, M5 | `roomOrderFaults`, `boxDisplacement`, `distanceDistortion` |
| H3 | `routeSymmetry`: the share of the routes that a mirror or a half turn of the board keeps |

A quadratic measure examines a seeded sample above its limit, so the values of a large board are estimates.

`runSuite` measures several seeds of each fixture family, for the steps `router`, `curve`, `room` and `group`. The first seed of a family is the fixture itself. The report has these parts:

- `rows`: one row for each step, fixture, seed and strategy.
- `summaries`: the median, the interquartile range, the minimum and the maximum of each measure over the seeds.
- `fronts`: the Pareto front of each step on each fixture family, on the axes of `FRONT_OBJECTIVES`.
- `rules`: the counts of the six proposed hard rules of MEAS0 for each strategy.

A strategy with a violation of a hard rule of today does not enter the front.

```ts
import { formatFronts, runSuite } from "@mark1russell7/highways";

const { report } = runSuite({ max: 1000, seeds: 5 });
console.log(formatFronts(report.fronts));
```

The script `bench` takes `--seeds <n>` and `--report <file>`. A family with more nodes than `--seeds-max-nodes` (default 1 000) gets one seed only. `--suite-steps <a,b>` runs only these steps of the suite. The workflow `Bench` keeps `report.json` and `bench.json` as an artifact. The tables of today do not change.

The workflow `Bench` runs the suite in parts. Each part writes its report, and `joinReports` joins the reports into the report of one run.

Three options of `runSuite` keep each part short (BENCH-GREEN):

- `shard` runs one shard of the cells of the steps `router` and `highway`. The strategy at place `s` on the seed `k` belongs to the shard `(s + k) % count`.
- `caps` stops a strategy above a fixture size. The report lists each such cell in `capped`.
- `pair` names a baseline router, for example `shared`. On the first seed of each fixture to `pairMax` nodes, the baseline routes in turn with each strategy. The row gets `paired`, with the two medians and their ratio.

`compareStep` runs each strategy of one step on one board, with the measures of the suite. It gives one row for each strategy and the Pareto front of the step. The options give each strategy its own options.

`compareAnyStep` does the same for each step of `COMPARE_ALL_STEPS`, which is `STEPS`. The compare page of the site uses it.

- The step `highway` makes the plan of each strategy, and `follow` routes the plan, as in the screen. `highwayRouters` gives these routers.
- The steps `plugs`, `levels` and `whole` run each strategy as a router (`stepRouterStrategy`), and measure the routes as the step `router`.
- The step `room` opens the gaps of a packed board with each strategy and measures the open board with `roomValues`.
- The option `onRow` gets each row when its strategy is done, so a host can show the progress.

With the option `lanes`, the step `curve` opens each shared way of the routes of `curveRouter` into lanes, and each curve draws the lanes. Each input then has its `lane`, so the curve `highway` bends the lanes of a bundle as one with each of its options.

```ts
import { compareStep } from "@mark1russell7/highways";

const { rows, front } = compareStep("curve", graph, { options: { arc: { radius: 20 } } });
const lanes = compareStep("curve", graph, { curveRouter: "shared", lanes: { width: 5, maxWidth: 30 }, options: { highway: { jog: "quintic" } } });
```

## The corpus families

`HIGHWAYS_FAMILIES` lists the 48 generators of the boards of the screen and the site. Each one is a family of `@mark1russell7/layout-contract`, with its dimensions as data. `highwaysRegistry()` makes a registry of them.

- The first 6 families make the boards of `screen-v1` and `screen-v2`.
- `COVERAGE_FAMILIES` adds 9 families: `frame-rows`, `pipeline`, `fan-out`, `two-hubs`, `uneven-sizes`, `thin-bars`, `sparse-long`, `local-mesh` and `bipartite`.
- `WEEKLY_FAMILIES` adds worst cases: `bottleneck`, `parallel-edges`, `maze`, `channel`, `comb`, `spiral`, `switchbox`, `escape`, `rings`, `walled-level`, `layered`, `lattice-x`, `arc-row`, `nested`, `tree`, `geometric`, `pinwheel`, `butterfly` and `swimlanes`.
- The weekly families of batch 8 are `schema`, `bus` and `bricks`.
- The weekly families of batch 9 are `snare`, `tile-ladder`, `carpet`, `staircase`, `task-plan`, `commit-graph`, `small-world` and `reversal`.
- The weekly families of batch 10 are `treemap`, `macro-pins` and `random-blocks`. Only `walled-level` is in a screen set.
- The screen set `screen-v3` has the first 15 families, each with 10 seeds.
- The screen set `screen-v4` has the 60 boards of `screen-v2`, each after `makeRoom`.
- `signTestPower(n)` gives the least count of families out of `n` that passes a two-sided sign test at the level 0.05. For 15 families, the count is 12.

```ts
import { highwaysRegistry, signTestPower } from "@mark1russell7/highways";

const { graph } = highwaysRegistry().generate("fan-out", 4, { leaves: 40 });
console.log(graph.nodes.length, signTestPower(15)); // 41 12
```

[The corpus families](https://github.com/metrograph-labs/highways/blob/main/docs/LAYOUT-RECORDS.md#the-corpus-families-corpus-gen) give the dimensions of each family.

## The same routes on each platform

A transcendental Math function, for example `Math.atan2` or `Math.hypot`, can give a different last bit on another platform or node version. A decision of a router must not depend on that bit.

- The script `scripts/check-math.ts` of the repository counts these calls in each source file. `pnpm test` fails when a count goes up.
- For a new decision, use exact arithmetic: a cross product, a dot product or a squared length.
- A compare function of a sort must be a total order. Otherwise, two engines can give two orders.
- The lane order of a run comes from a merge sort of the package, so each engine gives the same order (LANE-ORDER).
- Each sort of the stretch orders (LANE-STRETCH) has a total order. Its ties break by the key of the edge or of the run.
- The workflow `Xplat` compares the routes of 4 cells. Its check `Xplat OK` fails on a route that differs. This claim holds for `corners`, `shared`, `shared-stretch` and `sections`, on 75 rows, and for no other router.
- Version 0.8.0 changes the default lane order of some shared runs. No route point moves. [The lane order](../../docs/research/XPLAT.md#the-lane-order-lane-order) gives the changes.
- The note [`XPLAT.md`](../../docs/research/XPLAT.md) gives the result of the item XPLAT-HASH.

## The fingerprint of each router

A fingerprint is a hash of the routes of one keyed router on fixed probe boards. A consumer routes again only the routers with a changed fingerprint.

```ts
import { routerEntries } from "@mark1russell7/highways";

for (const entry of routerEntries()) console.log(entry.key, entry.fingerprint);
```

- `routerEntries()` gives the 23 router strategies and the 67 highway strategies of `KEYED_STRATEGIES`. A highway strategy routes with `follow`.
- `fingerprintProbes()` gives 28 boards with the seed 1. Each corpus family gives one board at its defaults. Each size band of the portfolio has a board.
- The hash of a probe is `probeHash` of `layout-contract` over `resultForm`. It reads the exact numbers, and it does not read the fields `through` and `near`.
- A probe that throws, or that has more nodes than `maxNodes` of the router, gets the hash `REFUSED_PROBE`.
- The fingerprint is `fingerprintOf` over the hashes of the probes: 16 lowercase hex digits.
- The table `ENTRY_FINGERPRINTS` ships with each release. The CI job `fingerprints` and each cell of `Xplat` compare the table with a fresh read.
- A change of the routes of a router changes the table. Start `pnpm --filter @mark1russell7/highways fingerprints --write`, and commit `src/fingerprint/table.ts`.

## License

MIT
