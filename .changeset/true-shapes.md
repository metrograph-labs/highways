---
"@mark1russell7/highways": patch
---

The router `corners` and the `WayFinder` get the option `trueShapes`. With it, a way goes around the disc of a node with a circle as its `shape`, not around its box. The constructor of `Obstacles` gets a third parameter with the same option. This version is a PATCH: before 1.0.0, a new option with a default that keeps the old behavior raises PATCH. No default route changes.
