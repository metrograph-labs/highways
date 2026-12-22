# The true shapes of the nodes

The routers read each node as its box. A circle in a box leaves its four corners free, so a route goes around room that is empty.
The router `corners` has the option `trueShapes`. With it, a node with a circle as its `shape` is a disc in the obstacles and in the corner graph. The default is `false`, and then no route changes.

## The model

| Part | A box | A disc |
|---|---|---|
| The sight test | The segment stays out of the box, made larger by half the margin. | The distance from the center to the segment is the radius plus half the margin, or more. |
| The corners of the graph | 4 corners at the margin | 8 corners of the octagon around the disc at the margin. Each side of the octagon touches the larger disc. |
| The free regions of the join | The box | A box inside the disc, so two points with different labels do not see each other |
| The field `through` | The rule `no-pass-through` | The test `segmentThroughShape` of the contract, as in the measure `through` |

- The plugs stay on the sides of the box, so the two arms have the same ends. A plug on the disc is a later step.
- A circle that does not lie inside its box breaks the contract of `shape`, so the node stays a box. A polygon and an ellipse stay boxes too.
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

## What is next

- A plug on the disc, with the normal of the circle at that point.
- The option for `trunks`, `shared` and `sections`. Their level links and lanes also read boxes.
- The two arms on a family with circles in a screen set, with the group measures.
