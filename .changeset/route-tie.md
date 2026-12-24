---
"@mark1russell7/highways": minor
---

The search of the corner graph has a tie rule, so some routes of `shared` and `shared-all` change. The public API does not change.

- The rule is for a search with a cost function, for example the search of a router that shares ways. There, two path costs within 1e-9 tie.
- Among the paths that tie, the last leg is the longest one. Then the walk takes the corner that turns most to one side.
- A search with no cost function has one floor. So `corners`, `trunks` and `sections` keep their routes.
- `shared` with no key gives the routes of `corners`.
- On 93 boards, with 6,589 routes for each router, 46 routes of `shared` (0.70%) and 337 routes of `shared-all` (5.11%) move.
- On these boards, `shared` has 34,318 crossing pairs and not 34,341. `shared-all` keeps its 35,790 pairs, and each other router keeps its count.
- The same inputs at the floors 1, 0.5 and 0.25 give the same bytes on each of the 6 routers. Before the rule, 16 to 117 routes moved.
- The claim is only this: a tie of two path costs does not decide the route. A route can still move under a shift of the board. Under 5 shifts of 1e-12, 48 to 85 routes of `corners` move, as before.
- The work count of the corner search goes to 0.453 of its old value on `shared`, and to 1.050 on `shared-all`. This is a count, not a time.
