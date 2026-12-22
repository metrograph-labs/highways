---
"@mark1russell7/highways": patch
---

PATCH: six new strategies by key, with no change of a default: `highway/savings`, `highway/current-corridors`, `highway/grassfire`, `group/termites`, `router/angle-cross` and `whole/layers`. A `Section` has the new optional field `hub`, the place of its hub. `CornerGraph` takes an optional list `points` in place of the corners, and it has the new method `pathThrough`. The functions `bundleTerminal`, `discountedCorridorPlan` and `blurImage` are new exports.
