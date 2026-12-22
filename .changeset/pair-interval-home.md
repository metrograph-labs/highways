---
"@mark1russell7/highways": patch
---

The interval of a sampled pair count comes from `uStatisticInterval` of `@mark1russell7/rigor-statistics`. Before, `routePairCrossings` had its own bootstrap, and its interval was too narrow at a small sample. For 8 of 40 routes, the interval now holds the full count for 192 of 200 seeds, from 177. A sample has 3 routes or more. The count `pairs` does not change for a sample of 3 routes or more, and a count of all routes does not change.
