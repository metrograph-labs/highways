---
"@mark1russell7/highways": patch
---

The highway strategies `fdeb`, `hdbscan`, `spectral` and `resistance` have the new option `groupWeight`, from 0 to 1. The compatibility of two edges of two groups gets the factor `1 - groupWeight`, so a mixed bundle splits. The default is 0, and it changes no route. The new measure `bundlePurity` (`route.bundle.purity`) gives the share of the largest group on the shared ways.
