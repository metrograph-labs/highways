---
"@mark1russell7/highways": minor
---

Two geometric decisions near zero take the exact sign of `@mark1russell7/predicates`. A float filter answers first, so only a near case costs more.

- `segmentHitsBox` and `segmentHitsRect` give the correct answer for a segment that touches a corner of a box, or passes it by less than the rounding.
- The router `repel` finds the side of a box against the chord of a route with no rounding.

A route of `repel` can change when the middle of a box is on the chord within the rounding. The function `segmentBoxDistance` can change by the size of the rounding. This change is MINOR, because a changed decision can change a route.
