---
"@mark1russell7/highways": patch
---

Fix: a router session and `edgesToReroute` compare the free data of a node without JSON. A cycle or a bigint in the data gives no error, and a changed `Set` counts as a change.
