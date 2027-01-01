---
"@mark1russell7/highways": patch
---

The routers `energy` and `xpbd` are in `OPT_IN_STRATEGIES`, because two runs in CI gave their times. No default changes.

- `UNSCREENED_STRATEGIES` no longer holds them. `catalogOperators` and `CATALOG_OPERATORS` keep them.
- `ALL_STRATEGIES` holds them, so a page that reads this registry shows two more routers.
- `routeSpace` and `routeDrawSpace` have the same points as before, so a seeded sample gives the same configs.
- On `screen-v2`, `energy` takes 12.15 times the time of `shared`, and `xpbd` takes 4.98 times.
