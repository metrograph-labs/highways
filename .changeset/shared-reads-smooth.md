---
"@mark1russell7/highways": patch
---

The routers `shared`, `shared-all` and `shared-stretch` read their option `smooth`. Before, the option changed nothing. The own stretches of a route get round corners, and a shared stretch keeps its points. `WayFinder` gains `clearCurve` and `rounded`. No route changes with the option off, which is the default.
