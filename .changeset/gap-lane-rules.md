---
"@mark1russell7/highways": patch
---

PATCH: `gapLanes` has two new lane rules and three new options. No default changes.

- `tracks: "dogleg"` lets a long piece change its lane inside a gap, at most `maxJogs` times. A gap needs up to 9% fewer lanes than with `left-edge`.
- `tracks: "greedy"` uses the fewest lanes that a gap can have. A piece changes its lane only when that removes more than `jogCost` crossings.
- `passes` reads the gaps again with the lanes of the other gaps. A gap gets new lanes only when they give fewer crossings.
- `benchTracks` reads each of these options (`TRACK_ARMS`). Its rows have new counts: the crossing pairs, the bends, and the crossings inside the junctions (`junctionCrossings`).
