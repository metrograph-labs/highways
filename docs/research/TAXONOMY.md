# The types of the router

This note counts the types of the router and defines each one. It gives the rules that hold for each type, and it tells which code examines each rule. It also tells which dimension of the input space covers each field.

- The types are in [`model.ts`](../../packages/core/src/model.ts). The input file and its cell are in [`LAYOUT-RECORDS.md`](../LAYOUT-RECORDS.md#the-cells).
- The test `packages/core/src/taxonomy.test.ts` compares the tables of this note with the code. A new type or a new field without a row makes the test fail.
- The test also starts three routers on a board for each input rule. Thus the column "Held by" is a measured fact.

## Summary

- The model has 18 types: 4 for the board, 2 for the ports, 8 for the output and 4 for the machinery. An obstacle has no type of its own.
- 15 rules hold for the input. The routers examine 6 of them, and they throw a `RangeError` for a bad value.
- Only `corners` examines IN14, and only when it routes an edge in that frame.
- The routers do not examine the other 8 rules. A bad board then gives a result with no error. An edge to an unknown node gets no route, and a box with `NaN` gives a wrong route.
- `checkProperties` examines 8 rules of the output. For an edge to an unknown node it reports nothing, except when the result has zoom levels.
- 6 facts of the input have no dimension in the cell. The section [The gaps](#the-gaps) lists them.

## The terms in the literature

Three problems of the literature are near to the problem of this library. This table maps their terms to the types of the model. The sources are in the notes of the last column.

| Term of this library | Connector routing | Channel routing of chips | Switchbox routing of chips | Sources |
|---|---|---|---|---|
| board (`Graph`) | A diagram with placed shapes | A channel between two rows of cells | A region with pins on four sides | [FIELDS.md](FIELDS.md#chips-vlsi) |
| obstacle (`Node`) | Each shape, also the shape at the end of a connector | The two rows of cells | The wall of the region | [Wybrow 2009](FIELDS.md#wybrow09) |
| port (`Port`) | A connection point on a shape | A pin at a fixed column | A pin at a fixed place of a side | [Yoshimura 1982](FIELDS.md#yoshimura82), [Hamachi 1984](FIELDS.md#hamachi84) |
| edge (`Edge`) | A connector with two ends | A net with two pins or more | A net with two pins or more | [Yoshimura 1982](FIELDS.md#yoshimura82) |
| route (`Route`) | A path of legs parallel to the axes | Wires on tracks, with vias between the layers | The same as a channel | [Wybrow 2009](FIELDS.md#wybrow09) |

Two differences are important:

- A net of a chip can have more than two pins. An `Edge` has two ends. A net with more pins is a set of edges with one group key, and its shared way is a `Bundle` or a `SharedRun`.
- A chip has layers, so two wires can cross with no contact. A board has one plane, so a crossing is a cost and not an error.

## The types

Each row gives a type of `model.ts`, its fields and its definition. A type that is not an interface has no fields.

### The board

| Type | Fields | Definition |
|---|---|---|
| `Graph` | `nodes`, `edges` | A board: the full input of a router. |
| `Node` | `id`, `box`, `ports`, `data`, `parent`, `shape`, `margin`, `orbit` | A placed box. It is an end of its edges and an obstacle for the other edges. |
| `Edge` | `id`, `source`, `target`, `data` | A link between two ends, with free data for the grouping rules. |
| `End` | `node`, `port` | One end of an edge: a node, and optionally one port of that node. |

### The ports

| Type | Fields | Definition |
|---|---|---|
| `Port` | `id`, `at`, `side`, `along`, `range`, `rowHeight` | A place on a node where edges go in. It is fixed, or it is free in an interval of a side. |
| `Side` | none | One of the four sides of a box. |

### The obstacles

An obstacle has no type of its own. For one edge, each node is an obstacle, except its two ends and the frames that hold them. The input file has a type `LayoutObstacle`. The router reads the bounding box of its region as a node without edges.

### The output

| Type | Fields | Definition |
|---|---|---|
| `Result` | `routes`, `levels`, `bundles`, `runs`, `joinStopped` | The full output of a router. |
| `Route` | `edge`, `points`, `through`, `near`, `frame`, `outOfRoom` | The polyline of one edge, from the source to the target. |
| `Bundle` | `id`, `key`, `node`, `edges`, `trunk`, `room` | Edges that leave one node by one port and share the start of their ways. |
| `SharedRun` | `id`, `key`, `points`, `edges`, `room` | A stretch of way that two edges or more share, at any place. |
| `LaneRoom` | `left`, `right` | The free room on the two sides of a shared way. |
| `Level` | `depth`, `items`, `links` | One zoom level: the board with groups of nodes in place of nodes. |
| `LevelItem` | `id`, `box`, `nodes` | A node or a group of nodes that a level shows as one box. |
| `LevelLink` | `source`, `target`, `count`, `points`, `through` | All the edges between two items of a level, as one way. |

### The machinery

| Type | Fields | Definition |
|---|---|---|
| `Router` | `name`, `maxNodes`, `route`, `session` | A strategy with a name. It maps a board to a result. |
| `RouterSession` | `route`, `update`, `dispose` | A router on one set of nodes, for many sets of edges. `update` gives it new nodes. |
| `GroupRule` | none | A function that gives an edge its group key, or no key. |
| `InnerEdge` | `edge`, `frame`, `plug` | An edge that stays inside a frame. |

## The rules of the input

The column "Held by" names the function that examines the rule. The value "nothing" tells that no router examines it. The last column gives the behavior of `corners`, `shared` and `sections` on a board that breaks the rule.

| Rule | A good board | Held by | The result of a bad board |
|---|---|---|---|
| IN1 | Each `parent` names a node of the board. | `checkParents` | `RangeError` |
| IN2 | The parents make no cycle. | `checkParents` | `RangeError` |
| IN3 | `along` is from 0 to 1, with a `side` and without `at`. | `checkPort` | `RangeError` |
| IN4 | `range` has two numbers from 0 to 1, in order. | `checkPort` | `RangeError` |
| IN5 | `rowHeight` is a finite number that is not negative. | `checkPort` | `RangeError` |
| IN6 | Each end names a node of the board. | nothing | The edge gets no route. Only a router with zoom levels breaks `counts-sum`. |
| IN7 | The port of an end is a port of its node. | nothing | The router uses a free port. |
| IN8 | Two nodes have different ids. | nothing | The last node with the id is the end of the edge. |
| IN9 | Two edges have different ids. | nothing | Two routes have the same id, and the check of the output fails. |
| IN10 | Two ports of a node have different ids. | nothing | The router uses the first port or the last port. |
| IN11 | Each number of a box is finite. | nothing | The route ends at a wrong place, or it has a number that is not finite. |
| IN12 | The width and the height of a box are not negative. | nothing | The router gives a route with no error. |
| IN13 | A fixed port is on its box. | nothing | The route starts away from its box, and the check of the output fails. |
| IN14 | A frame holds the boxes of its children. | `roomNodes`, only in `corners` | `corners` throws a `RangeError`. `shared` and `sections` give a route with no error. |
| IN15 | Each side of a `margin` is a finite number that is not negative. | `checkMargin` | `RangeError` |

The option `outside` of `corners` sets the result for IN14. The default `throw` gives the error. With `skip` or `clamp`, the edge gets a route. An edge with no end in the frame gives no error.

These cases are good boards, and the routers accept them:

- A board with no node and no edge.
- An edge from a node to the same node, and two edges with the same two ends.
- Two boxes that overlap, and a box with no area.

### The check of the input file

`checkInput` of `@mark1russell7/layout-contract` examines an input file and gives its problems as a list. The core uses it only in a test. A router does not start it.

- Version 0.12.1 reports the rules IN3, IN6, IN8, IN12 and IN13.
- The main branch of the contract also reports IN7 and IN11.
- The two versions do not examine IN1, IN2, IN9, IN10 and IN14. These rules are about the parents, the ids of edges and ports, and the boxes of a frame.
- Version 0.12.1 does not examine IN15.
- `checkInput` refuses a box with no area. The routers accept such a box.
- `graphInput` writes no `range` and no `rowHeight`. Thus an input file of a board loses these fields, and `checkInput` cannot examine them.

## The rules of the output

`checkProperties` examines each rule, with a tolerance of 0.5 units. The name of the rule is the field `rule` of the violation.

| Rule | A good result |
|---|---|
| `complete` | Each edge with two known ends has a route of two points or more. |
| `ends-at-plugs` | Each route starts at its source box and ends at its target box. |
| `fixed-plugs` | A route with a fixed port starts or ends at the place of that port. |
| `no-pass-through` | No route goes through the box of a node that is not one of its ends. |
| `bundle-trunk` | Each route of a bundle starts with its trunk. An edge is in one bundle at most. |
| `run-shared` | A run has two edges or more. Each of their routes holds the points of the run in a row. |
| `counts-sum` | The items of a level hold each node one time. The counts of its links add up to the edges between items. |
| `link-ends` | Each link of a level starts and ends on the boxes of its items. |

One more rule holds for each router: the same input gives the same result. The screen starts each router two times and compares the results (`same-twice`).

## The relations

| From | To | Relation |
|---|---|---|
| `Edge` | `Node` | An edge has two ends. Each end names one node. The two ends can name the same node. |
| `Port` | `Node` | A port belongs to one node. Two nodes can have ports with the same id. |
| `Node` | `Node` | `parent` makes a forest. A node that has children is a frame. |
| `Route` | `Edge` | A good result has one route for each edge with two known ends. |
| `Bundle` | `Edge` | An edge is in one bundle at most. |
| `SharedRun` | `Edge` | An edge can be in many runs. |
| `Bundle` | `SharedRun` | The two types share `id`, `key`, `edges` and `room`. A bundle starts at a port, and a run starts at any place. |
| `Level` | `Node` | The items of a level are a partition of the nodes. |

## The dimensions of the input space

The cell of an input has one value for each dimension. This table gives the fact of the board behind each dimension of `LayoutCell`.

| Dimension | Read from | The router reads it |
|---|---|---|
| `containerSize` | The container of the input file | no |
| `containerShape` | The container of the input file | no |
| `obstacles` | `LayoutObstacle` | yes, as nodes without edges |
| `sizes` | `Node.box` | yes |
| `count` | `Graph.nodes` | yes |
| `mode` | The change of a variant | yes, with `RouterSession` |
| `edgeDensity` | `Graph.edges` over `Graph.nodes` | yes |
| `edgeShape` | The ends of the edges | yes |
| `groups` | `Node.parent` and the group of the box | yes, for a frame |
| `ports` | `Port.at`, `Port.side` and `Port.along` | yes |
| `edgeKey` | `Edge.data` | yes, with a `GroupRule` |
| `itemShape` | `Node.shape` | only `corners` with the option `trueShapes` |

## The gaps

These facts of a board change the work of a router, but the cell has no dimension for them. A corpus can thus miss them, and its coverage does not show it.

| Fact | Type | What covers it today |
|---|---|---|
| The interval of a free port | `Port.range` | nothing |
| The height of the row of a port | `Port.rowHeight` | nothing |
| An edge that stays inside a frame | `InnerEdge` | The dimension `inner` of the family `frame-rows` |
| More than one edge between two nodes | `Edge` | The dimension `copies` of the family `parallel-edges` |
| An edge from a node to the same node | `Edge` | nothing |
| The ring around a node | `Node.margin` | nothing |

The next steps, in the order of their worth:

1. Add the rules IN1, IN2, IN9, IN10, IN14 and IN15 to `checkInput`. The contract is the home of the check.
2. Tell a host in the README to start `checkInput` before the first route. A throw in `route` breaks the hosts of today.
3. Make `checkProperties` report an edge with an unknown end, also without zoom levels.
4. Write `range` and `rowHeight` in `graphInput`. Read them back in `inputGraph`.
5. Add the dimensions of the gaps to the shared cell of the contract.
