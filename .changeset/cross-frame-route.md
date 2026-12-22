---
"@mark1russell7/highways": minor
---

The router `corners` gives an edge between two frames three legs: from the source to the wall of its frame, around the other frames, and from the wall of the other frame to the target. The two inner legs share the rooms of the inner edges, so the route goes through no box of a frame. When a leg has no route, the edge keeps the outer way of the version before.

`measureRouteFaults` and `checkProperties` do not count a frame that holds an end of the route. New exports: `framesOf`, the type `FrameItem`, and the input families `NESTED`, `TREE` and `GEOMETRIC`. A graph with no edge between frames keeps its bytes.

An inner route, and a join of two legs, keeps no stop on a straight line between its two neighbours (`dropStraightStops`, a new export). The path of the route stays the same.
