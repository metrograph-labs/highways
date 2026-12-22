---
"@mark1russell7/highways": minor
---

`strategyCatalog` is each strategy as data, in the shared form of `@mark1russell7/layout-contract`. The package also holds it as `strategy-catalog.json`.

- The option types and functions (`listOptions`, `sweepOf` and the others) come from `layout-contract`, under the same names.
- An option without a default says why in `noDefault`.
- `checkOptions` stays here, because it refuses a text for an option of the type `strategy`.
- MINOR before 1.0, because the type parameters of some option types change. No route changes.
