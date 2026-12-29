---
"@mark1russell7/highways": minor
---

Seven new opt-in strategies use physical methods on the steps that had none. No default changes.

- `hubSpringGroups` puts the hubs of the sections at the balance of springs and repulsion.
- `dividedEnds` puts the edges that leave a box and the edges that come in on two halves of a side.
- `multilevelStrategy` moves the routes with the forces of `repel`, first on long legs. `skeletonStrategy` moves the bends of `shared` to the middle line between the boxes.
- `repelLevels`, `nudgeLevels` and `dividedLevels` move the links of the zoom levels apart. `dividedLevels` puts the two links of a pair of groups on two sides of a road.

Each one has a work limit as an option. The space `routeSpace` has the points `multilevel` and `skeleton`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves them out and gives the same configs as before.
