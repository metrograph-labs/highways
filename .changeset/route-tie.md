---
"@mark1russell7/highways": minor
---

The search of the corner graph has a tie rule, so default routes change. The public API does not change.

- Two path costs within 1e-9 tie. The route then does not depend on the search floor.
- Among the paths that tie, the walk takes the straightest corner. A near-tie of the straightness goes to the lowest index.
- `shared` with no key gives the routes of `corners`.
- On 93 boards, with 6,589 routes for each router, the rule moves 101 routes of `corners` (1.53%) and 528 routes of `shared-all` (8.01%).
- The same inputs at the floors 1, 0.5 and 0.25 give the same bytes on each of the 6 routers. Before the rule, 16 to 117 routes moved.
- The claim is only this: a tie of two path costs does not decide the route. A route can still move under a shift of the board. Under 5 shifts of 1e-12, 15 to 64 routes of `corners` move, and 316 to 570 routes of `sections`.
- The work count of the corner search rises by a ratio of 1.219 on `corners`, 1.277 on `sections` and 1.200 on `sections-site`. This is a count, not a time.
