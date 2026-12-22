---
"@mark1russell7/highways": minor
---

The crossing count (`crossings` of `measureQuality`, `crossingAngles` with the routes) reads an end that lies on another segment by the rule of a shared run: it compares the side where a route joins the run with the side where it leaves. Before, the float sign of the end decided, and it left out a crossing when the end lay on the line. The counts rise by about 5% on the screen boards. `countCrossings` has the new option `routes`, and `paintedCrossings` is new. MINOR before 1.0, because the value of a measure changes.
