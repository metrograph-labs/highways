---
"@mark1russell7/highways": minor
---

A new opt-in router and 3 new input families of the generator. No default changes.

- `bestResponseStrategy` searches each edge again against the ways of the other edges. An edge pays for its length, its turns and its crossings. The rounds stop when no edge moves, or at the option `rounds`. Against `corners`, the routes cross less, and they are a little longer.
- `TREEMAP`: a rectangle that thin cuts divide into boxes of many sizes.
- `MACRO_PINS`: blocks with a row of near pins on each side.
- `RANDOM_BLOCKS`: blocks in random cells of a grid, as the random maps of the path finding benchmarks.

The space `routeSpace` has the point `best-response`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves it out and gives the same configs as before.
