## Screen of the step `group` on `screen-v1`

14 inputs, 2 strategies. Each cell of a measure is the median over the inputs.
The floor of an input is the counts of the hard rules of the built-in strategy with the fewest breaks on that input.
The columns `through` and `no graph` are absolute sums over the inputs, with no floor. `through` counts the breaks of `no-pass-through`. `no graph` counts the routes that went straight because the corner graph had no way.
The times come from 16 x AMD Ryzen 9 9950X 16-Core Processor (linux x64, Node.js v26.15.0), mode `process`, context `local`.

| strategy | new | runs | skipped | hard | over the floor | through | no graph | same twice | on the front of an input | ms | route.group.modularity ↑ | route.group.cut ↓ | route.group.tree-cost ↓ | route.group.stability ↑ |
|---|---|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| quadtree |  | 14 | 0 | 0 | 0 | 0 | 0 | yes | 14 | 0.034 | 0.292 | 0.439 | 0.535 | 1 |
| hub-springs | yes | 14 | 0 | 0 | 0 | 0 | 0 | yes | 14 | 0.761 | 0.292 | 0.439 | 0.535 | 1 |

Pareto front over the medians: quadtree, hub-springs.
Not on the front because of a break over the floor, no run or two different outputs: -.
Strategies with no run on any input: 0.

28 records in 1.3 s.
