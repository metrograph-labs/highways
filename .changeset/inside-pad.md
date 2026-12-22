---
"@mark1russell7/highways": patch
---

The containment test `Obstacles.inside` counts the pad of each box within `pad` of the point. Before, it read only the grid bucket of the point, so a box in the next bucket did not count its pad. A corner in that pad stayed in the visibility graph. Some routes of `trunks`, `sections` and the routers that use their graph get other points on boards with dense groups. This version is a PATCH: it corrects a fault, and it changes no export.
