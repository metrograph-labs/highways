---
"@mark1russell7/highways": patch
---

PATCH: the highway routers are faster on dense boards. Each route keeps its bytes.

- The lane order of each highway plan and of each set of shared stretches uses the table of common points. Two lanes no longer walk their common points for each compare.
- A peak of `hough` gives up its lines in one pass, not in one pass for each line.
- `mlseb` keeps its samples in one flat list, and it finds the near cells one time for each cell.
