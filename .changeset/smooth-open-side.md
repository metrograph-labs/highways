---
"@mark1russell7/highways": patch
---

The router `corners-smooth` keeps its routes near the board when a free plug moves to an open side. The curve between two outer sides went up to 780 units out of the board on `packed-grid`. Now the way around with round corners also takes part, and the shorter way wins.

The class `WayFinder` gets the method `around`: the way through the corner graph, also when the plugs are in clear view.
