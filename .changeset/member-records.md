---
"@mark1russell7/highways": patch
---

The strategy catalog has a record for each member of the router `portfolio`, with the step `member`. A chooser of members no longer reads the router objects.

- The key of a record is `member/<name>`, for example `member/hw:cubu`. `portfolioMember(name)` gives the router.
- The text of a member with fixed settings names the strategy that it runs and the values that it sets.
- The records of the strategies with a key do not change.
