---
"@mark1russell7/highways": patch
---

PATCH: `countCrossings` and `measureQuality` give a full count up to 20,000,000 crossings. The old limit was 20,000 segments. Above the budget, the estimate has a 95% interval. New exports: `readCrossings` and `CROSSING_BUDGET`. `measureQuality` takes optional options.
