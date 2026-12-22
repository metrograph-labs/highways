# The true shapes of the nodes

The routers read each node as its box. A circle in a box leaves its four corners free, so a route goes around room that is empty.
The router `corners` has the option `trueShapes`. With it, a node with a `shape` is that shape in the obstacles and in the corner graph. The default is `false`, and then no route changes.
The first part of this page is about circles. [The second part](#polygons-holes-and-ellipses) is about polygons, holes and ellipses.

## The model

| Part | A box | A disc |
|---|---|---|
| The sight test | The segment stays out of the box, made larger by half the margin. | The distance from the center to the segment is the radius plus half the margin, or more. |
| The corners of the graph | 4 corners at the margin | 8 corners of the octagon around the disc at the margin. Each side of the octagon touches the larger disc. |
| The free regions of the join | The box | A box inside the disc, so two points with different labels do not see each other |
| The field `through` | The rule `no-pass-through` | The test `segmentThroughShape` of the contract, as in the measure `through` |

- The plugs stay on the sides of the box, so the two arms have the same ends. A plug on the disc is a later step.
- A circle that does not lie inside its box breaks the contract of `shape`, so the node stays a box.
- The hard rule `no-pass-through` of `checkProperties` reads the box. A route of `trueShapes` can cut a corner of a box, so that rule does not fit it. The measure `through` reads the disc.
- `routeSpace` leaves the option out, because each option of the space supports boxes only.

## The prediction

This list is from before the first measure. The boards are made-up packs of 144 circles with 198 edges, in rows with a shift of half a step, with 5 seeds.
In the loose pack, no two boxes touch. In the tight pack, the boxes of two rows overlap, but no two circles touch.

1. On the loose pack, the ink of `trueShapes` is 0.93 to 1.00 of the ink of the box routes. Confidence: medium.
2. On the loose pack, the mean detour goes down on each seed. Confidence: medium.
3. On the loose pack, the measure `through` is 0 for the two arms. Confidence: high.
4. On the tight pack, the box routes go through 10 circles or more on each seed, and `trueShapes` through 0. Confidence: medium.
5. The work of the corner graph is 1.5 to 3 times the work of the box graph. Confidence: medium.

## The read

The script `packages/core/scripts/true-shape.ts` writes the record [`true-shape/record.json`](true-shape/record.json). It routes each pack with `corners`, one time on the boxes and one time on the discs. Each ratio is the disc arm over the box arm.

| Pack | Seed | Routes that move | Ink ratio | Detour, boxes | Detour, discs | Crossings, boxes | Crossings, discs | `through`, boxes | `through`, discs | Corner work ratio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| loose | 1 | 149 | 1.002 | 1.124 | 1.071 | 452 | 543 | 0 | 0 | 1.29 |
| loose | 2 | 165 | 1.019 | 1.129 | 1.066 | 531 | 675 | 0 | 0 | 1.22 |
| loose | 3 | 161 | 0.979 | 1.135 | 1.074 | 489 | 581 | 0 | 0 | 1.23 |
| loose | 4 | 159 | 1.010 | 1.141 | 1.077 | 457 | 550 | 0 | 0 | 1.17 |
| loose | 5 | 159 | 1.009 | 1.119 | 1.062 | 512 | 629 | 0 | 0 | 1.25 |
| tight | 1 | 177 | 0.752 | 2.518 | 1.523 | 644 | 599 | 18 | 1 | 0.51 |
| tight | 2 | 177 | 0.759 | 2.162 | 1.593 | 684 | 643 | 15 | 1 | 0.89 |
| tight | 3 | 171 | 0.699 | 2.514 | 1.465 | 698 | 519 | 24 | 2 | 0.63 |
| tight | 4 | 174 | 0.706 | 2.285 | 1.501 | 755 | 604 | 33 | 1 | 0.85 |
| tight | 5 | 178 | 0.747 | 1.981 | 1.541 | 663 | 611 | 20 | 0 | 1.00 |

| Prediction | Result |
|---|---|
| 1. The ink on the loose pack | Missed. The ratio is 0.979 to 1.019, and it is above 1 on 4 of 5 seeds. |
| 2. The detour on the loose pack | Hit. The mean detour goes from 1.119 to 1.141 down to 1.062 to 1.077, on each seed. |
| 3. `through` on the loose pack | Hit. The two arms have 0. |
| 4. `through` on the tight pack | Half hit. The box routes go through a circle on 15 to 33 routes. The disc routes do so on 0 to 2 routes, not on 0. |
| 5. The work of the corner graph | Missed. It is 1.17 to 1.29 times on the loose pack, and 0.51 to 1.00 times on the tight pack. |

- Each route is shorter, but the ink does not fall. The ink counts a segment that several routes share one time. A disc has 8 corners and a box has 4, so fewer routes share a segment.
- For the same reason, the crossings on the loose pack go up by 19 % to 27 %. The count reads two routes on one line as no crossing.
- On the tight pack, the boxes close the gaps between the rows. The box routes go around the whole pack or through a box. The disc routes use the gaps, so the ink falls by 24 % to 30 %.
- The 5 disc routes that still go through a circle start at a plug on the side of a box. That plug lies in the next circle, or too near to it. A plug on the disc removes this case.

**Decision:** the box stays the default. On a loose pack, the discs buy shorter routes with more crossings. On a pack whose boxes overlap, use `trueShapes: true`.

## Polygons, holes and ellipses

The option `trueShapes` also reads a polygon, its holes, an ellipse, and a rectangle that is a part of the box. `outlines.ts` holds the geometry.

| Part | A polygon | An ellipse |
|---|---|---|
| The sight test | The distance from the segment to each side is half the margin or more, and the segment is not inside. The inside is the even-odd rule over all rings. | The same test on a polygon of 32 sides around the ellipse. It is at most 0.5 % larger than the ellipse. |
| The corners of the graph | Each corner that points out gives one point for each 90 degrees of its turn, or a part of them. A right corner gives the point of a box. | 8 corners, as for a disc |
| The free regions of the join | A box inside a convex shape. A shape with a notch or a hole gives no box, so the join does more sight tests and gives the same links. | A box inside the ellipse |
| The field `through` | A part longer than the tolerance is in the shape made smaller by the tolerance. | The same rule on the exact ellipse |

- A hole is free room. A route between two nodes in one hole stays in the hole.
- A shape out of its box, a shape with no area and a coordinate that is not finite keep the box.
- The measure `through` of the link faults reads the box of a polygon and of an ellipse, because `segmentThroughShape` of the contract does so. This count is an upper bound. The study counts with the exact shape.

### The prediction

This list is from before the first measure. The packs `diamonds` and `ellipses` have 144 slim shapes and 198 edges. The boxes of two rows overlap, but no two shapes touch.
The pack `loose` has the two shapes in turns, and no two boxes touch. The pack `rings` has 16 frames with a hole, and 5 boxes in each hole. Its edges stay in the holes.

1. On `diamonds` and `ellipses`, the box routes go through 10 shapes or more on each seed, and the shape routes through 0 to 2. Confidence: medium.
2. On these two packs, the mean detour goes down on each seed. Confidence: high.
3. On these two packs, the ink falls by 10 % or more. Confidence: medium.
4. On `rings`, the shape routes go through 0 shapes, with a mean detour of 1.2 or less. Confidence: high.
5. On `diamonds` and `ellipses`, the work of the corner graph is 1.5 times or less. Confidence: low.
6. On `loose`, the mean detour goes down on each seed, the ink ratio is 0.95 to 1.03, and the two arms go through 0 shapes. Confidence: medium.

### The read

The script `packages/core/scripts/outline.ts` writes the record [`true-shape/outlines.json`](true-shape/outlines.json). Each ratio is the shape arm over the box arm. The corner work of the box arm on `rings` is 0, so that ratio has no value.

| Pack | Seed | Edges | Routes moved | Ink ratio | Detour, box | Detour, shape | Crossings, box | Crossings, shape | Through, box | Through, shape | Corner work ratio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| loose | 1 | 198 | 147 | 0.992 | 1.108 | 1.054 | 467 | 473 | 0 | 0 | 1.11 |
| loose | 2 | 198 | 164 | 1.026 | 1.116 | 1.054 | 496 | 634 | 0 | 0 | 1.07 |
| loose | 3 | 198 | 155 | 0.991 | 1.115 | 1.057 | 471 | 558 | 0 | 0 | 1.06 |
| loose | 4 | 198 | 156 | 1.023 | 1.123 | 1.058 | 451 | 519 | 0 | 0 | 0.99 |
| loose | 5 | 198 | 157 | 1.026 | 1.108 | 1.052 | 490 | 605 | 0 | 0 | 1.07 |
| diamonds | 1 | 198 | 176 | 1.058 | 1.019 | 1.280 | 322 | 370 | 127 | 1 | 49.49 |
| diamonds | 2 | 198 | 175 | 1.069 | 1.009 | 1.241 | 436 | 477 | 150 | 0 | 87.85 |
| diamonds | 3 | 198 | 173 | 1.060 | 1.014 | 1.273 | 361 | 424 | 140 | 1 | 99.62 |
| diamonds | 4 | 198 | 174 | 1.063 | 1.013 | 1.298 | 366 | 380 | 139 | 1 | 70.55 |
| diamonds | 5 | 198 | 176 | 1.108 | 1.006 | 1.275 | 372 | 458 | 146 | 1 | 220.40 |
| ellipses | 1 | 198 | 181 | 0.964 | 1.016 | 1.525 | 353 | 505 | 127 | 0 | 52.70 |
| ellipses | 2 | 198 | 178 | 0.850 | 1.089 | 1.481 | 497 | 527 | 142 | 0 | 27.91 |
| ellipses | 3 | 198 | 177 | 0.923 | 1.018 | 1.473 | 386 | 491 | 140 | 0 | 77.88 |
| ellipses | 4 | 198 | 177 | 0.903 | 1.021 | 1.445 | 395 | 494 | 137 | 0 | 49.31 |
| ellipses | 5 | 198 | 179 | 1.036 | 1.052 | 1.561 | 405 | 641 | 143 | 0 | 122.59 |
| rings | 1 | 160 | 160 | 1.036 | 1.000 | 1.053 | 30 | 48 | 32 | 0 | - |
| rings | 2 | 160 | 160 | 1.034 | 1.000 | 1.053 | 22 | 48 | 32 | 0 | - |
| rings | 3 | 160 | 160 | 1.035 | 1.000 | 1.053 | 25 | 48 | 32 | 0 | - |
| rings | 4 | 160 | 160 | 1.036 | 1.000 | 1.054 | 28 | 48 | 32 | 0 | - |
| rings | 5 | 160 | 160 | 1.035 | 1.000 | 1.053 | 27 | 48 | 32 | 0 | - |

| Prediction | Result |
|---|---|
| 1. The routes through a shape on the two dense packs | Hit. The box routes go through a shape on 127 to 150 of 198 routes. The shape routes do so on 0 or 1 route. |
| 2. The detour on the two dense packs | Missed. It goes up from 1.01 to 1.09 to 1.24 to 1.56. |
| 3. The ink on the two dense packs | Missed. The ratio is 1.058 to 1.108 on `diamonds` and 0.850 to 1.036 on `ellipses`. |
| 4. The pack `rings` | Hit. The shape routes go through 0 shapes with a mean detour of 1.05. The box routes go through a box on 32 of 160 routes. |
| 5. The work of the corner graph on the two dense packs | Missed. It is 28 to 220 times the work of the boxes. |
| 6. The pack `loose` | Hit. The detour goes from 1.11 to 1.12 down to 1.05 to 1.06. The ink ratio is 0.992 to 1.026, and the two arms go through 0 shapes. |

- The misses 2, 3 and 5 have one cause. The boxes of a dense pack overlap, so the box graph has almost no free corner. The box routes give up: they are straight lines through the shapes, with a detour near 1 and almost no search.
- So a dense pack compares routes that keep out of the shapes with routes that do not. The detour of 1.24 to 1.56 is the price of the true gaps.
- The box routes on `rings` are straight lines too, because each end is inside the box of its frame.
- On `loose`, the crossings go up by 1 % to 28 %, as for the circles.

**Decision:** the box stays the default. Use `trueShapes: true` when the boxes overlap, or when a node is a frame with nodes in its hole.

## What is next

- A plug on the shape, with the normal of the shape at that point.
- The option for `trunks`, `shared` and `sections`. Their level links and lanes also read boxes.
- The two arms on a family with circles in a screen set, with the group measures.
