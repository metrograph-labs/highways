---
"@mark1russell7/highways": patch
---

PATCH: `variantsOf` gives the variants of a strategy: another metric, another neighbour graph, another order of the edges, a repair step or a cost for each link. The routers take the new option `linkCost`. Its default 0 changes no route. New exports: `VARIANT_TRANSFORMS`, `VARIANT_KINDS`, `EDGE_ORDERS`, `orderEdges`, `inEdgeOrder` and the functions of each transform.
