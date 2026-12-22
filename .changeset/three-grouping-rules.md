---
"@mark1russell7/highways": patch
---

Three new grouping rules: `agglomerative` merges near groups from the bottom up, `leiden` finds the groups that keep the most edges inside them, and `pack` fills groups for boards of 100 000 nodes. The rule `cut` has the new options `boxCost`, `refine` and `band`. The defaults of `cut` give the same groups as before.
