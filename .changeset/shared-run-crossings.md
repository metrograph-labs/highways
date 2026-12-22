---
"@mark1russell7/highways": minor
---

The crossing count reads an end that lies on another segment by the rule of a shared run. It compares the side where a route joins the run with the side where it leaves.

- Before, the float sign of the end decided. It left out a crossing when the end lay on the line.
- The counts rise by approximately 5% on the screen boards.
- `countCrossings` has the new option `routes`, `crossingAngles` has the new parameter `routes`, and `paintedCrossings` is new.
- A board with more than 20 000 pairs of routes to read keeps the count of the signs, and `crossingsEstimated` is `true`.
- MINOR before 1.0, because the value of a measure changes.
