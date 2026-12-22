---
"@mark1russell7/highways": patch
---

PATCH: two new strategies by key, with no change of a default: `router/stress` and `room/springs`. The router `stress` moves the bends of `shared` by stress majorization (RULE-008). The room strategy `springs` balances the gaps as springs against one spring of the board (RULE-055). New exports: `stressBends`, `stressStrategy`, `springBalance`, `springRoom`, their defaults and their types.
