---
"@mark1russell7/highways": patch
---

The join of the corner graph skips each corner in the shadow of a box, because that corner has no sight. The links and the routes stay the same. The largest maze boards need 80 times fewer sight tests in the join. A limit of `joinWork` that stopped the join before can now let it end. `CornerGraph.joinTests` gives the count of the sight tests.
