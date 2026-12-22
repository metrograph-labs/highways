---
"@mark1russell7/highways": minor
---

A free plug moves to an open side of its box when the side that faces the other end is closed. On a board of boxes that touch, a route between two boxes at the edge goes around the outside of the board. Before this version, that route went through the boxes between them.

This changes the default output of `corners`, `shared`, `shared-all`, `trunks`, `sections` and the highway strategies on such boards only. A route that goes through no box keeps its bytes. With `outSteps: false`, no route changes.
