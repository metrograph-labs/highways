---
"@mark1russell7/highways": minor
---

Fixed: the corner graph and the soft graph have a limit of free points, 20,000 for a board and 16 more for each box. The room rule `lines` can make a dense board 300,000 px wide. The graph of such a board had 3 million points and used more than 2 GB of memory. It has 23,460 points, and `corners` routes the board in 0.4 s with 215 MB on one shared computer.

This version is a MINOR before 1.0: the routes change on a board above the limit. A board within the limit keeps its routes, and each board of the screen sets is within it.
