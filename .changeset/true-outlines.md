---
"@mark1russell7/highways": patch
---

The option `trueShapes` also reads a polygon with its holes, an ellipse, and a rectangle that is a part of the box. A way goes around the shape, and a way between two nodes in a hole stays in the hole. `Obstacles` gets the method `outline`, and its method `touches` reads the shapes too. This version is a PATCH: before 1.0.0, a feature raises PATCH. No default route changes.
