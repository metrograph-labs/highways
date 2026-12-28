---
"@mark1russell7/highways": minor
---

Each keyed router is a named point of `routeSpace` with typed params. The 11 new points are the controls `one-trunk`, `perimeter` and `border-walk`, the routers `image`, `rip-up`, `angle-cross` and `stress`, and the plans `drainage`, `branched`, `vascular` and `colonies`. `ROUTE_SPACE_MISFITS` is empty. The new space `routeDrawSpace` leaves these points out, and `ROUTE_SPACE_NOT_DRAWN` gives the reason of each one. Draw a sample from `routeDrawSpace`: it gives the same configs as `routeSpace` before this change.

This change is breaking for a caller that draws a seeded sample from `routeSpace`: the space has more options, so the seed gives other configs. Each config keeps its id and its routes.
