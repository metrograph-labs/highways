# The hub test on a maze

An edge between two sections goes through the hubs of its sections. The routers `sections` and `sections-tree` refuse a hub way that is a bad route, and then the edge goes directly around the nodes.
On a large maze, they refuse almost each hub way, so the edges share no way. This page tells why, and it reads the option `hubTest`, which measures the hub way on the direct way.

## The two tests

| Test | A hub way is refused when | Router |
|---|---|---|
| The hub limit | It is longer than `stretch` times the straight line between its plugs, plus `stretchPad` margins. | `sections` |
| Out and back | It goes farther back from its target than `BACKTRACK_MIN` and `BACKTRACK_SHARE` permit (`goesOutAndBack`). | `sections`, `sections-tree` |

The two tests use the straight line. They do not look at the direct way that replaces the hub way.

With `hubTest: "direct"`, a hub way that fails is tested again on the direct way. It stays when these two conditions are true:

- It is not longer than `stretch` times the direct way, plus `stretchPad` margins.
- Its way back passes the way back of the direct way by no more than the same limits.

When the direct way is the straight line, the second test gives the same result as the first. The default is `line`, and then no route changes.

## The prediction

This list is from before the first measure.

1. On the largest mazes, the direct way itself is over the hub limit on 80 % of the edges or more. Confidence: high.
2. With `direct`, 50 % of the edges or more go through the hubs on the largest mazes, for each router. Confidence: medium.
3. With `direct`, the largest mazes have 3 times as many shared ways or more, and 10 % to 30 % less ink. Confidence: medium.
4. With `direct`, the mean detour on the largest mazes is 1.3 times that of `line` or less. Confidence: medium.
5. On the families without closed walls, `direct` changes 1 % of the hub routes or less. Confidence: medium.

## The read

The script `packages/core/scripts/hub-test.ts` writes the record [`hub-test/record.json`](hub-test/record.json). It has 6 seeds of `maze` at two sizes, and 3 seeds of each other family of highways.
The table and the predictions below are the read of the item. The record follows the routes of today, so its counts differ a little.
Each arrow goes from `line` to `direct`. A shared way has two edges or more. The detour is the mean over the boards.

| Router | Boards | Edges | Direct ways over the hub limit | Direct ways out and back | Edges through hubs | Shared ways | Edges on them | Ink ratio | Detour | Crossings |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `sections` | `maze`, default | 84 | 42 | 33 | 9 → 38 | 3 → 14 | 2 → 18 | 1.076 | 3.34 → 3.65 | 36 → 36 |
| `sections-tree` | `maze`, default | 84 | 42 | 33 | 20 → 41 | 4 → 15 | 5 → 20 | 1.039 | 3.44 → 3.74 | 34 → 36 |
| `sections` | `maze`, largest | 684 | 585 | 489 | 9 → 288 | 0 → 198 | 0 → 243 | 1.110 | 6.65 → 7.44 | 425 → 625 |
| `sections-tree` | `maze`, largest | 684 | 585 | 489 | 39 → 351 | 23 → 262 | 19 → 309 | 1.073 | 6.69 → 8.40 | 491 → 596 |
| `sections` | `comb` | 41 | 32 | 9 | 0 → 26 | 0 → 10 | 0 → 16 | 0.874 | 2.58 → 2.88 | 4 → 1 |
| `sections` | `spiral` | 41 | 23 | 21 | 1 → 18 | 0 → 8 | 0 → 13 | 0.990 | 6.16 → 6.57 | 13 → 8 |
| `sections` | `rings` | 42 | 24 | 20 | 5 → 20 | 0 → 2 | 0 → 3 | 1.048 | 3.48 → 3.81 | 11 → 19 |

No arm has a new route through a box on any board.

| Prediction | Result |
|---|---|
| 1. The direct way over the limit | Hit. It is 585 of 684 edges, 86 %. |
| 2. Edges through the hubs | Half hit. It is 42 % for `sections` and 51 % for `sections-tree`. |
| 3. Shared ways and ink | Half hit. The shared ways go from 0 to 198 and from 23 to 262. But the ink goes up by 11 % and 7 %. |
| 4. The detour | Hit. It is 1.12 times and 1.26 times. |
| 5. The other families | Missed. `sections` gets 25 more hub routes of 390 on `uneven-sizes`, and 15 of 568 on `many-groups`. |

- **The reason:** the tests use the straight line, and a maze has no route near that line. The direct way itself fails the hub limit on 86 % of the edges, and the test for out and back on 71 %. A hub way is as long as the direct way or longer, so almost none can pass. Its quality has almost no effect on the result.
- The hub ways share more, but they do not save ink. A hub is a free corner near the center of its section. In a maze, that corner is often in a side arm, so each edge pays the way into the arm and out again.
- On a board without closed walls, the direct way is a little longer than the line. So `direct` lets some more hub ways pass the limit.

**Decision:** `line` stays the default. The direct ways of a maze are the better routes on ink, detour and crossings. Use `direct` when the shared ways are more important than the length.

## What is next

- A hub on the way that most edges of its section use, and not near the center of its nodes. Then a hub way of a maze does not go into a side arm.
