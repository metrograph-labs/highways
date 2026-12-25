---
"@mark1russell7/highways": patch
---

Fix: the option `turnHooks` of the router `corners` also tries the place straight in front of the other box.

Before, a turned plug of a long bar went near the middle of its wall, and the route went back along the bar. On the family `bus`, the turned routes are 24 % shorter than the routes with the hook. Before, they were a third longer. The option is off by default, so no route of the defaults changes.
