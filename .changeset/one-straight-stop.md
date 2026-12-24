---
"@mark1russell7/highways": patch
---

One function, `dropStraightStops`, removes the stops of a polyline on a straight line. The zoom levels, the level strategy `detail` and the gutter routes had their own copies. The test of a straight line is relative to the lengths of the legs, so a small or a large board gives the same stops. The routes and the links of all board sets of the screen do not change.
