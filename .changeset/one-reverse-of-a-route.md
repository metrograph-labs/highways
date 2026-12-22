---
"@mark1russell7/highways": patch
---

The runs of one highway plan now share one reverse of each route. Before, each run made its own copies. On the dense board of the heap gate, the router `gaps` made 4 GB of these copies. The routes are the same.
