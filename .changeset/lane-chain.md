---
"@mark1russell7/highways": minor
---

`highwayCurves` takes the offset of the lanes at a join from the same leg for each direction. Before, two lanes in opposite directions could shift on two different legs, and there they crossed.
This occurs where two ways with the same lanes have a different room. The narrower way gives the offset. The painted lanes of the router `shared-all` lose 390 crossing points on 84 boards.

The new function `chainLanes` gives each chain of open ways one lane width, the smallest one of the chain. Its result is a source for `laneRoutes`, `pullApart` and `highwayCurves`.
A lane then keeps its distance through each join, and no lane goes nearer to a box. The lanes are nearer to each other, so the function is a choice of the caller.
