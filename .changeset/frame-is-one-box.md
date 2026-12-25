---
"@mark1russell7/highways": patch
---

A room strategy in the whole strategy `pipeline` moves a frame and its nodes as one box. The rows of a frame moved apart from their frame before, and the router then threw a `RangeError` on a graph with frames. The new export `openBoard` opens the gaps of a graph with this rule.
