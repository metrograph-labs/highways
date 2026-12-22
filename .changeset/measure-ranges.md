---
"@mark1russell7/highways": minor
---

Each row of `MEASURES` has the new fields `min` and `max`, the range of the values of the measure. `RANGES` gives each range with its reason. The unit texts name no range: a share and a flag have the unit `share`, a signed value has `no unit`, and the share of the gap has `ratio`.

- `route.backtrack` and `treeCost` stay from 0 to 1 also for a result with more routes than edges, or with a node two times in an item. A valid result keeps its values.
- The lengths of Z10 and Z12 are over the width `W` of the board, not over the unit of the board. The new function `boardWidth` gives `W`. Thus a stability value compares across boards of different sizes.
