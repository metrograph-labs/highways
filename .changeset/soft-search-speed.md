---
"@mark1russell7/highways": patch
---

The search for the clear way of a level link does less work. Each route and each level link stays the same.

- The heap of the soft search keeps one entry for each open vertex. A lower cost moves the entry.
- The step that pulls a path tight stops at the first box that the path does not go through.
- The new method `Obstacles.throughOther` tells if a segment goes through a box that the caller does not know.
