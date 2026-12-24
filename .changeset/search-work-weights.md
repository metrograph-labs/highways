---
"@mark1russell7/highways": patch
---

PATCH: the option `work` of the highway strategy `search` has new weights for its units. No default changes, and no route of a default changes.

- The lane order is faster, so a lane step has no weight now. A step of the score has the weight 7 in place of 13.
- One million units keep their time: approximately 1.9 ms to 3.2 ms on a CI runner.
- On a dense board, a budget measures more plans than before. For example, a budget of 1000 on 250 boxes measures 16 plans in place of 9.
