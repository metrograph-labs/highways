---
"@mark1russell7/highways": patch
---

The independent check of the field `through` reads a depth of 1e-6 or less as a depth of 0. Before, a route on a wall with a depth of 6e-14 got the class `band`, and not `wall`. No contact and no route changes.
