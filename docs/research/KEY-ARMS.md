# The key of the edges

The routers `shared` and `trunks` group the edges by the key `data.collection` of each edge. This page tells what they do with no key, with a random key and with a key that has a meaning.
The boards are those of [`screen-v5`](../LAYOUT-RECORDS.md): the 150 boards of `screen-v3` under each value of the dimension `edgeKey`.

## The arms

| Arm | The key of an edge |
|---|---|
| `none` | The edge has no key. |
| `random` | The key is a random one of 4 names. The edges to one box have the same key. |
| `cluster` | The key is the cluster of the target box. |
| one key | The option `rule: "all"` gives each edge the same key. This rule does not read `data.collection`. |

Each arm compares the router with `corners`, which routes each edge alone and does not read the key. The verdict has the rule of the [results page](https://metrograph-labs.github.io/highways/results.html). It reads 15 families at the level 0.05.

## The result

The table has the shared ways over the 150 boards and the count of boards with a way. Each label has the mean gain over the families. A negative gain is a loss.

| Router | Key | Shared ways | Boards | R1 crossings | R4 turn | R5 detour | R11 plugs | B1 ink saved |
|---|---|---:|---:|---|---|---|---|---|
| `shared` | `none` | 0 | 0 | no verdict | no verdict | no verdict | no verdict | no verdict |
| `shared` | `random` | 5842 | 118 | better, +219 | worse, −0.202 | worse, −0.092 | no verdict | better, +0.170 |
| `shared` | `cluster` | 3305 | 116 | better, +111 | worse, −0.107 | worse, −0.056 | no verdict | better, +0.096 |
| `shared` | one key | 6213 | 123 | better, +323 | worse, −0.361 | worse, −0.154 | no verdict | better, +0.281 |
| `trunks` | `none` | 0 | 0 | no verdict | no verdict | no verdict | no verdict | no verdict |
| `trunks` | `random` | 2601 | 148 | worse, −33 | worse, −0.079 | worse, −0.211 | worse, −0.028 | better, +0.051 |
| `trunks` | `cluster` | 1499 | 142 | worse, −52 | worse, −0.055 | worse, −0.182 | worse, −0.027 | better, +0.033 |
| `trunks` | one key | 4986 | 150 | better, +11 | worse, −0.162 | worse, −0.270 | no verdict | better, +0.105 |

- **With no key, there is nothing to read.** Each router has 0 shared ways and no verdict on each measure. A verdict against the base `shared` is then a verdict against single routes.
- **A random key gives the larger gain.** With `random`, `shared` saves more ink and more crossings than with `cluster`, and it also bends more and goes farther. One key for all edges gives the largest change of all.
- **So the measures do not tell if a key has a meaning.** A board of `random` has 4.0 keys in the mean, and a board of `cluster` has 10.5. Two edges have the same key with a chance of 28 % and 17 %. The gain follows that chance.
- **Do not use a better label with a key as a reason for that key.**
- **The key changes a label of `trunks`.** It has more crossings than `corners` with `random` and `cluster`, and fewer with one key.
- **Two families have no way of `shared` in each arm:** `packed-grid` and `local-mesh`.

## What a verdict states

The header of each [verdict snapshot](verdicts/README.md) has the field `baseWays`: the shared ways of the base over the boards and on each family. The summary of a screen has the same statement. Thus a reader sees where a base has no way.

## How to read it again

In the root, start `node packages/core/scripts/key-arms.ts docs/research/key-split/arms.json`. It takes approximately 2 minutes and writes [the record](key-split/arms.json). The verdicts are the same on each computer. A test reads two families again.
