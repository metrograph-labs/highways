---
"@mark1russell7/highways": patch
---

PATCH: `gapLanes` has two new options, and the crossings of its lanes have a lower limit. No default changes.

- `spareLanes` lets the rule `greedy` use more lanes than the density of a gap, up to the count of the rule `left-edge`.
- `minPart` is the shortest part of a piece that changes its lane, in lanes. The rules `dogleg` and `greedy` read it.
- `laneBound(items, level, drawn)` gives the least crossings of all lane orders. New exports: `laneBound`, `MOST_ORDERS`, `LaneBound`.
