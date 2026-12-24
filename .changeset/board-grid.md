---
"@mark1russell7/highways": patch
---

PATCH: a new export `withBoardGrid(router)`, with `boardOnGrid` and the step `BOARD_GRID`. No default changes.

The router reads the board on a grid of 2^-20 units. Then a shift of the whole board by approximately 1e-12 moves no route.
Without the grid, such a shift moves some routes, because the rounding of the places decides between two equal costs.
A board with whole numbers keeps its bytes. Use the function for a board whose places come from a calculation, for example from a layout engine.
