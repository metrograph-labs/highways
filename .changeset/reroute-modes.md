---
"@mark1russell7/highways": patch
---

Feature: `reroute(router, { before, last, after })` gives the routes after a change from the last result. The mode `incremental` routes only the edges that the change touches, and each other route stays the same object. The mode `full` routes each edge.
