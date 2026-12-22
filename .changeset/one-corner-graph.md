---
"@mark1russell7/highways": patch
---

The portfolio router builds each corner graph one time. Before this version, the key and each member built an equal graph again. The outputs keep their bytes. `PortfolioRoute` has a new field `graphs`. It counts the graphs that the pick built, and the uses that needed no new graph.
