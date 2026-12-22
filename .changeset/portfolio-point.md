---
"@mark1russell7/highways": minor
---

The portfolio router is a point of `routeSpace`: the option `portfolio` of the new stage `combine`, with the params `rule` and `cap`.

- The version of the space is 2. Each config of version 1 keeps its id. A seeded sample of the space gives other configs, because the space has one more stage.
- `routeConfig` of the named point `portfolio` gives the routes of `portfolioStrategy`.
- `configOfMember("portfolio")` gives this point, and it gave a reason before. `MEMBER_MISFITS` has no row for it.
- MINOR before 1.0, because the result of `configOfMember("portfolio")` changes.
