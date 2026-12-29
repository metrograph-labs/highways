---
"@mark1russell7/highways": minor
---

Two new opt-in routers, the entry `/simple`, and the box field `orbit`. No default changes.

- `elbowRouter` gives horizontal and vertical segments with at most two bends, as the edges of an organization chart. `aroundRouter` gives ways with horizontal and vertical segments around the other boxes. `elbowStrategy` and `aroundStrategy` are their strategies.
- The entry `@mark1russell7/highways/simple` has `straightRoutes`, `elbowRoutes` and `aroundRoutes`: a graph in, the routes out, with no marks. It is for a caller that counts its bytes.
- A node can have an `orbit`, the soft space around its box. The router `around` reads it as a cost: a length in the orbit of another box costs `orbitCost` times more. A graph with no orbit gets the same routes as before. Each other router ignores the field.

The space `routeSpace` has the points `elbow` and `around`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves them out and gives the same configs as before.
