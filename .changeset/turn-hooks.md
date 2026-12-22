---
"@mark1russell7/highways": patch
---

The router `corners` has the option `turnHooks`. A route that leaves a free plug and comes back past the wall tries the other sides of the box, and the best way stays.

- On 84 boards, 25 of 6 307 routes have such a hook. With the option, 2 hooks stay, both at a plug that the graph fixes.
- The default is `false`, so each route keeps its bytes. A plug with a fixed side keeps its side, and the options `plug` and `plugGap` own their plugs.
- `routeSpace` has the option as a param of `corners`.
- PATCH before 1.0: a new optional option with the old behaviour as its default.
