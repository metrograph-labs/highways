---
"@mark1russell7/highways": patch
---

The plug strategy `assign` reads the `rowHeight` of the ports, as `spread` and `leaders` do. The gap of a wall is at least the height of its tallest row. So a board with rows taller than 24 needs no `plugGap` above the limit of the schema. A board without a `rowHeight` keeps its plugs.
