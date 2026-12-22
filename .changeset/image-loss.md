---
"@mark1russell7/highways": patch
---

A new opt-in router `image` (RULE-027, RULE-029 and RULE-031), with its key `router/image`. It moves the free points of the routes of `shared` down the gradient of a loss of an image of the drawing. `imageLoss` gives the loss and its gradient, and `imageRoutes` moves the routes of any router. The output has no more crossings and no more breaks of a hard rule than its input. The default routes do not change.
