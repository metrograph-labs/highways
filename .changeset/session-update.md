---
"@mark1russell7/highways": minor
---

A session of a router takes new nodes: `session.update(nodes)`. The new function `edgesToReroute` gives the edges that need a new route after a change of some nodes. MINOR: the type `RouterSession` has a new method, so an own session of a router needs it too.

A session of `withBoxMargins` has the same method, and it follows nodes that get, change or lose a margin. `edgesToReroute` reads the ring of a node as a part of its box.
