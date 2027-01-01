# The idea catalog

This note joins the ideas of the five research notes into one catalog (IDEA0). BUILD-W builds and screens the ideas in the waves of this note.

## Summary

- The catalog has 273 records in five family files. 24 groups hold the same idea in two or three families, so the catalog has 248 distinct ideas.
- Each record has a stage. 267 records are at the stage `cataloged`. `HWY-031` and its rider are at `prototyped`.
- No idea leaves the catalog without a screen result.
- The three forms of the merge-angle law agree. The router `shared` follows a different model: a greedy Snell merge with a fixed charge.
- The build order has seven waves. Wave 1 holds 11 cheap ideas that need no new step. Wave 2 holds 17 ideas of the step `highway`.
- The ideas need 26 measures of MEAS0 that the screen did not have. MEAS3 adds them. The screen has 13 of them since MEAS3A, and 13 are left.

## The files

| File | What it holds |
|---|---|
| [`ideas/highway.json`](ideas/highway.json) | `HWY-001` to `HWY-060`, from [the highway note](HIGHWAYS.md) |
| [`ideas/wild.json`](ideas/wild.json) | `WILD-001` to `WILD-060`, from [the note of new ideas](IDEAS.md) |
| [`ideas/fields.json`](ideas/fields.json) | `EDA-001` to `EDA-051`, from [the note of other fields](FIELDS.md) |
| [`ideas/nature.json`](ideas/nature.json) | `NAT-001` to `NAT-049`, from [the note of nature](NATURE.md) |
| [`ideas/rules.json`](ideas/rules.json) | `RULE-001` to `RULE-053`, from [the note of rules](RULES.md) |
| [`ideas/schema.json`](ideas/schema.json) | The JSON Schema of a record |
| [`ideas/meas3.json`](ideas/meas3.json) | The measures that the ideas need and that the screen does not have (MEAS3) |
| [`ideas/index.json`](ideas/index.json) | All records sorted by id, and the counts. The script makes this file. |

### The fields of a record

- Each record has the fields of the five notes: `id`, `family`, `name`, `kind`, `sources`, `step`, `mechanism`, `math` and `cost`.
- It also has `params`, `wins`, `risks`, `placementDependent`, `screen`, `prototype`, `stage` and `related`.
- A WILD record also has `method`. A RULE record also has `rules`, `hardRules` and `zoom`.
- `guarantee` holds the proven quality of the method: `ratio` (to the optimum, 1 is the optimum), `bound` or `none`. Each idea that a strategy builds has it.
- `related` holds the near ideas of all families. `same` holds the other members of a duplicate group.
- `canonical` names the member of a group that BUILD-W builds. Only the other members have this field. They take the stage and the wave of the canonical.
- `dependsOn` holds the ideas that BUILD-W must build first. `wave` is the wave of the build order.
- `stage` is one of `cataloged`, `screened`, `prototyped`, `built`, `kept` and `dropped`.
- `barred` names the hard rule that an idea breaks, with the reason and the date. Such an idea gets no code and no screen.
- `result` holds the screen result: the ids of the screen records, the measures that decided and the date. A `dropped` record must have a `result` or the field `barred`.
  - `measures` gives each measure that decided as `{ base, new }`. A value is a number, or the numbers by board.
  - `run` links the CI run of the screen. `verdict` is `kept`, `dropped`, `screened` or `not-exercised`. `note` tells the reason.
  - `strict` gives the verdict again with the strict wave rule of WIN-RES: the date, the board count, the new verdict and the old verdict.
  - `activation` gives the verdict again with the activation rule of ACTIVATION. It holds the date, the run, the candidates, the exercised candidates, the new verdict and the old verdict. `oldStage` keeps the stage before the rule.

### How to change the catalog

1. Change the family file.
2. Start `pnpm ideas` from the root. The script checks the records and writes `index.json`.
3. Start the test `packages/core/src/bench/screen/ideas.test.ts`. CI starts it too.

The test checks five things:

- Each record agrees with the schema.
- Each id is unique.
- Each id in `related`, `same` and `dependsOn` exists.
- Each measure id in `wins`, `risks` and `screen` is in the `MEASURES` table of the screen or in MEAS3.
- The index is current.

It also checks the groups: one canonical in each group, and the same stage and wave for each member. An idea in `dependsOn` is not in a later wave.

## The counts

The counts are for 2026-10-27. `index.json` gives the current counts.

The screen of wave 1c split two pairs, because each idea of the pair got a different verdict. `HWY-039` (rip-up passes) is not the same idea as `EDA-029`. `WILD-022` (shortest first) is not the same idea as `NAT-024` (longest first). Thus the catalog has 250 distinct ideas. The tables below keep the first counts.

| Family | Records | Distinct ideas |
|---|---|---|
| `highway` | 60 | 56 |
| `wild` | 60 | 51 |
| `fields` | 51 | 46 |
| `nature` | 49 | 47 |
| `rules` | 53 | 48 |
| All | 273 | 248 |

The other counts are for the 248 distinct ideas.

| Kind | Ideas |
|---|---|
| `literature` | 89 |
| `ours` | 83 |
| `hybrid` | 76 |

| Step | Ideas |
|---|---|
| `highway` | 95 |
| `router` | 62 |
| `whole` | 29 |
| `levels` | 20 |
| `room` | 17 |
| `group` | 9 |
| `curve` | 8 |
| `plugs` | 8 |

| Stage | Records |
|---|---|
| `cataloged` | 267 |
| `prototyped` | 2 |
| `screened`, `built`, `kept` and `dropped` | 0 |

HWY-STEP ([#67](https://github.com/metrograph-labs/highways/pull/67)) added the strategy `corridors`, which is the build of `HWY-031`. BUILD-Q1 screened it. Refer to [Queue builds](#queue-builds).

## The duplicate groups

Each note was written without the others. Thus some ideas are in two or three notes. A group holds the records with the same mechanism. The first id is the canonical. The other records keep their text, because each note adds its own details.

| Canonical | Same idea | Wave | Why it is one idea |
|---|---|---|---|
| `EDA-029` | `HWY-038` | 1 | The cost `f^α` on shared links. |
| `WILD-002` | `NAT-031` | 1 | Even spacing of the plugs on a side. |
| `HWY-031` | `WILD-030` | 2 | Highways from the overlap of first routes. |
| `HWY-034` | `EDA-050` | 2 | Road classes from the use of the corner graph. |
| `HWY-015` | `WILD-005` | 2 | Edges that leave a box in the same direction share one stub. |
| `HWY-056` | `WILD-034` | 2 | The links of the far levels become the highways. |
| `EDA-046` | `HWY-037` | 2 | One tree to the target of a fan. |
| `EDA-033` | `WILD-032` | 2 | Highways from the demand between cells. |
| `NAT-022` | `WILD-037` | 2 | Near routes that come together, as a zipper. |
| `HWY-002` | `RULE-002` | 3 | Force bundling with a push from the boxes. |
| `RULE-028` | `HWY-006` | 3 | Density bundling with a mask of the boxes. |
| `HWY-005` | `NAT-005` | 3 | Walkers that make trails: a used cell costs less. |
| `HWY-017` | `EDA-035` | 3 | Spiral trees for a fan. |
| `HWY-036` | `EDA-015` | 3 | A rectilinear Steiner tree for a group. |
| `RULE-021` | `WILD-028` | 4 | Candidate routes and one joint choice. |
| `RULE-049` | `WILD-042` | 4 | A nudge to a right angle at each crossing. |
| `WILD-016` | `EDA-038` | 4 | Lanes that join into one line at far zoom. |
| `EDA-049` | `WILD-029` | 4 | Route each group alone, then join the parts. |
| `EDA-012` | `RULE-025` | 5 | Prices on shared resources, by dual ascent. |
| `RULE-032` | `EDA-001` | 5 | A wavefront on a grid. |
| `NAT-023` | `RULE-005` | 6 | A harmonic field that guides the routes. |
| `NAT-026` | `RULE-001` | 6 | Elastic bands. |
| `NAT-034` | `RULE-030` | 6 | The medial axis of the free space. |

### Near ideas

A near idea shares a part with an idea of another family, but it is not the same. Each near pair is in `related`, in both directions. The catalog has 257 links of `related` between families. These pairs need care:

- **Hysteresis.** `HWY-046`, `RULE-053` and `WILD-014` use one gate with two limits, for three different decisions. Each one gets its own screen.
- **Exact answers.** `RULE-013`, `WILD-055`, `EDA-026`, `EDA-043`, `HWY-040` and `WILD-054` all solve small boards exactly or give a bound. They share a solver, but each one asks a different question.
- **The cost `f^α`.** `EDA-029` sets the cost. `EDA-030`, `NAT-012` and `HWY-043` place the junctions for it. `NAT-035` bends the merges, `HWY-047` gives the break-even length and `NAT-013` adds loops.
- **The order of the routes.** `NAT-024` orders the routes. `WILD-053` makes the result free of the input order. `WILD-056` measures how much the order changes the result.
- **Lanes.** `EDA-004` gives each lane a track in a gap. `WILD-019` asks the room step for the space of these tracks.

## The merge-angle law

### Three forms of one law

Two edges with the flow 1 each join into a trunk with the flow 2. A link with the flow `f` costs `f^α` for each unit of length, with `0 ≤ α ≤ 1`.

| Note | Form | Angle |
|---|---|---|
| [HWY-R](HIGHWAYS.md) | `cos θ = 2^(α-1)` | `θ` is the angle of each branch to the trunk. |
| [EDA-R](FIELDS.md) | `cos θ = 2^(2α-1) - 1` | `θ` is the full angle between the two branches. |
| [NAT-R](NATURE.md) | `cos(θ/2) = 2^(α-1)` | `θ` is the full angle between the two branches. |

Let `φ` be the branch angle of HWY-R. Then `cos 2φ = 2 cos^2 φ - 1 = 2 · 2^(2α-2) - 1 = 2^(2α-1) - 1`. This is the form of EDA-R with `θ = 2φ`. The form of NAT-R is the form of HWY-R with `θ/2 = φ`. Thus the three forms agree.

| `α` | Branch angle | Full angle |
|---|---|---|
| 0 (Steiner tree) | 60° | 120° |
| 0.5 | 45° | 90° |
| 2/3 (Murray) | 37.5° | 74.9° |
| 0.75 | 32.8° | 65.5° |

For two flows `m1` and `m2`, EDA-R gives the general form `cos θ = ((m1 + m2)^(2α) - m1^(2α) - m2^(2α)) / (2 m1^α m2^α)`.

### The Snell merge, a different model

NAT-R also gives a Snell merge. One route joins a highway that is fixed. A unit of length on the highway costs `δ` against 1 off it. The route meets the highway at the angle `θ` to it, with `cos θ = δ`.

- `δ = 0.25` gives 75.5°, `δ = 0.5` gives 60° and `δ = 0.75` gives 41.4°.
- The Y law is a Snell merge with `δ = 2^(α-1)`. Each of the two edges pays this share of the trunk.

### The model of `shared` today

The router `shared` (`packages/core/src/routers/shared.ts`) follows the Snell model with a fixed charge, not the law `f^α`.

- The edges of a key go one by one, the longest first.
- A link that an earlier edge of the key uses costs `discount` times its length. The default `discount` is 0.5.
- Thus a link with `k` users costs `L (1 + (k - 1) δ)`. This is a fixed charge `(1 - δ) L` and a cost `δ L` for each user.
- The first route goes straight. A later route joins it at about `acos(0.5) = 60°`, if the corner graph has a link in that direction.
- For two users, `1 + δ = 2^α` gives `α ≈ 0.585`. For more users, the cost grows linearly, and the merges are not symmetric.

`EDA-029` (wave 1) puts the law `f^α` into `shared`, with `α` as a parameter. `NAT-035` (wave 1) bends each merge to the Snell angle. The measure `B6` (merge angle) decides both. Thus `B6` must be in the screen before wave 1.

## The build order

BUILD-W works through the waves in order. In a wave, the table gives the order. A rider (a member of a group that is not the canonical) goes with its canonical. Each idea gets a screen. A `dropped` record gets a `result`, so no idea leaves without a screen result.

The columns of the tables:

- **Wins** gives the measure ids that the idea makes better.
- **Size** gives the size of the prototype: S (small), M (medium) or L (large).
- The field `screen` of each record gives the full rule that keeps or drops the idea.

| Wave | Ideas | Records | Expected wins | Cost (S, M, L) | What it needs |
|---|---|---|---|---|---|
| 1 | 11 | 15 | `R5`, `B1`, `B2`, `R1`, `R4`, `R10` | 10, 1, 0 | `B2`, `B3` and `B6` in the screen |
| 2 | 17 | 24 | `B1`, `B2`, `B8`, `B3`, `Z10`, `B6` | 15, 2, 0 | The step `highway` (HWY-STEP, shipped) |
| 3 | 43 | 48 | `B1`, `B8`, `B2`, `B4`, `B7`, `R1` | 13, 27, 3 | The corridors and merge points of wave 2 |
| 4 | 50 | 54 | `B1`, `R1`, `R5`, `M1`, `Z10`, `M4` | 18, 30, 2 | The measures W1 to W7 |
| 5 | 41 | 43 | `R12`, `M4`, `R5`, `R6`, `R1`, `B5` | 15, 21, 5 | `R12`, `B5` and `M4` in the screen |
| 6 | 43 | 46 | `B1`, `R5`, `B2`, `B7`, `R4`, `B6` | 14, 26, 3 | A measure of loops (P2) |
| 7 | 43 | 43 | `R8`, `R12`, `R1`, `R3`, `R14`, `R2` | 14, 19, 10 | The repair step `RULE-046` of wave 1 |

### Wave 1: cheap ideas that need no new step

Each idea of wave 1 changes a step or a router that exists. It changes the plugs, the room, the routers `shared` and `trunks`, or the edge order. Each note ranks these ideas high.

- **Expected wins.** `R5`, `B1`, `B2`, `R1`, `R4` and `R10`.
- **The screen that decides.** The screen boards `small-clustered`, `case-dense-groups`, `case-many-groups` and `mid-fanout`, with 5 seeds. `EDA-029` and `NAT-017` keep a setting when it is better than `discount` 0.5 on `B1` and the `B3` q95. `NAT-035` and `EDA-030` keep when the `B6` max falls.
- **Cost.** 10 small prototypes and 1 medium prototype.
- **The rows in the benchmark.** Each kept idea of wave 1 has a row on four boards in a side table of `pnpm bench` ([`kept-ideas.ts`](../../packages/core/scripts/kept-ideas.ts)). The nightly run prints the table.

### Wave 2: the step `highway`

The ideas of wave 2 are strategies of the step `highway`. HWY-STEP made this step and the step `follow`. The corridor signatures (`HWY-031`) and the merge points (`HWY-050`) come first.

- **Expected wins.** `B1`, `B2`, `B8`, `B3`, `Z10` and `B6`.
- **The screen that decides.** Five boards: `case-dense-groups`, `case-hub-chain`, `case-many-groups`, `small-clustered` (5 seeds) and `mid-fanout` (1 seed). The baselines are `corners`, `shared` and `trunks`. An idea stays when it is better than `shared` on 3 of 5 boards.
  - A board is a win only when neither `B1` nor the `B3` q95 is `"worse"`, and one or both is `"better"`. `compareMeasure` gives these classes, and a change at most the minimum effect is a `"tie"`. A tie is not a win (WIN-RES, [the per-input classification](../PROMOTION.md#the-per-input-classification)).
- **Cost.** 15 small prototypes and 2 medium prototypes.

### Wave 3: the other highway ideas

Wave 3 holds the other ideas of the highway note. The ideas of tier 2 come first, then tier 3.

- **Expected wins.** `B1`, `B8`, `B2`, `B4`, `B7` and `R1`.
- **The screen that decides.** The five boards of wave 2, with the same baselines.
- **Cost.** 13 small, 27 medium and 3 large prototypes.

### The activation rule

A strategy that does not do its own move on any board was not tested. Its verdict tells nothing about the idea (ACTIVATION).

- A verdict counts only when a candidate of the idea is exercised on one decision board or more.
- A candidate is exercised when its own move count is above 0, or when its `outputHash` differs from the hash of its base.
- The decision boards are `small-clustered`, `dense-groups`, `hub-chain` and `many-groups` of `screen-v1`.
- Otherwise the verdict is `not-exercised`, with the reason when it is known. The idea goes back to the stage `prototyped` for a new build. It does not go to `dropped`.
- An output group holds the candidates with the same hash on each decision input. The group counts one time in the counts of a wave, and its verdict applies to each member.
- The field `result.activation` keeps the old verdict and the old stage.
- [The activation report](../LAYOUT-RECORDS.md#the-activation-report) tells how the screen gives the counts and the groups.

#### The silent strategies of waves 1 to 3

The screen of 2026-10-28 ([run 40628435755](https://github.com/metrograph-labs/highways/actions/runs/40628435755)) examined 289 strategies on 8 decision inputs. 17 strategies are silent. 15 of them go to a rebuild wave. The reasons come from the move counts and the code. A diagnostic run has not yet confirmed each reason.

| Strategies | Reason |
|---|---|
| `hw:power`, `w3e:power-near`, `w3e:power-saved1` | The finder makes 0 power edges on each decision input. Equal neighbour sets are rare, and the near match with Jaccard 0.8 is too strict. The scope `collection` fires. |
| `w3e:power+stretch` | The gate has no edge to cut, because its base `hw:power` is silent. |
| `hw:corridors+breakeven`, `hw:corridors+stretch`, `w2a:corridors+breakeven-a0`, `w2a:corridors+stretch-1.1`, `w2a:corridors+stretch-1.5`, `w2a:corridors+stretch+breakeven` | A corridor holds edges of one signature. Their routes stay in the stretch budget and break even, so the gate removes no edge. The same gates fire on `shared-ways`. |
| `hw:corridors+ids`, `w2a:shared-ways+ids` | The gate `ids` acts only between two edits, and the static screen has no edits. The edit screen of `HWY-054` shows the move on 4 of 4 boards, so its verdict stays. |
| `w3b:lanes-corridors` | The lanes change nothing on the plan of `corridors`. |
| `w2c:flow-field+stretch`, `w3f:consensus+stretch`, `w3f:link-communities+stretch`, `w3f:scale-space+stretch` | No edge of these finders is longer than 1.2 times its route alone, so the gate cuts no edge. |

The screen also found 16 output groups. Each group holds strategies with the same output on each decision input. For example, `hw:cubu` and `w3d:cubu-fft` are one group, and `hw:lanes`, `w3b:lanes-shared-ways` and `w3b:lanes-w16` are one group.

#### The causes of the silent strategies (REBUILD-SILENT)

For each of the 15 strategies, a small board shows the cause. The boards are in the set `moves-v1` ([`corpus/moves-v1`](../../corpus/moves-v1)), and `moves-set.test.ts` checks each board. The list of the run above is the latest list. 14 strategies are corpus gaps, and 1 strategy has a wrong trigger.

| Strategy | Class | Board | Cause |
|---|---|---|---|
| `hw:power` | Corpus gap | `equal-neighbours` | No two nodes of a decision input have the same neighbours. |
| `w3e:power-near` | Corpus gap | `near-neighbours` | No two nodes of a decision input have neighbours with a Jaccard value of 0.8 or more. |
| `w3e:power-saved1` | Corpus gap | `leaf-pair` | No two leaves of a decision input share their hub. |
| `w3e:power+stretch` | Corpus gap | `spread-modules` | Its base `hw:power` makes no power edge on a decision input, so the gate has no edge to cut. |
| `hw:corridors+stretch` | Corpus gap | `hidden-plug` | Each route on a decision input is in the budget. The worst ratio is 1.071. |
| `w2a:corridors+stretch-1.1` | Corpus gap | `hidden-plug` | The worst ratio of 1.071 is also in this budget. |
| `w2a:corridors+stretch-1.5` | Corpus gap | `hidden-plug` | The worst ratio of 1.071 is also in this budget. |
| `w3f:consensus+stretch` | Corpus gap | `hidden-plug` | The worst ratio on a decision input is 1.198. |
| `w3f:link-communities+stretch` | Corpus gap | `hidden-plug` | The worst ratio on a decision input is 1.185. |
| `w3f:scale-space+stretch` | Corpus gap | `hidden-plug` | The worst ratio on a decision input is 1.138. |
| `w2c:flow-field+stretch` | Corpus gap | `short-link` | The worst ratio on a decision input is 1.058. |
| `hw:corridors+breakeven` | Corpus gap | `small-saving` | Each highway on a decision input saves more than its detours. |
| `w2a:corridors+breakeven-a0` | Corpus gap | `small-saving` | Each highway on a decision input saves more than its detours. |
| `w2a:corridors+stretch+breakeven` | Corpus gap | `small-saving` | Its base is `hw:corridors+stretch`, so the gate must cut a route that the budget keeps. |
| `w3b:lanes-corridors` | Wrong trigger, fixed | `half-fits` | The split measured the old spine for the half that moves, so a spine too narrow for all the lanes passed. |

- A corpus gap does not change a strategy. Only the screen of a board with that case can give a verdict.
- 3 of 8 decision inputs have an overflow of `hw:corridors`. The option `measure: "all"` of `lanes` compares the old spine at the width of all its lanes. The input `screen-v1/dense-groups/s0` splits with this option, and its overflow goes from 1 to 0. On the other 2 inputs, the search finds no new spine.
- `w3b:lanes-corridors` is the only variant with this option. `hw:lanes`, `w3b:lanes-shared-ways` and `w3b:lanes-w16` keep the old rule, and the default output does not change.
- No strategy of the 15 is in the default set. This item changes no gate, limit or floor, and it does not change the rule that counts a firing.

#### The second screen of the silent strategies

The module `scripts/screens/silent.ts` screens the 15 strategies again, on the 8 boards of `moves-v1`. Each strategy is exercised on its own board, and no route breaks a hard rule. A test runs this screen, so a strategy cannot become silent again without a red test.

The table compares each strategy with its base on its own board. `B1` is the ink saved, `R5` is the median detour, and `R1` is the pair crossings.

| Strategy | Base | `B1` | `R5` | `R1` pairs | The move does |
|---|---|---|---|---|---|
| `hw:power` | `hw:none` | 0 to 0.868 | 1.000 to 1.038 | 9 to 9 | A trunk joins the equal neighbours. |
| `w3e:power-near` | `hw:none` | 0 to 0.932 | 1.000 to 1.102 | 100 to 100 | A trunk joins the near neighbours. |
| `w3e:power-saved1` | `hw:none` | 0 to 0.483 | 1.000 to 1.026 | 0 to 0 | A trunk joins two leaves. |
| `w3e:power+stretch` | `hw:power` | 0.831 to 0.004 | 1.171 to 1.001 | 9 to 9 | The gate removes the whole trunk. |
| `hw:corridors+stretch`, `w2a:corridors+stretch-1.1`, `w2a:corridors+stretch-1.5` | `hw:corridors` | 0.087 to 0.116 | 1.994 to 1.270 | 0 to 0 | The gate removes a detour that costs ink. |
| `w3f:consensus+stretch`, `w3f:link-communities+stretch`, `w3f:scale-space+stretch` | The finder | 0.090 to 0.116 | 1.956 to 1.270 | 0 to 0 | The gate removes a detour that costs ink. |
| `w2c:flow-field+stretch` | `hw:flow-field` | 0.551 to 0.667 | 1.174 to 1.138 | 2 to 0 | The gate removes the field line. |
| `hw:corridors+breakeven`, `w2a:corridors+breakeven-a0` | `hw:corridors` | 0.198 to 0.205 | 2.057 to 1.477 | 0 to 0 | The gate removes a highway that does not pay. |
| `w2a:corridors+stretch+breakeven` | `hw:corridors+stretch` | 0.198 to 0.205 | 2.057 to 1.477 | 0 to 0 | The gate removes a highway that does not pay. |
| `w3b:lanes-corridors` | `hw:corridors` | 0.324 to 0.257 | 1.068 to 1.068 | 4 to 10 | The split adds crossings and ink. |

- 10 gates remove a detour that also costs ink, so they are better than their base on `B1` and `R5` on their board.
- The gate of `w3e:power+stretch` is all or nothing. It removes a trunk that saves 83% of the ink to lower a median detour of 1.171.
- The split of `w3b:lanes-corridors` removes the overflow, but it adds 6 pair crossings on its board.
- `hw:power` and its variants lower only the painted crossings. The pair crossings stay equal, because each pair of routes still crosses.
- The 8 boards make 4 output groups. `w2c:flow-field+stretch` gives the routes of `corners` on each board, because its gate removes the only highway that its base makes.
- One board for each move shows that a move fires and what it does. It is not a verdict on the idea: that needs a set with many boards of this kind.

### Wave 4: the other new ideas (WILD)

Wave 4 holds the other ideas of the note of new ideas, in the build order of that note. It also holds `RULE-021`, `RULE-049` and `EDA-049`, because their riders are WILD ideas.

- **Expected wins.** `B1`, `R1`, `R5`, `M1`, `Z10` and `M4`.
- **The screen that decides.** The field `screen` of each record. The new measures `WILD-054` to `WILD-060` come first, because other screens use them.
- **Cost.** 18 small, 30 medium and 2 large prototypes.

### Wave 5: the other ideas from other fields (EDA)

Wave 5 holds the other ideas of the note of other fields, in the build order of that note. `EDA-019` comes before `EDA-008`, because `EDA-008` needs it. Wave 5 also holds `RULE-032`.

- **Expected wins.** `R12`, `M4`, `R5`, `R6`, `R1` and `B5`.
- **The screen that decides.** The table of screens in the note of other fields.
- **Cost.** 15 small, 21 medium and 5 large prototypes.

### Wave 6: the other ideas from nature (NAT)

Wave 6 holds the other ideas of the note of nature, in the build order of that note.

- **Expected wins.** `B1`, `R5`, `B2`, `B7`, `R4` and `B6`.
- **The screen that decides.** The field `screen` of each record. The note expects to drop `NAT-002`, `NAT-028`, `NAT-041` and `NAT-047`. They get a screen all the same.
- **Cost.** 14 small, 26 medium and 3 large prototypes.

### Wave 7: the other rule ideas (RULE)

Wave 7 holds the other ideas of the note of rules, in the build order of that note, then in the order of its ranking.

- **Expected wins.** `R8`, `R12`, `R1`, `R3`, `R14` and `R2`.
- **The screen that decides.** The field `screen` of each record. Each soft method uses the repair step `RULE-046` for the hard rules. Thus a screen counts 0 hard faults.
- **Cost.** 14 small, 19 medium and 10 large prototypes.

### The ideas of each wave

#### Wave 1 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | WILD-053 | Input in any order | `whole` | Z10, G9 | S |
| 2 | WILD-056 | Order fragility and the price of anarchy | `whole` | R1, R5, B1 | S |
| 3 | NAT-024 | Pioneer and follower order | `router` | B1, B2, R5 | S |
| 4 | WILD-001 | Free plugs on a side | `plugs` | R3, R4, R10 | M |
| 5 | WILD-002 (with NAT-031) | Plug justification | `plugs` | R11, R1, R10 | S |
| 6 | EDA-004 | Constrained left-edge tracks in each gap | `room` | M1, M4, R12 | S |
| 7 | RULE-046 | One repair step for the hard rules after any method | `router` | R9, Z2, Z3 | S |
| 8 | EDA-029 (with HWY-038) | Branched transport cost (Gilbert flow cost) | `highway` | B1, B2, B7 | S |
| 9 | EDA-030 | Gilbert split point for trunks | `highway` | B1, B6, R5 | S |
| 10 | NAT-035 | Snell merges | `highway` | B6, R4, C3, R5 | S |
| 11 | NAT-017 | Balancing-factor trees | `highway` | B1, B2, B3, R5 | S |

#### Wave 2 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | HWY-031 (with WILD-030) | Corridor signatures: overlap of the first routes | `highway` | B1, B2, B3, B8 | S |
| 2 | HWY-050 | Merge and split points where the routes meet and part | `highway` | B3, B6, R4 | S |
| 3 | HWY-047 | Break-even overlap law | `highway` | B1, B6, B3 | S |
| 4 | HWY-046 | Count threshold with hysteresis | `highway` | Z10, B8 | S |
| 5 | HWY-048 | Stretch budget for each edge (join test) | `highway` | B3, R5, R6, R7 | S |
| 6 | HWY-049 | Ambiguity guard | `highway` | B4 | S |
| 7 | HWY-026 | QuickBundles: one pass with a distance threshold | `highway` | B1, B2, Z10 | S |
| 8 | HWY-034 (with EDA-050) | Route betweenness on the corner graph (road classes) | `highway` | B1, B2, B8, Z10 | S |
| 9 | HWY-043 | Meeting points by Weiszfeld with a weighted trunk | `highway` | B1, B6 | S |
| 10 | HWY-054 | Stable highway ids across edits | `highway` | Z10 | S |
| 11 | HWY-015 (with WILD-005) | Stub bundling at both ends | `highway` | R11, B2, B4 | S |
| 12 | EDA-046 (with HWY-037) | Flow field for each target | `highway` | B1, B2, R1 | S |
| 13 | HWY-056 (with WILD-034) | Level links become highways | `highway` | Z9, B1, B8 | S |
| 14 | HWY-018 | Clustered edge routing with the WSPD | `highway` | B1, B2, B8, Z10 | M |
| 15 | HWY-045 | Candidate generation and selection | `highway` | B1, B3, B4 | M |
| 16 | NAT-022 (with WILD-037) | Axon zipper | `highway` | B1, B2, B7, R12 | S |
| 17 | EDA-033 (with WILD-032) | Consolidation by origin and destination cells | `highway` | B1, B2, B8, Z9 | S |

#### Wave 3 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | HWY-003 | Multilevel agglomerative edge bundling (MINGLE) | `highway` | B1, B2, B8, R1 | M |
| 2 | HWY-017 (with EDA-035) | Flow maps with spiral trees for a fan-out | `highway` | B1, B6, R4, B2 | M |
| 3 | HWY-052 | Highways for each zoom level that nest | `levels` | Z7, Z8, Z9, Z4 | M |
| 4 | HWY-040 | Fixed-charge network design, exact on small boards | `highway` | B1 | L |
| 5 | HWY-023 | End point clustering in 4D (flow clustering) | `highway` | B1, B2, B4 | S |
| 6 | HWY-025 | Segment clustering of the first routes (TRACLUS) | `highway` | B1, B2, B8, B9 | M |
| 7 | HWY-020 | Route-aware bundling on the corner graph | `highway` | B1, B2, R9 | S |
| 8 | HWY-005 (with NAT-005) | Winding Roads: grid routing with a reuse discount | `router` | B1, B2, B8 | S |
| 9 | HWY-016 | Ordered bundles with channel capacity (metro-line style) | `router` | M4, B5, R8 | S |
| 10 | HWY-051 | Width, lanes and capacity: split a highway that does not fit | `highway` | M4, R8, B9 | S |
| 11 | HWY-055 | Local growth by accretion and extension | `highway` | B1, B2, Z10 | S |
| 12 | HWY-012 | Edge-path bundling: ride along the routes of a graph path | `highway` | B4, B1 | M |
| 13 | HWY-019 | Attribute-driven bundling: soft keys | `highway` | B1, B2 | S |
| 14 | HWY-011 | Divided edge bundling: two-way highways with sides | `highway` | B5, B9, R1 | S |
| 15 | HWY-024 | Hough voting for corridors | `highway` | B1, R14, B2 | S |
| 16 | HWY-032 | Ridges of the line density in one pass | `highway` | B1, B7 | S |
| 17 | HWY-028 | HDBSCAN on edges with a compatibility distance | `highway` | B1, B4, B8 | M |
| 18 | HWY-042 | Hub arc location: choose q highways | `highway` | B1, B8, B3 | M |
| 19 | HWY-001 | Hierarchical edge bundling along the tree of sections | `highway` | B1, B2, B8, G8, Z9 | S |
| 20 | HWY-002 (with RULE-002) | Force-directed edge bundling (FDEB) with box repulsion | `highway` | B1, B7, B2 | M |
| 21 | HWY-004 | Geometry-based edge clustering with a control mesh | `highway` | B1, B7, R1 | M |
| 22 | RULE-028 (with HWY-006) | Density bundling with a mask of the free space | `highway` | B1, B2, B7 | S |
| 23 | HWY-007 | Fast density bundling: CUBu and FFTEB | `highway` | B1, B7 | S |
| 24 | HWY-008 | Moving least squares bundling (MLSEB) | `highway` | B1, B7, C3 | M |
| 25 | HWY-009 | Skeleton-based edge bundling (SBEB): the skeleton is the spine | `highway` | B1, B9, C3, B6 | M |
| 26 | HWY-010 | Image-based edge bundles: a highway as a shaded area | `highway` | B7, Z4 | M |
| 27 | HWY-013 | Confluent drawings: junctions as train tracks | `highway` | B1, B4, R1, B8 | M |
| 28 | HWY-014 | Edge compression: modules and power graphs | `highway` | B4, B1, R1 | M |
| 29 | HWY-021 | Spectral bundling by effective resistance | `highway` | B4, B1 | M |
| 30 | HWY-022 | Bundled crossings | `highway` | R1, R2, B5 | M |
| 31 | HWY-027 | Subtrajectory clustering by Fréchet distance | `highway` | B9, B1, B8 | L |
| 32 | HWY-029 | Spectral clustering of the compatibility graph | `highway` | B1, B8 | M |
| 33 | HWY-030 | Link communities on the line graph | `highway` | B4, G1 | M |
| 34 | HWY-033 | Territory aggregation of flows | `highway` | B1, B8, Z9 | M |
| 35 | HWY-035 | Consensus of clusterings | `highway` | Z10, B4 | M |
| 36 | HWY-036 (with EDA-015) | Obstacle-avoiding rectilinear Steiner tree for a group | `highway` | B1, R14, B2 | M |
| 37 | HWY-041 | Hub location (p-hub median) | `highway` | B1, B8, Z9 | M |
| 38 | HWY-044 | Negotiated attraction (PathFinder turned around) | `router` | B1, B8, M4 | M |
| 39 | HWY-053 | Scale space with persistence | `levels` | Z10, Z9, B8 | M |
| 40 | HWY-057 | Gap highways | `highway` | R14, M4, B1 | M |
| 41 | HWY-058 | Orthogonal streets by set cover | `highway` | R14, B1, R3 | M |
| 42 | HWY-059 | Local search over the highway set on the measures | `highway` | B1, B3, B4, B6 | M |
| 43 | HWY-060 | Interchanges: a network of highways | `highway` | B1, B8, Z9 | L |

#### Wave 4 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | WILD-039 | One global lane order | `highway` | B5, R1 | S |
| 2 | WILD-038 | Braid crossings at the best place | `highway` | B5, R2, B6 | M |
| 3 | WILD-023 | Tight edges first | `router` | R5, R6, R1 | S |
| 4 | WILD-019 | Squeeze lanes before opening | `room` | M1, M3 | S |
| 5 | WILD-017 | Water-filling room | `room` | M1, M4 | S |
| 6 | WILD-024 | Best-response routing game | `router` | R1, R2, R3 | M |
| 7 | WILD-054 | An ink floor from moats | `whole` | B1 | M |
| 8 | WILD-055 | Exact answers on small boards | `whole` | R1, R5 | L |
| 9 | WILD-045 | A portfolio for each board | `whole` | R1, R5, B1, C3 | M |
| 10 | WILD-050 | Incremental routing after a move | `whole` | Z10 | M |
| 11 | WILD-011 | Level ladder by line breaking | `levels` | Z5, Z4 | S |
| 12 | WILD-014 | Zoom hysteresis | `levels` | Z7, Z10 | S |
| 13 | WILD-004 | Side spill by capacity | `plugs` | R11, R12 | S |
| 14 | WILD-036 | Manifolds for a fan to a row | `highway` | B1, R3, R14, B7 | S |
| 15 | WILD-041 | Lane changes as voice leading | `curve` | B9, C2, C4 | S |
| 16 | WILD-057 | Tracing load | `whole` | R1, B4 | S |
| 17 | WILD-060 | Lane legibility at each zoom | `whole` | B9 | S |
| 18 | WILD-016 (with EDA-038) | Bundle level of detail | `levels` | B7, B1 | S |
| 19 | WILD-012 | Coarse links from fine routes | `levels` | Z9, Z10 | M |
| 20 | WILD-043 | Optical lane spacing at bends | `curve` | R12, B9 | S |
| 21 | WILD-044 | Curve for each edge by a small portfolio | `curve` | C3, C2, C7 | S |
| 22 | WILD-058 | Ink hot spots | `whole` | B7 | S |
| 23 | WILD-059 | Monotone share | `whole` | R7 | S |
| 24 | WILD-003 | Plug auction | `plugs` | R10, R11, R1, R3 | M |
| 25 | WILD-007 | Groups from routes | `group` | G2, Z9, B2 | M |
| 26 | WILD-008 | Line breaking on a space-filling curve | `group` | G2, G6, Z5, Z6 | M |
| 27 | WILD-010 | Incumbent bonus for stable groups | `group` | G9, Z7, Z8, Z10 | M |
| 28 | WILD-013 | Budgeted frontier expansion | `levels` | Z4, Z5, Z6 | M |
| 29 | WILD-025 | Angle-priced crossings | `router` | R2, R1 | M |
| 30 | WILD-026 | Queueing price of a gap | `router` | M4, R12, M1 | M |
| 31 | WILD-027 | Far view first, then refine | `router` | Z9, Z10 | M |
| 32 | WILD-031 | Approval corridors | `highway` | B1, B2, B3 | M |
| 33 | WILD-033 | Savings merge with a fair share | `highway` | B1, B3, R6 | M |
| 34 | WILD-035 | Streets along the cuts | `highway` | B1, B2, B7, R14 | M |
| 35 | WILD-040 | Flush lanes after an exit | `highway` | B9, C2, C3, B6 | M |
| 36 | WILD-046 | Learned choice of the strategy | `whole` | R1, R5, B1 | M |
| 37 | WILD-047 | Automatic tuning with successive halving | `whole` | R5, B1, M1 | M |
| 38 | WILD-049 | Room and routes to a fixed point | `whole` | M4, R9, R5 | M |
| 39 | WILD-006 | Eight-direction plugs | `plugs` | R10, R3, R4 | M |
| 40 | WILD-009 | A vote of the grouping rules | `group` | G9, G2, G4 | M |
| 41 | WILD-015 | Geomorph between levels | `levels` | Z9, Z7 | M |
| 42 | WILD-020 | Seam insertion | `room` | M1, M4 | M |
| 43 | WILD-021 | Gusset room | `room` | M1, M3 | M |
| 44 | WILD-048 | Tune on crops of the board | `whole` | R5, B1 | M |
| 45 | WILD-051 | Advice to the layout | `whole` | R5, R6, R3 | M |
| 46 | WILD-052 | An anytime pipeline | `whole` | Z10 | M |
| 47 | WILD-018 | Room and routes as a market | `room` | M1, M4, R5 | L |
| 48 | RULE-021 (with WILD-028) | Simulated annealing over candidate routes | `router` | R1, R12, B1, R5 | S |
| 49 | RULE-049 (with WILD-042) | Torque to a right angle at each crossing | `router` | R2 | S |
| 50 | EDA-049 (with WILD-029) | Hierarchical pathfinding on the tree of sections | `levels` | Z9, R7 | M |

#### Wave 5 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | EDA-043 | Exact tangent visibility graph | `router` | R5, R6 | S |
| 2 | EDA-022 | Ordered escape for plugs | `plugs` | R1, R11, B5, R10 | S |
| 3 | EDA-028 | Weber hubs | `router` | R5, R6, R7, Z9 | S |
| 4 | EDA-018 | RUDY demand map for room | `room` | M1, M4 | S |
| 5 | EDA-009 | Negotiated congestion (PathFinder) | `router` | M4, R12, B9, R9 | M |
| 6 | EDA-026 | Exact lane order by ILP (metro-line crossing minimization) | `highway` | B5, R1 | M |
| 7 | EDA-013 | Track assignment across gaps | `room` | B5, R1, R15 | M |
| 8 | EDA-032 | Concave then convex link cost | `highway` | B1, M4, R12 | M |
| 9 | EDA-021 | Fat-path bundle routing | `highway` | M4, R12, B9, R9 | M |
| 10 | EDA-010 | Rip-up and reroute | `router` | R7, R6, R1, B5 | S |
| 11 | EDA-051 | Room by congestion prices | `room` | M1, M4, R5 | M |
| 12 | EDA-040 | Active ranges for the levels | `levels` | Z7, Z8, Z4 | M |
| 13 | EDA-002 | Line probe router (Hightower, Mikami-Tabuchi) | `router` | R3, R14, R9 | S |
| 14 | EDA-003 | Hanan grid and orthogonal visibility graph router | `router` | R14, R3, R9, R12 | M |
| 15 | EDA-005 | Dogleg channel routing | `room` | M1, M4 | M |
| 16 | EDA-006 | Greedy channel router | `room` | M1, M4 | M |
| 17 | EDA-007 | Switchbox routing at gap junctions | `room` | B5, R1 | M |
| 18 | EDA-019 | Corner-stitched free tiles as the channel graph | `router` | R8, M4, R12 | M |
| 19 | EDA-008 | Global routing on the gap graph, then tracks, then points | `whole` | M4, R12, R9, M1 | L |
| 20 | EDA-011 | Multicommodity flow with randomized rounding | `router` | M4, R12 | L |
| 21 | EDA-012 (with RULE-025) | Lagrangian prices with a lower bound | `router` | M4, R12 | M |
| 22 | EDA-014 | Layer assignment as zoom levels | `levels` | Z4, Z9, Z5 | M |
| 23 | EDA-016 | River routing for merges and buses | `curve` | B5, R12, B9, B6 | M |
| 24 | EDA-017 | Stretch balance in a bundle (inverse length matching) | `highway` | B3, R6, R5 | S |
| 25 | EDA-020 | Topological routing, then rubber bands | `router` | R5, R6, R8, R12 | L |
| 26 | EDA-023 | Push and shove for edits | `router` | Z10, R12 | M |
| 27 | EDA-024 | Tangent arcs at any angle (TopoR style) | `curve` | C1, C5, R8, B9 | S |
| 28 | EDA-025 | Octilinear grid router | `router` | R3, R4, B1, R2 | M |
| 29 | EDA-027 | Route schematization (C-oriented paths) | `curve` | R3, R14, R4 | S |
| 30 | EDA-031 | Wardrop spreading by Frank-Wolfe | `router` | M4, R12, B9 | M |
| 31 | EDA-034 | Growth order for stable networks | `router` | Z10 | S |
| 32 | EDA-036 | Stroke selection across zoom | `levels` | Z4, Z5, Z9 | M |
| 33 | EDA-037 | Topology-safe simplification for each zoom | `levels` | R3, C3 | S |
| 34 | EDA-039 | Least-squares displacement for room | `room` | M3, M1, M5 | M |
| 35 | EDA-041 | Boundary leaders as plug stubs | `plugs` | R1, R11, R10 | S |
| 36 | EDA-042 | Count badges on bundles | `room` |  | S |
| 37 | EDA-044 | Any-angle search (Theta*, Anya, Polyanya) | `router` | R5, R6 | M |
| 38 | EDA-045 | Navigation mesh with clearance | `router` | R8, M4, R12 | L |
| 39 | EDA-047 | Conflict search over crossings | `router` | R12, R2, R9 | L |
| 40 | EDA-048 | Cooperative A* with lane reservations | `router` | M4, R12 | S |
| 41 | RULE-032 (with EDA-001) | Wavefront automaton with rule costs (Lee) | `router` | R3, R8, R14, B2 | S |

#### Wave 6 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | NAT-020 | Mycelial spanner backbone | `highway` | R5, R6, R7, Z3 | S |
| 2 | NAT-012 | Branched transport junctions | `highway` | B1, B6, B2, R4 | M |
| 3 | NAT-013 | Murray widths and angles | `levels` | B7, B6, M1 | S |
| 4 | NAT-001 | Physarum highways | `highway` | B1, B2, B7, R1 | M |
| 5 | NAT-026 (with RULE-001) | Elastic band curves | `curve` | C3, C4, R8, R4 | S |
| 6 | NAT-032 | Phyllotaxis plug slots | `plugs` | Z10, R11 | S |
| 7 | NAT-042 | Remodelling room | `room` | M4, M1, R5 | S |
| 8 | NAT-039 | Cell-sorting groups | `group` | G1, G2, G4, G7 | M |
| 9 | NAT-037 | Current corridors | `highway` | B1, B2, B4, R5 | M |
| 10 | NAT-009 | Two-way lanes | `highway` | B5, R1 | S |
| 11 | NAT-018 | Knee of the plant Pareto front | `highway` | B1, B3, R5 | S |
| 12 | NAT-003 | Loops from changing loads | `highway` | R6, R5, B3 | M |
| 13 | NAT-049 | Multiscale Physarum across levels | `levels` | Z9, Z10, Z7 | M |
| 14 | NAT-002 | Physarum agents on a field | `highway` | B1, B7, C3 | L |
| 15 | NAT-004 | Canalization feeder trees to hubs | `router` | B1, R1, B2 | M |
| 16 | NAT-006 | Desire-line room | `room` | R5, R6, R7, M4 | S |
| 17 | NAT-007 | Ant colony router | `router` | B1, B2 | M |
| 18 | NAT-008 | Expected ants | `router` | B1, B2, Z10 | M |
| 19 | NAT-010 | Termite hubs | `group` | R5, G8, B1 | M |
| 20 | NAT-011 | Optimal channel networks | `highway` | B1, B2, B6 | M |
| 21 | NAT-014 | Vascular tree by constrained construction | `highway` | B1, B6, B2 | M |
| 22 | NAT-015 | Space colonization trunks | `highway` | B1, B6, C3 | M |
| 23 | NAT-016 | Closed venation backbone for levels | `levels` | B1, R1, Z3, B7 | S |
| 24 | NAT-019 | Bronchial space-filling splits | `highway` | B1, B6, B8, R4 | S |
| 25 | NAT-021 | Tropism growth router | `router` | C3, C5, R4, R15, R10 | M |
| 26 | NAT-023 (with RULE-005) | Harmonic field router | `router` | C3, R4, R8, B1 | M |
| 27 | NAT-025 | Soap-film Steiner trees | `highway` | B1, B7 | M |
| 28 | NAT-027 | Crystal metric | `router` | R14, R3, R4 | M |
| 29 | NAT-028 | Lightning growth | `highway` | B1 | L |
| 30 | NAT-029 | Crack partition | `group` | G2, G8, G4, Z6 | M |
| 31 | NAT-030 | Erosion of a cost field | `highway` | B1, B7, B2 | M |
| 32 | NAT-033 | Foam groups | `group` | G6, G4, G7 | M |
| 33 | NAT-034 (with RULE-030) | Grassfire corridors | `highway` | R8, R12, B1, C7 | M |
| 34 | NAT-036 | Magnetic flow direction | `router` | R7, R4 | S |
| 35 | NAT-038 | Boids lanes | `highway` | B7, R12, B9 | M |
| 36 | NAT-040 | Reaction-diffusion hub spacing | `group` | Z5, G6, R5 | M |
| 37 | NAT-041 | Meinhardt nets | `highway` | B1, B7 | L |
| 38 | NAT-043 | Annealing of the discrete choices | `whole` | R1, B5, R11 | M |
| 39 | NAT-044 | Evolution of the options (NSGA-II) | `whole` | B1, B3, R5, M1 | M |
| 40 | NAT-045 | MAP-Elites atlas of settings | `whole` | B1, R5, C3 | M |
| 41 | NAT-046 | Particle swarm and CMA-ES tuning | `whole` | B1, R5 | S |
| 42 | NAT-047 | Firefly and bee searches | `whole` | B1, R5 | S |
| 43 | NAT-048 | Use-it-or-lose-it pruning | `highway` | B8, B4, R5 | S |

#### Wave 7 ideas

| Order | Id | Name | Step | Wins | Size |
|---|---|---|---|---|---|
| 1 | RULE-044 | Corner graph with rule prices, then rip-up and reroute | `router` | R1, R3, R12, B2 | S |
| 2 | RULE-022 | Position-based dynamics: one rule at a time (XPBD) | `router` | R8, R12, C5, R14 | S |
| 3 | RULE-009 | Separation constraints: the QP that nudges parallel segments | `router` | R12, R8, B9, R11 | S |
| 4 | RULE-050 | Topology first, then one convex program for the geometry | `router` | R12, R8, Z10, R5 | M |
| 5 | RULE-045 | Continuation anchor between the zoom levels | `levels` | Z10, Z9, Z7 | S |
| 6 | RULE-019 | Energy as a sum of rule terms, by gradient descent | `router` | R1, R2, R8, C3 | M |
| 7 | RULE-020 | Adam with a seeded sample of pairs | `router` | R1, R2, R8 | S |
| 8 | RULE-036 | A rule language that compiles to energy and constraints | `whole` | R1, R8, R12 | L |
| 9 | RULE-013 | Integer program for orthogonal routing: the exact reference | `router` | R1, R3, R4, R6 | L |
| 10 | RULE-027 | Differentiable raster loss | `whole` | R12, B7, R8, R9 | M |
| 11 | RULE-033 | Sandpile automaton for the capacity of gaps | `room` | R12, M4, R8 | S |
| 12 | RULE-006 | Distance field and fast marching: the geodesic router | `router` | R8, C7, R4, C3 | M |
| 13 | RULE-053 | A hysteresis gate for discrete choices | `levels` | Z10, Z8, Z9 | S |
| 14 | RULE-003 | Route-to-route repulsion with a cutoff | `router` | R12, R2, R8 | S |
| 15 | RULE-034 | Shape grammar: rewrite rules on parts of routes | `router` | R3, R7, R15, B2 | S |
| 16 | RULE-047 | Pull toward the lane slots of the highway skeleton | `highway` | B2, B1, B9 | S |
| 17 | RULE-052 | Rules that align and snap the legs | `router` | R14 | S |
| 18 | RULE-004 | Magnetic springs: a field that turns segments to a direction | `router` | R14, R10, C10 | S |
| 19 | RULE-007 | Elastic rod: curvature forces on the curve | `curve` | C3, C4, C5, C2 | S |
| 20 | RULE-048 | A curriculum that adds the rules one at a time | `whole` | R1, R2, R12 | S |
| 21 | RULE-011 | Moves that keep the topology (PrEd, ImPrEd) | `router` | R9, R1, Z8, R8 | M |
| 22 | RULE-012 | Cassowary: rules with strengths | `router` | R14, R12, R11, Z10 | M |
| 23 | RULE-017 | Layers of rules in priority order | `whole` | R1, R6 | M |
| 24 | RULE-023 | Barrier and continuous collision checks (IPC) | `router` | R9, R8, C7 | M |
| 25 | RULE-024 | Multigrid over the zoom levels | `levels` | Z9, Z10, Z7 | M |
| 26 | RULE-008 | Stress majorization of the bend points | `router` | R4, R8, R6, R5 | M |
| 27 | RULE-010 | Kamada-Kawai on the skeleton of the hubs | `highway` | B6, B3, R5, Z7 | M |
| 28 | RULE-026 | Motion planners: CHOMP and TrajOpt | `router` | C3, C4, R8 | M |
| 29 | RULE-029 | Clutter measure as a loss | `whole` | R2, R12, R5 | M |
| 30 | RULE-031 | One render loss summed over the zoom levels | `levels` | Z10, Z9, R12 | M |
| 31 | RULE-035 | L-system trees for a fan-out | `highway` | B6, H3, R11 | M |
| 32 | RULE-038 | Rule weights from preferences | `whole` | R1, R2, B1 | M |
| 33 | RULE-043 | Imitation of the exact solver | `router` | R1, R3, R6 | M |
| 34 | RULE-051 | Streamlines of a summed current | `highway` | B1, B2, R8 | M |
| 35 | RULE-014 | Minimum cost flow for the fewest bends | `router` | R3, R14 | L |
| 36 | RULE-015 | SAT and CP-SAT on a grid of cells | `router` | R9, R12, R1 | L |
| 37 | RULE-016 | Octilinear highways by a mixed integer program | `highway` | R14, B6, R3, M2 | L |
| 38 | RULE-037 | Answer set programs for the discrete choices | `highway` | B2, B4, B3 | L |
| 39 | RULE-018 | Wave function collapse with tiles of routes | `router` | R14, R3 | M |
| 40 | RULE-039 | A frozen critic network as a loss | `whole` | R2, R12 | L |
| 41 | RULE-040 | A graph network that gives a warm start | `router` | R1, R8 | L |
| 42 | RULE-041 | A neural time field (NTFields) | `router` | R8, C7 | L |
| 43 | RULE-042 | Reinforcement learning distilled into a fixed scorer | `router` | R1, B1 | L |

## The measures that the screen does not have (MEAS3)

The `MEASURES` table of the screen (`packages/core/src/bench/screen/measures.ts`) has 47 ids of MEAS0. The ideas use 13 more ids of [MEAS0](MEASURES.md). [`ideas/meas3.json`](ideas/meas3.json) lists them. When the screen adds an id, the id leaves `meas3.json`, and the test makes sure of it.

| Id | Measure | Ideas | First wave |
|---|---|---|---|
| `G5` | Overlaps | 7 | 3 |
| `M3` | Displacement | 8 | 4 |
| `G4` | Fill | 7 | 4 |
| `Z5` | Level ratio | 6 | 4 |
| `M2` | Order kept | 6 | 4 |
| `C4` | Curvature variation | 4 | 4 |
| `M5` | Distance distortion | 4 | 4 |
| `C11` | Curvature extrema | 1 | 4 |
| `H1` | Stress | 1 | 4 |
| `Z1` | Counts sum | 5 | 5 |
| `C8` | Deviation | 4 | 5 |
| `G7` | Silhouette | 2 | 6 |
| `H3` | Symmetry | 1 | 7 |

MEAS3A added `R12`, `M4`, `B7`, `M1`, `R14`, `B5`, `Z2`, `B8`, `Z9` and `B9`, ten ids of waves 1 to 3. `G5` of wave 3 and the ids of waves 4 to 7 are left.

The screen has `C11`, a second form of `M1` and `M4`, and each measure of the table below except `W2`. The exact forms are in [`MEASURES.md`](MEASURES.md).

The notes also propose new measures that MEAS0 does not have. The table gives their ids. `meas3.json` holds the ids that the screen does not have.

| Id | Measure | From |
|---|---|---|
| `W1` | Ink floor | `WILD-054` |
| `W2` | Exact gap | `WILD-055` |
| `W3` | Order fragility | `WILD-056` |
| `W4` | Tracing load | `WILD-057` |
| `W5` | Ink hot spots | `WILD-058` |
| `W6` | Monotone share | `WILD-059` |
| `W7` | Lane legibility | `WILD-060` |
| `P1` | Badge overlaps (`measureBadges`) | `EDA-042` |
| `P2` | Loops and fault tolerance | `NAT-003`, `NAT-020` |
| `P3` | Alignment: the count of distinct leg coordinates | `RULE-004`, `RULE-052` |
| `P4` | Highways that change between two levels: the growth of the wide links | `HWY-052`, `HWY-053` |

## The corpus `screen-v2` (CORPUS-SEEDS)

The screen set `screen-v1` has 14 boards in 6 families. `hub-chain` and `many-groups` have 1 seed, and the other families have 3. Thus a selector or a portfolio cannot hold out seeds of each family. `screen-v2` is a new corpus version with 10 seeds of each family. `screen-v1` does not change, so the records of the past stay comparable.

### The seeds

| Family | Seeds | Seed rule of the member `k` | Generator |
|---|---:|---|---|
| `tiny-uniform` | 10 | `1 + 1009 k` | `fixture` 1 |
| `small-clustered` | 10 | `2 + 1009 k` | `fixture` 1 |
| `dense-groups` | 10 | `3 + 1009 k` | `fixture` 1 |
| `hub-chain` | 10 | `3 + 1009 k` | `case.hub-chain` 1 |
| `many-groups` | 10 | `7 + 1009 k` | `case.many-groups` 1 |
| `packed-grid` | 10 | `11 + 1009 k` | `case.packed-grid` 1 |

- Each family keeps the seed rule of `screen-v1`. Thus the members 0 to 2 are the boards of `screen-v1`, and the member 0 of `hub-chain` and `many-groups` is their board.
- `hubChainBoard` and `manyGroupsBoard` take the option `seed`. The seed changes only the random links. The 3 rows of 32 cards and the 32 groups of 4 cards stay, so each board keeps its hard case.
- The default seed (3 and 7) gives the old board. Thus the generator versions stay at 1.
- The files are in [`corpus/screen-v2`](../../corpus/screen-v2). `pnpm screen:inputs --set screen-v2` writes them.

### The hashes

- The hash of an input includes its id and its set. Thus the test gives each member 0 to 2 of `screen-v2` the head of `screen-v1`. Then the 14 hashes are equal to the hashes of `screen-v1`.
- The corpus hash (`corpusHashOf` of `layout-contract` 0.2.9) of `screen-v1` is `e5fe56d1069d2a18`. The corpus hash of `screen-v2` is `35795acefa7148c3`.
- A test pins the shared value of the contract. The corpus `t` with the inputs `t/a/s1` to `t/a/s3` and the hashes `h1` to `h3` gives `85baebbf77017041`.
- The manifest declares 10 inputs of each family in `claims.declared`, with `minCount` 10. `checkDeclared` of the contract passes on it.

### The split

The split file is [`corpus/splits/screen-v2.35795acefa7148c3.json`](../../corpus/splits/screen-v2.35795acefa7148c3.json), of the form `corpus-split/1`. `checkSplit` of the contract passes on it.

- The split `default` has one fold. It holds out the members 7 to 9 of each family (18 inputs) and trains on the members 0 to 6 (42 inputs).
- The split `by-member` has 10 folds. The fold `k` holds out the member `k` of each family.
- The seeds of a split file are the seeds of the specs of the manifest. Thus a fold lists the generator seeds of its members.
- Each base seed is below 1009, so two different members do not share a seed.

The members 0 to 2 are the boards of `screen-v1`. The past verdicts and the portfolio sets saw them, so they stay in the training part. The members 7 to 9 are boards that no screen saw before. Thus the held-out part is free of the choices of the past.

### The numbers

The runs are the screen of `screen-v1` of the pull request ([40738632085](https://github.com/metrograph-labs/highways/actions/runs/40738632085)) and the screens of `screen-v2`. The step `router` started in [40738231081](https://github.com/metrograph-labs/highways/actions/runs/40738231081), and the step `highway` in [40738642229](https://github.com/metrograph-labs/highways/actions/runs/40738642229). Each run started one time on `ubuntu-latest`.

| Step | Records `screen-v1` | Time `screen-v1` | Records `screen-v2` | Time `screen-v2` | Time ratio |
|---|---:|---:|---:|---:|---:|
| `router` | 126 | 9.7 s | 540 | 36.5 s | 3.76 |
| `highway` | 784 | 158.2 s | 3360 | 644.9 s | 4.08 |

- The records of the members 0 to 2 of `screen-v2` are equal to the records of `screen-v1`. This is true for 126 of 126 records of the step `router` and 784 of 784 of the step `highway`.
- The step `router` keeps its verdicts. Its Pareto front gets `corners-smooth`, and no strategy leaves it. No router changes the sign of its B1 against `shared`.
- The step `highway` has no front on `screen-v2`. On `screen-v1`, `territories` is the only strategy without a break over the floor, so it is the front.
- On `packed-grid/s6`, `territories` has 88 pass-throughs, and `ridges` has 85. Thus `territories` goes from keep to drop.
- Each strategy of the step `highway` has a break over the floor on `screen-v2`. All of these breaks are pass-throughs on `packed-grid`, where the boxes touch.
- [PASS-GRID](#the-pass-throughs-of-packed-grid-pass-grid) gives the cause.

#### The mean B1 against `shared`

The mean B1 over the inputs gives each input the same weight. `screen-v1` has 1 seed of `hub-chain` and of `many-groups` in 14 inputs, and `screen-v2` has 10 of each in 60. Thus these two families have more weight on `screen-v2`. The table also gives the mean of the family means, which gives each family the same weight.

| Strategy of the step `highway` | B1 − B1 of `shared`, mean of the inputs, `screen-v1` | `screen-v2` | Mean of the family means, `screen-v1` | `screen-v2` |
|---|---:|---:|---:|---:|
| `corridors` | −0.036 | 0.021 | 0.032 | 0.021 |
| `wspd` | −0.009 | 0.060 | 0.068 | 0.060 |
| `spiral` | −0.010 | 0.008 | 0.005 | 0.008 |
| `fdeb` | −0.016 | 0.006 | −0.007 | 0.006 |
| `sbeb` | −0.017 | 0.018 | 0.012 | 0.018 |
| `areas` | −0.013 | 0.014 | 0.005 | 0.014 |
| `consensus` | −0.058 | −0.014 | 0.002 | −0.014 |

- On the mean of the inputs, 10 highway strategies change sign. These are the first 6 of the table and `corridors+breakeven`, `corridors+stretch`, `corridors+hysteresis` and `corridors+ids`.
- On the mean of the family means, only `fdeb` (to above `shared`) and `consensus` (to below `shared`) change sign.
- Thus most changes come from the weight of the families, not from the new seeds.
- The B1 of `corridors` on `hub-chain` goes from 0.467 (1 seed) to 0.387 ± 0.054 (10 seeds). The first board of `hub-chain` is a good board for the corridors.

#### The spread over the seeds of `shared`

| Family | B1 of `shared`, `screen-v1`: mean ± sd (seeds) | `screen-v2`: mean ± sd (seeds) | Ratio of the sd |
|---|---|---|---:|
| `tiny-uniform` | 0.017 ± 0.021 (3) | 0.018 ± 0.021 (10) | 1.00 |
| `small-clustered` | 0.231 ± 0.042 (3) | 0.225 ± 0.026 (10) | 0.62 |
| `dense-groups` | 0.305 ± 0.007 (3) | 0.323 ± 0.045 (10) | 6.43 |
| `hub-chain` | 0.078 (1) | 0.041 ± 0.019 (10) | no sd on 1 seed |
| `many-groups` | 0.083 (1) | 0.083 ± 0.024 (10) | no sd on 1 seed |
| `packed-grid` | 0 (3) | 0 (10) | no B1 |

- The 3 seeds of `dense-groups` show 1/6 of the spread of its 10 seeds.
- The B1 of `shared` on `hub-chain` is 0.078 on its first board, and 0.041 on the mean of 10 boards. Thus a choice on 1 seed of a case board is not safe.

#### The prediction

| Claim | Level | Result |
|---|---|---|
| 1. The members 0 to 2 give the input hashes of `screen-v1`. The digests and the records do not change. | high | Met: 14 of 14 hashes and 910 of 910 records. The digest tests pass. |
| 2. `checkDeclared`, `checkSplit` and the pinned hash pass with the contract 0.2.9. | high | Met. |
| 3. Seeded `hub-chain` and `many-groups` keep the board of the seed 0 without a new generator version. | 0.5 | Met. |
| 4. The router screen of `screen-v2` takes 4 times or less the time of `screen-v1`. | medium | Met: 3.76 times (36.5 s against 9.7 s). |
| 5. The verdict of 2 or more highway strategies changes sign. | 0.4 | Partly met. The front verdict changes for 1 strategy (`territories`). The sign of B1 against `shared` changes for 2 strategies on the family means. |
| 6. In 3 or more families, the spread of the main measure of `shared` over 10 seeds is 2 or more times its spread over 3 seeds. | 0.35 | Partly met: 1 of the 4 families with 3 seeds (`dense-groups`, 6.43). `hub-chain` and `many-groups` had 1 seed and no spread. |

This change sets no verdict and no portfolio set. SELECT can use the split `default`: it fits on the members 0 to 6 and gets its score on the members 7 to 9.

## The pass-throughs of `packed-grid` (PASS-GRID)

The step `highway` had no front on `screen-v2` and on `screen-v3`. This section gives the cause, on the records of run [41499056825](https://github.com/metrograph-labs/highways/actions/runs/41499056825) (`screen-v2`, commit `557e3ac`). The test `pass-grid.test.ts` gives the same counts on the seeds 6 and 8.

### The counts

The table gives the rule `no-pass-through` of the 78 strategies. The base routers are `corners`, `shared` and `trunks`. They have one count on each seed.

| Seed | Edges | Least count, and its strategy | Base routers | Strategies at the base count | Highest count, and its strategy |
|---|---:|---|---:|---:|---|
| `s0` | 132 | 93, `territories` | 94 | 75 | 103, `edge-paths` |
| `s1` | 130 | 92, the base routers | 92 | 76 | 100, `edge-paths` |
| `s2` | 132 | 94, the base routers | 94 | 75 | 101, `edge-paths` |
| `s3` | 133 | 92, `territories` | 93 | 75 | 97, `edge-paths` |
| `s4` | 132 | 89, `territories` | 92 | 73 | 101, `edge-paths` |
| `s5` | 131 | 82, `manifolds` | 83 | 75 | 88, `edge-paths` |
| `s6` | 128 | 85, `ridges` | 87 | 73 | 92, `edge-paths` |
| `s7` | 137 | 97, the base routers | 97 | 77 | 105, `edge-paths` |
| `s8` | 133 | 94, `territories` | 97 | 73 | 109, `edge-paths` |
| `s9` | 135 | 95, the base routers | 95 | 75 | 106, `edge-paths` |

The worst seeds are `s4` and `s8`, 3 over the least count, and `s6`, 2 over it.

### The cause

The cause has two parts. The high count comes from the way finder. The empty front comes from the floor. The plan and `follow` are not the cause. This item changes no code of the router or of the screen.

- The way finder: the boxes touch, so each corner in the board is in a box. The corner graph of `s8` has 92 points, and none is in the board.
- The first point of a way is 5 units from the plug along its normal. On this board, that point is in a neighbor box, so `CornerGraph.path` finds no way.
- Then `WayFinder.between` gives the straight line from plug to plug. On `s4`, `s6` and `s8`, each edge of `corners` has no way in the graph. On `s8`, each of the 133 routes has 2 points.
- For example, the edge `e1` of `s8` goes from `p0-2` to `p2-2`. Its route is (350, 90) to (350, 180), through `p1-2`.
- `follow` has the same fallback for its ramps, because it uses the same corner graph. Thus each plan gets the base count, with a small change.
- The floor: it is the least count of 78 strategies on each input. The least count moves between `territories`, `ridges` and `manifolds`. No strategy has it on each seed, so no strategy is at the floor.
- This count is not a true floor. A route along the seams keeps the rule, because the rule shrinks each box by 0.5 units. The test routes each edge of `s8` so, with 0 breaks.
- With the gaps of `makeRoom` open, `corners` also has 0 breaks on `s8`.

### The flaw of the floor

The floor of an input is the least count of the 78 strategies on that input. No strategy holds that least count on each seed, so no strategy is free of a break over the floor. A plan that saves one route on one seed also moves the floor of each other strategy.

This flaw is an argument for a floor from the base routers. The choice of the floor waits for data from the new set of the boards after `makeRoom`. This item does not change the floor.

### A replay of a floor from the base routers

The table is a replay on the records of the last screens, with a script. It makes no claim. No code of the screen has this floor.

| Run | Set | Commit | Front of the floor of today | Front of the replay | Strategies at the floor in the replay | Out of the front in the replay |
|---|---|---|---:|---:|---:|---|
| [41505308236](https://github.com/metrograph-labs/highways/actions/runs/41505308236) | `screen-v1` | `1c6fa5a` | 1 | 34 | 75 | `level-links`, `edge-paths`, `steiner` |
| [41499056825](https://github.com/metrograph-labs/highways/actions/runs/41499056825) | `screen-v2` | `557e3ac` | 0 | 28 | 74 | `level-links`, `edge-paths`, `steiner`, `territories` |
| [41508652642](https://github.com/metrograph-labs/highways/actions/runs/41508652642) | `screen-v3` | `1c6fa5a` | 0 | 34 | 74 | `level-links`, `edge-paths`, `steiner`, `territories` |

In the replay, `territories` is out of the front on `screen-v2` and `screen-v3`. It adds one pass-through, the edge `e34` of `s6`, although it has the lowest total.

### What stays open

On `packed-grid`, most routes of each strategy go through boxes. The next step is a screen set of the boards after `makeRoom`. Ways along the seams come later, as an opt-in strategy.

### Ways along the seams (PASS-SEAMS)

The opt-in router `seams` takes each box smaller by 1 and gives the corner graph the margin 1. Thus the corners of the graph are on the real corners, and two boxes that touch have a free line between them. An edge with a way in the plain corner graph keeps it. The other edges go from plug to plug along the sides of the boxes.

| Seed | Edges | Pass-throughs of `corners` | From a closed plug | Pass-throughs of `seams` | Other breaks of `seams` |
|---|---:|---:|---:|---:|---:|
| `s0` | 132 | 83 | 83 | 0 | 0 |
| `s1` | 130 | 77 | 77 | 0 | 0 |
| `s2` | 132 | 79 | 79 | 0 | 0 |
| `s3` | 133 | 72 | 72 | 0 | 0 |
| `s4` | 132 | 75 | 75 | 0 | 0 |
| `s5` | 131 | 73 | 73 | 0 | 0 |
| `s6` | 128 | 76 | 76 | 0 | 0 |
| `s7` | 137 | 85 | 85 | 0 | 0 |
| `s8` | 133 | 82 | 82 | 0 | 0 |
| `s9` | 135 | 81 | 81 | 0 | 0 |
| Sum | 1323 | 783 | 783 | 0 | 0 |

These counts are of core 0.24.1. The base `shared` has the count of `corners` on each board. The first screen, on version 0.20.0, had 924 pass-throughs and not 783.

### The cause of each pass-through

One cause gives all the 783 pass-throughs of `corners`: a closed plug.

- The first point of a way is 5 units out of the plug. When a different box covers it, the way finder tries one half, one quarter and one sixteenth of that distance.
- On these boards, the box next to the plug touches it. So each of the four points is in a box, at the two ends of each of the 1323 edges. The search has no start.
- The router then draws the straight line from plug to plug. That line goes through the boxes between the two ends.
- No pass-through comes from a way that the graph gave. No pass-through comes from two open plugs with no way between them.
- `seams` repairs this cause: its graph starts at the plug itself, on the side of the box. The rule `no-pass-through` and its tolerance do not change.
- A seam has no width. A way on it is on the sides of the two boxes, or at most 0.5 units inside one. The rule permits that depth.

The test `scripts/seam-verdict.test.ts` counts the routes and the causes again on each of the 10 boards. A count does not depend on the machine.

### The quality verdict on the boards with boxes that touch

The verdict has the 10 boards of `packed-grid` in `screen-v2`, for `seams` against `corners`. A gain above 0 is better for `seams`. The interval is the bootstrap of 95% over the boards, and p is the paired permutation test.

| Measure | `corners`, mean | `seams`, mean | Verdict | Gain (interval of 95%) | p |
|---|---:|---:|---|---:|---:|
| `route.through` | 78.3 | 0 | `better` | 78.3 (75.7 to 80.9) | 0.001953 |
| `route.crossings` | 219 | 183 | `better` | 35.9 (13.3 to 55) | 0.01953 |
| `route.crossings.pairs` | 221 | 220 | `no verdict` | 0.4 (-17.1 to 17.3) | 0.9727 |
| `route.turn.mean` | 0.136 | 0.848 | `worse` | -0.712 (-0.741 to -0.681) | 0.001953 |
| `route.detour.median` | 1 | 1.31 | `worse` | -0.31 (-0.33 to -0.293) | 0.001953 |
| `route.detour.q95` | 1.22 | 2.29 | `worse` | -1.08 (-1.33 to -0.794) | 0.001953 |
| `route.plug-spacing.min` | 0.124 | 0.113 | `no verdict` | -0.0109 (-0.0457 to 0.0109) | 1 |
| `route.bundle.ink-saved` | 0.00819 | 0.11 | `better` | 0.101 (0.0781 to 0.119) | 0.001953 |
| `route.ink` | 35870 | 36600 | `no verdict` | -732 (-1614 to 189) | 0.1602 |
| `route.bundle.ambiguity` | 0.0366 | 0.468 | `worse` | -0.431 (-0.471 to -0.386) | 0.001953 |
| `route.overlap.share` | 0.243 | 0.884 | `worse` | -0.641 (-0.713 to -0.573) | 0.001953 |
| `route.overlap.peak` | 4.6 | 8.6 | `worse` | -4 (-4.9 to -3) | 0.001953 |

- `seams` is better on the pass-throughs: 78 fewer on each board.
- The gain on R1 is not a gain on the pairs of routes that cross. Routes on one seam cross as one line, so R1 counts them one time.
- The price is a longer way: the median route is 1.31 times the shortest way, and `corners` has 1.
- The shared length (B11) is the main cost. A seam has no room for lanes, so routes on one seam lie on top of each other.

The record [`seam-share.jsonl`](bench/seam-share.jsonl), from `scripts/seam-share.ts`, gives the range of that cost over the 10 boards.

| Measure on the 10 boards | `corners` | `seams` |
|---|---:|---:|
| Share of the length on a line with two or more routes | 6.3% to 39.9% | 83.6% to 92.0% |
| Most routes on one piece of a line | 3 to 7 | 7 to 10 |
| Total length against `corners` | 1 | 1.02 to 1.23 |

The screen can flatter this router. The ink measure B1 gives credit for shared length, and `crossings` counts each crossing of two shared stretches one time. Thus the verdict of this router has the limits of B11 in `limits`.

- Each limit is a rise over `corners` on one input: 0.10 of the share, and 2 routes of the peak.
- The limit of the share breaks on 10 of 10 boards, and the limit of the peak on 8 of 10. The largest rise is 0.834 of the share and 6 routes of the peak.
- An absolute limit does not work. On `hub-chain`, `corners` has a share of 60% and a peak of 10. On that board `seams` gives the same routes.
- The limits apply only to a router with no lanes. The verdicts of the other strategies and the measure B1 do not change.

### The quality verdict over the families

The next table has the guards of the step `router` over all the families: 6 in `screen-v2` and 15 in `screen-v3`. The two sets have the same 10 boards of `packed-grid`.

| Set | Against | Guard | Verdict | Gain (interval of 95%) | p |
|---|---|---|---|---:|---:|
| `screen-v2` | `corners` | `route.crossings` | `better` | 5.98 (2.23 to 9.17) | 0.0198 |
| `screen-v2` | `corners` | `route.turn.mean` | `worse` | -0.119 (-0.123 to -0.113) | 0.002 |
| `screen-v2` | `corners` | `route.detour.q95` | `worse` | -0.179 (-0.222 to -0.134) | 0.002 |
| `screen-v2` | `corners` | `route.plug-spacing.min` | `no verdict` | -0.00183 (-0.00762 to 0.00183) | 1 |
| `screen-v2` | `corners` | `route.bundle.ink-saved` | `better` | 0.0169 (0.013 to 0.0198) | 0.002 |
| `screen-v2` | `shared` | `route.crossings` | `worse` | -242 (-269 to -218) | 0.00005 |
| `screen-v2` | `shared` | `route.turn.mean` | `no verdict` | -0.0254 (-0.0343 to -0.0159) | 0.5628 |
| `screen-v2` | `shared` | `route.detour.q95` | `no verdict` | -0.118 (-0.161 to -0.0723) | 0.0574 |
| `screen-v2` | `shared` | `route.plug-spacing.min` | `no verdict` | -0.00183 (-0.00762 to 0.00183) | 1 |
| `screen-v2` | `shared` | `route.bundle.ink-saved` | `worse` | -0.0578 (-0.0632 to -0.053) | 0.00055 |
| `screen-v3` | `corners` | `route.crossings` | `better` | 2.39 (0.913 to 3.65) | 0.01935 |
| `screen-v3` | `corners` | `route.turn.mean` | `worse` | -0.0475 (-0.0494 to -0.0454) | 0.00125 |
| `screen-v3` | `corners` | `route.detour.q95` | `worse` | -0.0717 (-0.0887 to -0.0529) | 0.00125 |
| `screen-v3` | `corners` | `route.plug-spacing.min` | `no verdict` | -0.00073 (-0.00305 to 0.00073) | 1 |
| `screen-v3` | `corners` | `route.bundle.ink-saved` | `better` | 0.00675 (0.00523 to 0.00788) | 0.00125 |
| `screen-v3` | `shared` | `route.crossings` | `worse` | -96.6 (-107 to -87.3) | 0.00005 |
| `screen-v3` | `shared` | `route.turn.mean` | `no verdict` | -0.0101 (-0.0137 to -0.00641) | 0.5629 |
| `screen-v3` | `shared` | `route.detour.q95` | `no verdict` | -0.0474 (-0.0644 to -0.0286) | 0.0569 |
| `screen-v3` | `shared` | `route.plug-spacing.min` | `no verdict` | -0.00073 (-0.00305 to 0.00073) | 1 |
| `screen-v3` | `shared` | `route.bundle.ink-saved` | `worse` | -0.0231 (-0.0252 to -0.0212) | 0.0006 |

- Against `corners`, only `packed-grid` is different. Each other family has equal measures, so this verdict reads one family.
- Against `shared`, the losses on R1 and B1 are the losses of `corners`. They come from the families with room between the boxes.

### The time verdict

- So `seams` stays opt-in, for a board with boxes that touch. No default uses it.
- The router is on `OPT_IN_STRATEGIES` with these numbers, so the compare page shows it.

The time comes from the nightly runs of the workflow `Bench`. Each night races `seams` and `shared` in turn on one computer, and a cell is the median of 3 times. The six nights are the runs [51936732681](https://github.com/metrograph-labs/highways/actions/runs/51936732681), [52098023855](https://github.com/metrograph-labs/highways/actions/runs/52098023855), [52297833752](https://github.com/metrograph-labs/highways/actions/runs/52297833752), [52515578738](https://github.com/metrograph-labs/highways/actions/runs/52515578738), [52740793513](https://github.com/metrograph-labs/highways/actions/runs/52740793513) and [52959856349](https://github.com/metrograph-labs/highways/actions/runs/52959856349), on three processors.

| Board | Boxes | Time against `shared` | Interval of 95% over 6 nights | Verdict |
|---|---:|---:|---:|---|
| `tiny-uniform` | 10 | 1.74 | 1.69 to 1.79 | `slower` |
| `small-clustered` | 100 | 1.15 | 1.11 to 1.19 | `slower` |
| `grid-400` | 400 | 0.75 | 0.74 to 0.77 | `faster` |

- Thus `seams` takes more time on a board of 10 or 100 boxes, and less time on a board of 400 boxes. One ratio for all boards does not exist.
- The unit of the interval is one night. With the first 2 nights, the t factor was 12.7, and the board of 100 boxes had no verdict. With 6 nights, the factor is 2.57.
- These three boards have no boxes that touch. The paired time on `packed-grid` waits for a run of the workflow `Screen`.
- These six nights timed a router that made its second corner graph on each board. Since 2027-01-01, the router makes it only at the first edge that needs it, and no edge of these three boards does. The routes do not change.
- The nights after this change give the new times. Give each one to `scripts/seam-verdict.ts` with `--night`, and drop the six old nights with `--since`.
- An older ratio of 0.67 came from drawn settings that were not paired. The page does not show it.
- The record is [`seam-verdict/record.json`](../../packages/core/scripts/data/seam-verdict/record.json), from `scripts/seam-verdict.ts`. Each option `--night` adds one night.

## The verdict over families of the screens (SCREEN-WEIGHT)

Step 1 (VERDICT, #139) made the family the unit of a verdict. This step gives the families to the manifests and scores the records of both screens again with `verdict` of `layout-contract` 0.2.11.

### The families of the manifests

- The claim `claims.declared` of `screen-v1` and of `screen-v2` has `familyBy: { "*": [] }`. The key of the family is the kind of the cell, with no other dimension.
- The cells of the screen sets have no `kind`. Also, `dense-groups` and `many-groups` have the same cell. Thus a key from the dimensions of the cell gives 5 families, not 6.
- `familyCell` of `bench/screen/set.ts` gives the cell of an input with its family as `kind`. `checkFamilies` gives this hook to `checkDeclared`. No cell and no input hash change.
- `screen-v2` declares `familyMin` 10. `screen-v1` declares `minCount` 3, and `hub-chain` and `many-groups` are in `thin`, with 1 input each.
- `checkDeclared` passes on both manifests. The corpus hashes do not change, because they read only the ids and the input hashes.

### The rescore

`node scripts/screen-verdict.ts <screen.jsonl> [--default shared] [--json <out.json>]` reads the records of one artifact of the workflow `Screen`. It compares each strategy of the step with `shared`, on each guard measure of the step in [the promotion rule](../PROMOTION.md#the-measures-of-each-step).

- The tie is the `minEffect` of the measure in `MEASURES`, and the level is 0.05.
- A guard with a quantile or a limit uses that measure of each input. For example, `R5` q0.95 uses `route.detour.q95`, and `B6` max uses `route.bundle.merge-angle.max`. `R1` uses `route.crossings`.
- The script also gives the old verdict: the sign of the mean of the inputs, with the same tie.
- It gives the breadth from `families`, so it works with the contract 0.2.11. With 0.2.12, it reads the field `breadth`.

The records of `screen-v1` are the runs of `main` at `9870eac`: [40716114094](https://github.com/metrograph-labs/highways/actions/runs/40716114094) (`router`) and [40716118524](https://github.com/metrograph-labs/highways/actions/runs/40716118524) (`highway`). `main` has no run of `screen-v2`. Thus its records are the runs of CORPUS-SEEDS: [40738231081](https://github.com/metrograph-labs/highways/actions/runs/40738231081) (`router`) and [40738642229](https://github.com/metrograph-labs/highways/actions/runs/40738642229) (`highway`).

### The labels

| Set | Step | Verdicts | `better` | `worse` | `depends on the mix` | `no verdict` |
|---|---|---:|---:|---:|---:|---:|
| `screen-v1` | `router` | 40 | 11 | 16 | 1 | 12 |
| `screen-v1` | `highway` | 212 | 60 | 58 | 20 | 74 |
| `screen-v2` | `router` | 40 | 13 | 17 | 0 | 10 |
| `screen-v2` | `highway` | 212 | 81 | 90 | 0 | 41 |

- A verdict is one strategy on one guard measure. The step `router` has 8 strategies and 5 guards. The step `highway` has 53 strategies and 4 guards.
- On `screen-v2`, each family has 10 inputs. Then the mean of the family means is equal to the mean of the inputs, so no verdict is `depends on the mix`.
- On `screen-v1`, the families have 1 or 3 inputs. Thus 21 verdicts are `depends on the mix`.
- The B1 of the step `highway` gets 22, 4, 10 and 17 on `screen-v1`, and 30, 8, 0 and 15 on `screen-v2`.

### From `screen-v1` to `screen-v2`

No verdict that is `better` or `worse` on both sets changes its side: 145 of 145 stay the same. The changes are between a verdict and no verdict.

- The step `router`: 4 of 40 verdicts change, for 4 strategies. `plugs` gets `worse` on `R5` q0.95, and `corners-smooth` gets `better`. `sections-tree` gets `better` on `R1`. The `R1` of `sections` goes from `depends on the mix` to `no verdict`.
- The step `highway`: 71 of 212 verdicts change, for 41 strategies. 20 go from `no verdict` to `better`, and 31 to `worse`. 18 go from `depends on the mix` to `no verdict`, 1 to `better` and 1 to `worse`.

The changes of B1 of the step `highway`:

| Change | Strategies |
|---|---|
| `depends on the mix` to `better` | `wspd` |
| `depends on the mix` to `no verdict` | `corridors`, `spiral`, `sbeb`, `areas`, `consensus`, `corridors+breakeven`, `corridors+stretch`, `corridors+hysteresis`, `corridors+ids` |
| `no verdict` to `better` | `select`, `flow-clusters`, `soft-keys`, `ridges`, `divided`, `mesh`, `p-hub` |
| `no verdict` to `worse` | `flow-field`, `od-cells`, `scale-space`, `corridors+ambiguity` |

The B1 of `wspd` on `screen-v2` is `better` with p 0.039. The family signs are 3 wins, 2 losses and 1 tie: `better on these families, worse on 2 of 6 (1 tie)`.

### The old verdict and the new label

The old verdict is the sign of the mean of the inputs. It is different from the new label when the new label is not its side, or when a tie gets a side.

| Set | Step | Different verdicts | Strategies |
|---|---|---:|---:|
| `screen-v1` | `router` | 6 of 40 | 5 |
| `screen-v1` | `highway` | 92 of 212 | 45 |
| `screen-v2` | `router` | 4 of 40 | 3 |
| `screen-v2` | `highway` | 38 of 212 | 26 |

- On `screen-v2`, each difference is an old `better` or `worse` that becomes `no verdict`. Then an interval touches 0, or the permutation p is 0.05 or more.
- On `screen-v2`, the strategies of the step `router` are `straight` (`R11` min), `trunks` (`R5` q0.95 and `R11` min) and `sections` (`R1`).
- On `screen-v2`, 15 of the 26 highway strategies lose a B1 verdict. These are `corridors`, `quickbundles`, `spiral`, `traclus`, `nested`, `hough`, `fdeb`, `sbeb`, `areas`, `confluent`, `consensus` and the 4 riders of `corridors` without `ambiguity`.
- On `screen-v1`, 20 of the 21 verdicts that are `depends on the mix` differ from the old verdict.

### The guard count

The guard is a test that refuses a promotion when a family loses beyond the tie. This step counts the cases. It does not add the guard.

- The promotion rule has promoted no option yet. `docs/PROMOTION.md` and the roadmap list no promotion, and no record of the catalog has the field `promotion`. Thus the guard count is 0 of 0.
- Take as a proxy each strategy with 1 or more `better` guards and no `worse` guard on `screen-v2`. These are `shared-ways`, `lanes` and `soft-keys`, all of the step `highway`. Only `soft-keys` has families against it: its B1 is `better`, but 3 of 6 families are against it.
- At SCREEN-WEIGHT, 40 of the 94 `better` verdicts of `screen-v2` have 1 or more families against them. Of the 201 `better` and `worse` verdicts, 93 have.

### The prediction

| Claim | Level | Result |
|---|---|---|
| 1. All the tests of `layout-contract` pass, and the new tests pass. | high | Met: 18 of 18 in `verdict.test.ts` on the branch of 0.2.12. CI starts the full suite. |
| 2. On `screen-v2`, B1 against `shared` of the step `highway`: 25% or fewer of the strategies get `better` or `worse`. | 0.5 | Not met: 38 of 53 (72%). |
| 3. Of the `better` and `worse` verdicts of `screen-v2`, 50% or more have 1 or more family losses. | 0.45 | Not met: 93 of 201 (46%). |
| 4. The guard count is 1 to 3 of the current promotions. | 0.4 | Not met: no promotion yet, so 0 of 0. The proxy gives 1 of 3. |
| 5. Of the verdicts that are `better` or `worse` on both sets, 80% or more get the same label. | 0.45 | Met: 145 of 145 (100%). |
| 6. `checkDeclared` of 0.2.11 passes on both manifests with the new `familyBy`, with no change of a cell. | medium | Partly met: it passes with no change of a cell, but only with the hook `familyCell`. The cells cannot give the 6 families. |

## The build queue

The queue puts each idea that is not built in the order of a score (IDEA-QUEUE). Up to 3 builds at a time take the ideas from the top. An idea leaves the catalog only after its build and its screen, with its record kept.

`pnpm queue` also prints the count of the open ideas (QUEUE-REFILL). An open idea is not built, not blocked and not a duplicate. Under one week of build slots, the line asks for a literature survey and a round of hybrids. One week has 36 slots: 3 builds at a time, 6 ideas in each build, and 2 rounds.

### The files and the commands

- [`queue.json`](queue.json) has one row for each record at the stage `cataloged` or `prototyped`, and one row for each taken idea that is built.
- [`queue-taken.json`](queue-taken.json) holds the taken ideas, with the numbers of the queue at the time of the take.
- `pnpm queue` writes `queue.json`. The script is `packages/core/scripts/queue.ts`. Do not change `queue.json` by hand.
- `pnpm queue --take <id> --by <item>` takes an idea. A second take with `--strategy <name>` sets the strategy that the build made.
- `pnpm queue --calibration` gives the table of the calibration below.
- The test `packages/core/src/bench/screen/queue.test.ts` fails when `queue.json` is old.

The header of `queue.json` has the formula version, the date and the commit. It also has the files that the script read, the runs of the snapshots, the counts and the back test. The list `enablers` comes after the header, then the rows.

### The fields of a row

- `id`, `name`, `step`, `kind` and `wins` come from the record.
- `gain`, `uncertainty`, `cost` and `score` come from the formula. `rank` is the rank by score on the joint list of the ideas and the enablers.
- `slot` tells if the step has strategies in `STEPS`.
- `canonical` is the id of the canonical idea of the group. A duplicate has no rank, and it takes the status of its canonical.
- `blockedBy` gives the reasons that block a build:
  - `step:<step>`: the step has no strategies.
  - `measure:<id>`: the screen does not have the measure.
  - `idea:<id>`: an idea of `dependsOn` is not built.
- `status` is `queued`, `building` or `built`.
  - A taken idea at the stage `cataloged` or `prototyped` is `building`.
  - An idea is `built` when a registered strategy builds it, or when its take is done and its stage moved.
- `strategy` names the strategy that builds the idea. `takenAt` and `predicted` hold the date and the numbers of the take. `measured` holds the measured gain.

### The formula `queue/1`

The score is `gain × uncertainty ÷ cost`. The rank sorts the scores from high to low, then the ids.

- **The gain** is 1, plus for each named win: 0.5 and the count of the open targets on that measure.
  - An open target is a `better` verdict of the newest set of snapshots with 1 or more families against it. The newest set is `screen-v2`. It had 40 open targets at the build, and it has 46 after [wave 3G](#wave-3g-build-w3g).
  - A target counts for each form of its measure. For example, the guard `B3 q0.95` counts for `B3`.
- **The uncertainty** is 1.0 for `ours`, 0.85 for `hybrid` and 0.7 for `literature`. It is 1.2 times larger when no near idea has a screen result.
- **The cost** is the size of the prototype: S 1, M 2 or L 4. The cost doubles when the cost text tells "CI only" or a slow run. It doubles again when the step has no strategies.

The draft of the formula had three gaps. The script closes them with these changes:

1. The near ideas of a record are its `related` and `same` ideas, and each record that names it in `related`. The draft did not tell the mechanism family.
2. The cost of an idea at the stage `prototyped` is half, because its code exists.
3. An idea that a registered strategy builds is `built`, and it gets no rank. `packages/core/scripts/strategy-ideas.ts` gives this map from each strategy to its ideas.

The map reads the idea ids in the text `describe` of each strategy. The list `EXTRA_LINKS` adds the links that `describe` does not give, each with its source. The site reads the same module.

### The queue on 2026-10-28

- The queue has 195 rows: 184 canonical ideas and 11 duplicates. 183 ideas have a rank.
- `HWY-031` and its rider `WILD-030` are `built`. The strategy `corridors` builds them (HWY-STEP, #67). Its stage stays `prototyped` until the screen of `HWY-031`.
- 77 of the 183 ranked ideas are blocked:
  - 51 by a step with no strategies: `whole` 27, `levels` 18 and `plugs` 6.
  - 21 by a measure that the screen does not have. For 17, the measure is the only block.
  - 17 by an idea of `dependsOn`.
- 94 of the 183 ranked ideas have no near idea with a screen result.

The top 10:

| Rank | Idea | Step | Score | Blocked by |
|---:|---|---|---:|---|
| 1 | `NAT-018` Knee of the plant Pareto front | `highway` | 20.825 | |
| 2 | `RULE-021` Simulated annealing over candidate routes | `router` | 18.7 | |
| 3 | `NAT-019` Bronchial space-filling splits | `highway` | 17.85 | |
| 4 | `EDA-017` Stretch balance in a bundle | `highway` | 13.175 | |
| 5 | `WILD-023` Tight edges first | `router` | 12.5 | |
| 6 | `RULE-044` Corner graph with rule prices, then rip-up and reroute | `router` | 12 | |
| 7 | `WILD-036` Manifolds for a fan to a row | `highway` | 12 | |
| 8 | `WILD-031` Approval corridors | `highway` | 11.75 | |
| 9 | `RULE-020` Adam with a seeded sample of pairs | `router` | 11.73 | `idea:RULE-019` |
| 10 | `RULE-047` Pull toward the lane slots of the highway skeleton | `highway` | 11.5 | |

The [results page](https://metrograph-labs.github.io/highways/results.html) shows the top 20 and the count of each status.

### Queue calibration

The calibration compares the predicted gain of each taken idea with its measured gain after its screen. The lead updates this section each month with `pnpm queue --calibration`.

- `predicted` is frozen at the take. A new formula does not change it.
- The measured gain uses the scale of the gain: 1, plus for each named win:
  - 0.5 when a guard of the win is `better` for the strategy in the newest set.
  - 1 for each open target of an other strategy on that measure that the strategy closes.
- The strategy closes a target when, on the guard of the target, it wins on each family against the target.
- The test checks that each taken idea that is built has `predicted` and `measured`.
- The rank correlation (Spearman) comes when 5 or more taken ideas are built.

On 2026-10-28, no taken idea is built. The back test applies the formula to the 55 ideas that a strategy builds and that have a screen result. These are from before the queue. Their rank correlation is 0.39.

After wave 3G, the back test has 60 ideas. The rank correlation stays 0.39, and the bootstrap interval of 95 % is 0.13 to 0.61.

At the build of the queue (#147), the back test had 50 ideas and 0.50. The map of #148 and the screens after it added 5 ideas. The predicted gain of the back test does not count the open targets of the strategy itself.

The bootstrap interval of 95 % of the back test is 0.11 to 0.62. With the 50 ideas of #147, it was 0.23 to 0.72. The script takes 2000 resamples of the pairs, with replacement and the fixed seed 1. The interval is the 2.5 and the 97.5 percentile. The header of `queue.json` holds it as `backtest`, and the results page shows it.

| Idea | Taken | Predicted gain | Predicted score | Measured gain |
|---|---|---:|---:|---:|

### The prediction

| Claim | Level | Result |
|---|---|---|
| 1. 7 or more of the draft top 10 stay in the final top 10. | 0.5 | Met: 9 of 10. Only `HWY-031` left, because `corridors` builds it. `RULE-020` came in at rank 9. |
| 2. 15% or more of the ranked ideas have a `blockedBy`. | 0.45 | Met: 77 of 183 (42%). |
| 3. The results page grows by 5 KB gzip or less. | high | Met by an estimate: the changed sources and the data grow by 1.8 KB gzip. The Pages build of CI gives the true size. |
| 4. No route output, digest or Xplat hash changes. | high | Met: the change adds scripts and tests only, and no file of `packages/core/src` outside the tests. |

### The enablers (`queue/2`)

An enabler is an item that removes a block of ideas (QUEUE-ENABLERS). It gets a score on the same list as the ideas. The formula `queue/2` is `queue/1` with the enablers on the list.

- The list `ENABLERS` of `packages/core/scripts/queue.ts` gives each enabler: its id, the blocks that it removes and its size.
- The score of an enabler is the sum of the scores of the ideas that it unblocks, divided by its cost. The cost is the size: S 1, M 2 or L 4.
- The enabler unblocks an idea when it removes each block of the idea. A block `idea:<id>` is removed when the enabler unblocks that idea. The script repeats this until no idea changes.
- An idea with the blocks of two enablers needs both. Neither enabler gets its score.
- The scores of the unblocked ideas are the scores of the list. They keep the double cost of a step with no strategies.
- The ideas and the enablers sort together by score, then by id. A rank is unique on the joint list.

The enablers at the build (QUEUE-ENABLERS, before STEP-SLOTS):

| Enabler | Removes | Size | Unblocks | Sum of the scores | Score | Rank |
|---|---|---|---:|---:|---:|---:|
| `STEP-SLOTS` | `step:` (the steps `whole`, `levels` and `plugs`) | L | 45 | 105.279 | 26.32 | 1 |
| `SCREEN-MEASURES` | `measure:` (11 measures) | L | 17 | 35.67 | 8.918 | 18 |

- `STEP-SLOTS` unblocked 45 of the 51 ideas with a step block. 6 of the 45 waited for an idea that `STEP-SLOTS` also unblocked.
- 4 ideas needed both enablers: `WILD-011`, `WILD-013`, `EDA-014` and `EDA-036`.

STEP-SLOTS (#154) is built. It added a slot for each of the steps `plugs`, `levels` and `whole`, so no block `step:` is left. It left the list `ENABLERS`. A built enabler leaves the list, because it removes no block.

- The blocked ideas went from 77 to 38: 21 by a measure and 17 by an idea.
- The ideas of the three steps lost the double cost of a step with no strategies. Their scores doubled.

The enabler on 2026-10-28, after STEP-SLOTS:

| Enabler | Removes | Size | Unblocks | Sum of the scores | Score | Rank |
|---|---|---|---:|---:|---:|---:|
| `SCREEN-MEASURES` | `measure:` (11 measures: `C4`, `C8`, `G4`, `G5`, `G7`, `H3`, `M2`, `M3`, `M5`, `Z1` and `Z5`) | L | 21 | 41.508 | 10.377 | 19 |

- `SCREEN-MEASURES` unblocks each of the 21 ideas with a measure block. For each one, the measure is the only block.
- `SCREEN-MEASURES` gets a low score because a missing measure has no open targets. Each win on it adds only 0.5 to the gain.

SCREEN-MEASURES is built. The screen has the 11 measures, so no block `measure:` is left. It left the list `ENABLERS`, so the list is empty.

- The blocked ideas went from 38 to 17. Each of the 17 waits for an other idea.
- Each of the 21 ideas is ranked and has no block. The ranks go from 50 (`RULE-035`) to 162 (`EDA-036`).
- The top 10 keeps the same ideas in the same sequence. Each rank below 25 goes up by 1, because the enabler left the list.
- The measure `M2` has two definitions in the records. `RULE-016` uses it for the order of the edges at a station of a highway. Five other records use the order of the boxes. The screen uses the order of the boxes, as `MEASURES.md` does.

The joint top 10 after STEP-SLOTS:

| Rank | Item | Step | Score | Blocked by |
|---:|---|---|---:|---|
| 1 | `NAT-016` Closed venation backbone for levels | `levels` | 21.42 | |
| 2 | `NAT-018` Knee of the plant Pareto front | `highway` | 20.825 | |
| 3 | `RULE-021` Simulated annealing over candidate routes | `router` | 18.7 | |
| 4 | `NAT-019` Bronchial space-filling splits | `highway` | 17.85 | |
| 5 | `RULE-048` A curriculum that adds the rules one at a time | `whole` | 13.8 | `idea:RULE-019` |
| 6 | `WILD-016` Bundle level of detail | `levels` | 13.2 | `idea:WILD-060` |
| 7 | `WILD-045` A portfolio for each board | `whole` | 13.2 | |
| 8 | `EDA-017` Stretch balance in a bundle | `highway` | 13.175 | |
| 9 | `WILD-023` Tight edges first | `router` | 12.5 | |
| 10 | `RULE-044` Corner graph with rule prices, then rip-up and reroute | `router` | 12 | |

### The prediction of QUEUE-ENABLERS

| Claim | Level | Result |
|---|---|---|
| 1. `STEP-SLOTS` gets rank 1, with a score of 2 or more times that of `NAT-018` (41.65 or more). | 0.45 | Not met: rank 1, but the score is 26.32 (1.26 times). |
| 2. `SCREEN-MEASURES` gets a rank from 2 to 10. | 0.4 | Not met: rank 18. |
| 3. 10 or fewer ranked ideas have a step block and a measure block. | 0.5 | Met: 4. |
| 4. The lower bound of the bootstrap interval of 95 % is above 0.2. | 0.5 | Met at the build: 0.23 over 50 ideas. After #148, the back test has 55 ideas, and the lower bound is 0.11. |
| 5. No route output, digest or Xplat hash changes. | high | Met: the change adds scripts, tests and site code only. |

## Queue builds

BUILD-QUEUE takes the ideas from the top of the queue (direction 10). Each build screens its idea alone and with the gate `stretch`, on `screen-v1` and `screen-v2`. The table gives the label against `shared` and the breadth (the families against, of 6) on each named win. The ratios are the median of the paired ratio candidate/`shared` on `screen-v2`.

| idea | strategy | B1 v1 | B1 v2 | B2 v1, v2 | B3 q0.95 v1, v2 | B8 runs v1, v2 | B1 ratio | B3 q95 ratio | time ratio v1, v2 | new hard-rule breaks | stage |
|---|---|---|---|---|---|---|---:|---:|---|---:|---|
| `HWY-031` (with `WILD-030`) | `corridors` | depends on the mix, 2 | no verdict, 3 | no verdict, 2 and 2 | better, 1 and 1 | no verdict 3, better 3 | 1.000 | 1.000 | 1.83, 1.92 | 0 | `screened` |

### BUILD-Q1: the corridor signatures (`HWY-031`)

- HWY-STEP ([#67](https://github.com/metrograph-labs/highways/pull/67)) built this idea as the strategy `corridors`. The strategy has its folder, its tests, a schema for each param of the record and a row in the benchmark. BUILD-Q1 adds no strategy. It adds the screen module `packages/core/scripts/screens/build-q1.ts` with the params of the record.
- The runs: [40764071893](https://github.com/metrograph-labs/highways/actions/runs/40764071893) (`screen-v1`) and [40764744994](https://github.com/metrograph-labs/highways/actions/runs/40764744994) (`screen-v2`).
- `corridors` saves more ink than `shared` on hub-chain and many-groups, where `shared` bundles almost nothing. It saves less on dense-groups and small-clustered (B1 0.118 against 0.323 on dense-groups of `screen-v2`). Thus B1 has no side.
- B3 q0.95 is `better` on both sets. Only many-groups is against it (1.017 against 1.000 on `screen-v2`).
- The gate `stretch` removes no member, so `corridors+stretch` has the same labels.
- No variant gives B1 a side. The near links within one lane (`near` 4) have the best B1 of the variants (stratified mean +0.034 on `screen-v2`, p 0.16). The signature with 128 hashes in 16 bands finds fewer pairs, and it is `worse` on B1.
- The idea is not `better` on B1, so it is not kept. No named win is `worse`, so it is not dropped. Its stage is `screened`.

## Wave 3G (BUILD-W3G)

Wave 3G builds six ideas: `steiner` (HWY-036), `attraction` (HWY-044), `gaps` (HWY-057), `streets` (HWY-058), `search` (HWY-059) and `interchanges` (HWY-060).
Each strategy is screened alone, with the gate `stretch`, and with one or two changes of its options. The verdict is the verdict over families of `scripts/screen-verdict.ts` against `shared`, on the named wins of the idea.

The records are the runs at `a32522f`:

- The step `highway`: [40764832307](https://github.com/metrograph-labs/highways/actions/runs/40764832307) on `screen-v1` and [40761862381](https://github.com/metrograph-labs/highways/actions/runs/40761862381) on `screen-v2`.
- The step `router`: [40766283584](https://github.com/metrograph-labs/highways/actions/runs/40766283584) on `screen-v1` and [40767715430](https://github.com/metrograph-labs/highways/actions/runs/40767715430) on `screen-v2`.

### The rule of the stage

- An idea is `kept` when each named win with a value is `better` on `screen-v2` with 0 families against it. It also has no `worse` named win on `screen-v1`, and 0 new hard-rule breaks.
- An idea is `dropped` when the screen shows that its own move gives no gain over its start.
- Each other idea stays `screened`.
- A new hard-rule break is a break on an input where `shared` has fewer breaks of the same rule.

### The results

A cell gives the label and the breadth: the families against, of 6, and the ties. The ratios are the paired ratios of the candidate over `shared` on `screen-v2`, as the median and the maximum. An input where `shared` has 0 gives no ratio. The time ratio is the median time over the median time of `shared` on `screen-v2`.

| Idea | Named wins on `screen-v1` | Named wins on `screen-v2` | B1 ratio | B3 q95 ratio | Time | New hard-rule breaks | Stage |
|---|---|---|---:|---:|---:|---|---|
| HWY-036 `steiner` | B1 `no verdict` 2 of 6, R14 `better` 2 of 6, B2 `better` 0 of 6 | B1 `better` 1 of 6, R14 `better` 1 of 6, B2 `better` 0 of 6 | 2.108 / 388.5 | 1.146 / 1.418 | 2.30 | 10 `no-pass-through` on 6 inputs of `packed-grid` (2 on `screen-v1`) | `screened` |
| HWY-057 `gaps` | R14 `better` 0 of 6 (1 tie), M4 `depends on the mix` 2 of 6, B1 `better` 0 of 6 (1 tie) | R14 `better` 0 of 6 (1 tie), M4 `no verdict` 2 of 6, B1 `better` 0 of 6 (1 tie) | 5.282 / 30.16 | 1.084 / 1.347 | 1.95 | 0 | `screened` |
| HWY-058 `streets` | R14 `better` 0 of 6 (1 tie), B1 `better` 0 of 6 (1 tie), R3 `worse` 1 of 6 | R14 `better` 0 of 6 (1 tie), B1 `better` 1 of 6 (1 tie), R3 `worse` 1 of 6 | 1.741 / 39.10 | 1.105 / 1.376 | 2.25 | 0 | `screened` |
| HWY-059 `search` | B1 `depends on the mix` 2 of 6, B3 q95 `better` 1 of 6, B4 `depends on the mix` 2 of 6, B6 `better` 0 of 6 | B1 `no verdict` 2 of 6, B3 q95 `better` 1 of 6, B4 `no verdict` 3 of 6, B6 `better` 1 of 6 | 1.000 / 19.72 | 1.000 / 1.028 | 19.4 | 0 | `dropped` |
| HWY-060 `interchanges` | B1 `better` 0 of 6 (1 tie), B8 runs `worse` 0 of 6 (1 tie) | B1 `better` 0 of 6 (1 tie), B8 runs `worse` 0 of 6 (1 tie) | 1.450 / 28.75 | 1.019 / 1.298 | 3.03 | 0 | `screened` |
| HWY-044 `attraction` | B1 `better` 0 of 6 (3 ties), B8 runs `worse` 0 of 6 (3 ties), M4 `no verdict` 1 of 6 | B1 `better` 0 of 6 (3 ties), B8 runs `worse` 0 of 6 (3 ties), M4 `no verdict` 0 of 6 | 1.000 / 3.460 | 1.000 / 1.033 | 2.76 | 0 | `screened` |

- `steiner` gives the most B1 of the wave, but it adds routes through boxes on `packed-grid`. With the gate `stretch`, the breaks go to 0, and B1 has no verdict with 4 of 6 families against.
- `gaps` raises M4 from 0 to 32.3 on `many-groups`. Thus its named win M4 fails. With `minSize: 2`, the labels stay the same.
- `streets` raises the bends (R3) by 24% to 49% on 4 of 5 families with bends.
- `search` starts at `corridors`. Against `corridors`, its median B1 ratio is 1.000, and 0.998 with 48 evaluations at 45 times the time of `shared`. Its `better` B3 q95 and B6 come from the start plan.
- `search` reads only the graph and the routes of its input. Its score does not read the records of a screen. The option `evaluations` (0 to 400, default 16) sets its budget.
- On both sets, `interchanges` gets B1 `better` with 0 families against. Its only loss is B8 runs. It gets a new screen after MEAS-FLAT corrects B8 runs.
- On both sets, `attraction` gets B1 and R1 `better` with 0 families against. The B1 gain is 0.003 on the mean of the families. B8 runs is `worse`, and R4, R5 and the B3 q95 are a little worse on `screen-v2`.
- The time of `attraction` is 2.63 times `shared` on `screen-v1`. Thus the workflow `Scale` timed it on the dense board of 1000 boxes and 4000 edges ([40769406706](https://github.com/metrograph-labs/highways/actions/runs/40769406706)). The warm median is 39.6 s on a Xeon 8573C. `shared` takes 20.9 s in [ROUTE-SCALE](SCALE.md), on an EPYC 9V74. The ratio is thus approximately 1.9.

### The prediction of wave 3G

| Claim | Level | Result |
|---|---|---|
| 1. At most 1 of the 6 ideas gets B1 `better` against `shared` on `screen-v2` with 0 families against it. | 0.6 | Not met: 3 of 6 (`gaps`, `interchanges` and `attraction`). |
| 2. HWY-059 gets B1 `better` on `screen-v2`. | 0.45 | Not met: `no verdict`, with 2 of 6 families against. |
| 3. HWY-044 takes 2 times or more the warm median time of `shared` on the router screen of `screen-v1`. | 0.5 | Met: 2.63 times. |
| 4. HWY-036 has a median B1 ratio over `shared` of 1.05 or more on `screen-v2`. | 0.35 | Met: 2.108. |
| 5. HWY-057 and HWY-058 add 0 new hard-rule breaks on both sets. | medium | Met: 0 on each input of both sets. |
| 6. The defaults do not change. The release is a PATCH. | high | Met: the digest tests pass at `a32522f`. The job `xplat` does not fail on a route that differs, so it adds nothing here. The router screen of `Scale` gives 126 of 126 equal records against `main`. |

### The queue after wave 3G

The six ideas of the wave are built, so they leave the queue. Their screens add open targets. `pnpm queue` gives these counts after the wave:

| Count | Before the wave | After the wave |
|---|---:|---:|
| rows | 193 | 186 |
| ranked ideas | 183 | 177 |
| duplicates | 10 | 9 |
| blocked ideas | 38 | 38 |
| open targets of `screen-v2` | 40 | 46 |
| ideas of the back test | 55 | 60 |

- The open targets add to the gain of each idea that names a win on their measure. Thus most scores go up.
- The top 10 keeps the same ideas. `WILD-023` goes from rank 9 to 8, and `EDA-017` goes from 8 to 9.
- The enabler `SCREEN-MEASURES` gets the score 10.546 (it was 10.377). It goes from rank 19 to 25, because the scores of other ideas go up more.

### The snapshots of the verdicts

The snapshots of [`verdicts/`](verdicts/README.md) hold the screens of this wave, with the registered strategies only. The variants of the wave and the opt-in router `attraction` are only in this section and in the idea records.
For the other strategies, each row is the same as in the snapshots of the BUILD-Q1 runs.

- After wave 3G, 46 of 103 `better` verdicts of `screen-v2` had 1 or more families against them. Of the `better` and `worse` verdicts, 102 of 220 had.
- The results page reads these counts. A new screen in a snapshot changes them.

### The measures with no value

- Z9 has no value for a plan of the step `highway`. The records have no `route.level.link-agreement`.
- Z2 is 0 on each record.
- B8 runs is 0 for `shared` on `hub-chain` and `many-groups` (MEAS-FLAT). Thus each strategy that makes a run there is `worse` on B8 runs.

## Wave 4A (BUILD-W4A)

Wave 4A builds the six ideas at the top of the queue. Each one is a strategy of its step:

| Idea | Strategy | Step | Named wins | Baseline |
|---|---|---|---|---|
| NAT-016 | `venation` | `levels` | B1, R1, Z3, B7 | `depths` |
| NAT-018 | `knee` | `highway` | B1, B3, R5 | `shared` |
| RULE-021 (with WILD-028) | `annealing` (opt-in) | `router` | R1, R12, B1, R5 | `shared` |
| NAT-019 | `bronchial` | `highway` | B1, B6, B8, R4 | `shared` |
| WILD-045 | `board-portfolio` | `whole` | R1, R5, B1, C3 | `pipeline` |
| WILD-023 | `tight` (opt-in) | `router` | R5, R6, R1 | `shared` |

Each strategy is screened alone and with one or two changes of its options. The modules are `scripts/screens/build-w4a*.ts`.
The verdict is the verdict over families of `scripts/screen-verdict.ts` against the baseline of the step, on the named wins of the idea.

### The design notes

- `venation` keeps the levels of `depths` and changes only their links. So B1, R1 and B7 are ties by construction, and Z3 is its only real win.
- `venation` has no Delaunay backbone. The Gabriel graph is a subgraph of the Delaunay graph, and the option `backbone` gives it.
- `bronchial` has no angles of Murray. Its splits cut the targets in two sectors by count, by weight or at the widest gap.
- `board-portfolio` reads no screen record and has no fit. It runs the first `settings` settings of `BOARD_PORTFOLIO_SETTINGS` on the board.
  A setting with a break of a hard rule does not count. The least sum of the rank shares of R1, R5 and B1 (inverted) wins.
- The whole step has no curves, so C3 has no value for `board-portfolio`.
- `annealing` and `tight` are opt-in, as `attraction` is. They get rows in the workflow `Scale`, not in the registry.

### The results

The records are these runs:

- The step `highway`: [40793754164](https://github.com/metrograph-labs/highways/actions/runs/40793754164) on `screen-v2` at `18906cd`, and [40795595664](https://github.com/metrograph-labs/highways/actions/runs/40795595664) on `screen-v1` at `3a99fa5`.
- The step `router`: [40795910435](https://github.com/metrograph-labs/highways/actions/runs/40795910435) on `screen-v2` and [40795913236](https://github.com/metrograph-labs/highways/actions/runs/40795913236) on `screen-v1`, at `3a99fa5`.
- The step `whole`: [40796356615](https://github.com/metrograph-labs/highways/actions/runs/40796356615) on `screen-v2` and [40796359270](https://github.com/metrograph-labs/highways/actions/runs/40796359270) on `screen-v1`, at `3a99fa5`.
- The step `levels`: [40797159867](https://github.com/metrograph-labs/highways/actions/runs/40797159867) on `screen-v2` and [40797162693](https://github.com/metrograph-labs/highways/actions/runs/40797162693) on `screen-v1`, at `577bb94`.

The rule of the stage is the rule of wave 3G. A cell gives the label and the breadth: the families against, of 6, and the ties.
The ratios are the paired ratios of the candidate over the baseline on `screen-v2`, as the median and the maximum. The time ratio is the median time over the median time of the baseline on `screen-v2`.

| Idea | Named wins on `screen-v1` | Named wins on `screen-v2` | B1 ratio | B3 q95 ratio | Time | New hard-rule breaks | Stage |
|---|---|---|---:|---:|---:|---|---|
| NAT-016 `venation` | B1, R1 and B7 `no verdict` 0 of 6 (6 ties), Z3 length `no verdict` 0 of 6 (1 tie), Z3 through `worse` 0 of 6 (3 ties) | B1, R1 and B7 `no verdict` 0 of 6 (6 ties), Z3 length `worse` 0 of 6 (1 tie), Z3 through `worse` 0 of 6 (3 ties) | 1.000 / 1.000 | 1.000 / 1.000 | 1.13 | 0 (61 `link-ends` before `577bb94`) | `dropped` |
| NAT-018 `knee` | B1 `no verdict` 3 of 6, B3 q95 `no verdict` 2 of 6, R5 q95 `no verdict` 1 of 6 | B1 `no verdict` 3 of 6 (1 tie), B3 q95 `no verdict` 2 of 6 (2 ties), R5 q95 `better` 1 of 6 (3 ties) | 1.000 / 12.75 | 1.000 / 1.467 | 3.44 | 0 | `screened` |
| RULE-021 `annealing` | R1 `no verdict` 3 of 6, R12 `no verdict` 1 of 6, B1 `worse` 1 of 6, R5 q95 `better` 1 of 6 | R1 `worse` 3 of 6 (1 tie), R12 `worse` 1 of 6, B1 `worse` 0 of 6 (2 ties), R5 q95 `better` 1 of 6 (3 ties) | 0.754 / 2.752 | 1.000 / 1.101 | 3.77 | 0 | `screened` |
| NAT-019 `bronchial` | B1 `no verdict` 3 of 6, B6 `worse` 0 of 6, B8 runs `no verdict` 3 of 6, R4 `worse` 0 of 6 | B1 `no verdict` 3 of 6 (1 tie), B6 `worse` 0 of 6 (1 tie), B8 runs `better` 3 of 6 (1 tie), R4 `worse` 0 of 6 (1 tie) | 1.048 / 12.70 | 1.006 / 1.562 | 2.41 | 0 | `screened` |
| WILD-045 `board-portfolio` | R1 `better` 0 of 6, R5 median `worse` 0 of 6, R5 q95 `worse` 0 of 6, B1 `better` 0 of 6 | R1 `better` 0 of 6 (1 tie), R5 median `worse` 0 of 6 (2 ties), R5 q95 `worse` 0 of 6 (1 tie), B1 `better` 0 of 6 (1 tie) | 5.589 / 76.43 | 1.248 / 1.923 | 5.43 | 0 | `screened` |
| WILD-023 `tight` | R5 q95 `no verdict` 0 of 6, R6 `no verdict` 0 of 6, R1 `no verdict` 2 of 6 | R5 q95 `better` 0 of 6 (4 ties), R6 `no verdict` 0 of 6 (3 ties), R1 `no verdict` 1 of 6 (3 ties) | 1.000 / 3.460 | 1.000 / 1.070 | 1.21 | 0 | `screened` |

- The first screens of `venation` at `3a99fa5` added 46 `link-ends` breaks on 10 inputs of `screen-v2`, and 15 on 3 inputs of `screen-v1`. Each one is on `packed-grid`.
- Items that touch give a backbone link with no length. That link then started inside its source box. The fix of `577bb94` keeps the first point, and a test pins it.
- `venation` changes the links of 55 of 60 inputs of `screen-v2`. The median ratio of the link length over `depths` is 1.053.
- With the Gabriel backbone, the ratio is 1.012, and Z3 length has no verdict with 2 of 6 families against. The links through items are `worse` for each variant.
- Thus the move of `venation` gives no gain over `depths`, and NAT-016 is `dropped`.
- With the rule `weights`, `knee` gets B1 `better` on `screen-v2`, with 2 of 6 families against.
- On `screen-v2`, R1 is `worse` for `knee` with 3 of 6 families against, and for `bronchial` with 2 of 6.
- The energy of `annealing` counts the crossings of the corner ways, but R1 of the routes does not go down. B1 goes down when a candidate leaves the links of other edges.
- With the crossing weight 0, each named win of `annealing` is a tie. With the budget 200, the time is 5.36 times `shared` on `screen-v2`, and 5.86 times on `screen-v1`.
- On `screen-v1`, the time of `annealing` is 3.41 times `shared`, and its median B1 ratio is 0.658.
- `tight` with the order loose first is `worse` on R1, R12 and B1.
- `board-portfolio` reads only the board. It runs the first `settings` (default 4) of the 12 settings of `BOARD_PORTFOLIO_SETTINGS`.
- It skips a setting above its `maxNodes`, and a setting with a break of a hard rule. The least weighted sum of the rank shares of R1, the R5 median and B1 (inverted) wins.
- A tie goes to the earlier setting. The option `settings` (1 to 12) sets the budget.
- With all 12 settings, the median B1 ratio of `board-portfolio` is 6.591. The time is 26.6 times `pipeline` on `screen-v2`.

### The prediction of wave 4A

| Claim | Level | Result |
|---|---|---|
| 1. At most 1 of the 6 ideas gets B1 `better` against the default of its step on `screen-v2` with 0 families against it. | 0.6 | Met: 1 of 6 (`board-portfolio`). |
| 2. RULE-021 takes 3 times or more the warm median time of `shared` on the router screen of `screen-v1`. | 0.5 | Met: 3.41 times. |
| 3. WILD-045 gets `better` on R1 or B1 on `screen-v2` with 0 families against. | 0.35 | Met: R1 and B1 are `better` with 0 of 6 against. |
| 4. NAT-016 changes Z3 by more than the tie on `screen-v2`. | 0.45 | Met: Z3 length is `worse`, with a median ratio of 1.053. The change is a loss. |
| 5. The 6 strategies add 0 new hard-rule breaks on both sets. | medium | Partly met: `venation` added 61 `link-ends` breaks before the fix of `577bb94`. After the fix, each strategy adds 0. |
| 6. The defaults do not change. The release is a PATCH. | high | Met: the digest tests pass on #168. The job `xplat` does not fail on a route that differs, so it adds nothing here. |

### The queue after wave 4A

The six ideas of the wave are built, so they leave the queue. `pnpm queue` gives these counts after the wave:

| Count | Before the wave | After the wave |
|---|---:|---:|
| rows | 186 | 186 |
| ranked ideas | 177 | 171 |
| duplicates | 9 | 9 |
| blocked ideas | 17 | 16 |
| open targets of `screen-v2` | 46 | 46 |
| ideas of the back test | 58 | 62 |

- The new top 3 is `RULE-048`, `WILD-016` and `EDA-017`.
- The rank correlation of the back test goes from 0.396 to 0.322.

### The snapshots of the verdicts

The snapshots hold the screens of this wave, with the registered strategies only. The variants are only in this section and in the idea records. The rows of the opt-in routers `annealing` and `tight` are in [`verdicts/opt-in/`](verdicts/README.md#the-opt-in-strategies), for the measured gain of the queue.
The steps `levels` and `whole` get their first snapshots. For the other strategies, each row is the same as before.

- Over all the `better` verdicts of `screen-v2`, 46 of 105 have 1 or more families against them. Over all the `better` and `worse` verdicts, 105 of 229 have.

### The measures with no value

- C3 has no value for the step `whole`, because it has no curves. Thus WILD-045 has no C3 verdict.
- B3 q95 is the only B3 measure of the screen. The named win B3 of NAT-018 uses it.

## Wave 4B (BUILD-W4B)

Wave 4B builds the next six ideas of the queue. Each one is a strategy of its step:

| Idea | Strategy | Step | Named wins | Baseline |
|---|---|---|---|---|
| RULE-048 | `curriculum` | `whole` | R1, R2, R12 | `pipeline` |
| WILD-016 (with EDA-038) | `detail` | `levels` | B7, B1 (EDA-038: Z4, B7, R12) | `depths` |
| EDA-017 | `balance` | `highway` | B3, R6, R5 | `shared` |
| RULE-044 | `reroute` (opt-in) | `router` | R1, R3, R12, B2 | `shared` |
| WILD-036 | `manifolds` | `highway` | B1, R3, R14, B7 | `shared` |
| EDA-041 | `leaders` | `plugs` | R1, R11, R10 | `facing` |

The screen examines each strategy alone and with two or three changes of its options. The modules are `scripts/screens/build-w4b*.ts`.
The verdict is the verdict over families of `scripts/screen-verdict.ts` against the baseline of the step, on the named wins of the idea.
The screen examines each step on `screen-v1`, `screen-v2` and `screen-v3`. The set `screen-v3` has 15 families, so its sign test passes at 12 of 15.

### The design notes

- `curriculum` has no energy solver, because RULE-019 is not built. A pool of the routes of `corners`, `shared` and `trunks` takes its place.
  - The first answer is the routes of `corners`. Each stage adds one rule: R1, then R12, then R2.
  - In a stage, an edge takes a route of the pool that lowers the new rule. The earlier rules do not get worse, and the detour stays under the cap `detour`.
  - A route with a break of a hard rule is not in the pool.
- `detail` keeps the levels and the routes of `depths`. It changes only the level links, so B7, B1, R12 and Z4 are ties by construction.
  - At the scale where a level first shows, two parallel legs nearer than `pxMin` pixels move onto one stroke.
  - `detailWidth` gives the width of a stroke from its count, for a renderer. The screen has no measure of the strokes of a level.
- `balance` follows the plan of `shared-ways`. A price for each edge grows while its stretch is above `tau`, and the price cuts the ride at its exit.
- `reroute` puts a refine hook on `shared`. The price of a link grows in a narrow channel and with edges of other keys. It falls with edges of the same key.
  - Each round routes again the share `q` of the edges with the largest prices. A new way stays only when its price is lower.
- `manifolds` finds the fans from one node to 3 or more nodes in a band on one axis. It puts the header in the gap before the row, at a third of the gap.
- `leaders` uses the walls of `spread`. With `po`, the order of the plugs on a wall is the order of the far ends along the wall.
  - With `s`, the plugs are the plugs of `spread`. With `opo`, the plugs go at even places on the wall.
- `reroute` is opt-in. It gets rows in the workflow `Scale`, not in the registry.

### The results

The records are these runs, at `2a5caed`:

- The step `highway`: [40802879108](https://github.com/metrograph-labs/highways/actions/runs/40802879108) on `screen-v2` and [40802881978](https://github.com/metrograph-labs/highways/actions/runs/40802881978) on `screen-v3`. The run [40802798104](https://github.com/metrograph-labs/highways/actions/runs/40802798104) on `screen-v1` is at `96ca96d`, the merge commit of the PR.
- The step `router`: [40804550492](https://github.com/metrograph-labs/highways/actions/runs/40804550492) on `screen-v2`, [40804553123](https://github.com/metrograph-labs/highways/actions/runs/40804553123) on `screen-v3` and [40805756190](https://github.com/metrograph-labs/highways/actions/runs/40805756190) on `screen-v1`.
- The step `whole`: [40804555768](https://github.com/metrograph-labs/highways/actions/runs/40804555768) on `screen-v2`, [40804558369](https://github.com/metrograph-labs/highways/actions/runs/40804558369) on `screen-v3` and [40805753373](https://github.com/metrograph-labs/highways/actions/runs/40805753373) on `screen-v1`.
- The step `levels`: [40804949288](https://github.com/metrograph-labs/highways/actions/runs/40804949288) on `screen-v2`, [40804951767](https://github.com/metrograph-labs/highways/actions/runs/40804951767) on `screen-v3` and [40805759096](https://github.com/metrograph-labs/highways/actions/runs/40805759096) on `screen-v1`.
- The step `plugs`: [40804954171](https://github.com/metrograph-labs/highways/actions/runs/40804954171) on `screen-v2`, [40804956723](https://github.com/metrograph-labs/highways/actions/runs/40804956723) on `screen-v3` and [40805761696](https://github.com/metrograph-labs/highways/actions/runs/40805761696) on `screen-v1`.

The rule of the stage is the rule of wave 3G. A cell gives the label and the breadth: the families against, of 6 or of 15, and the ties.
The ratios are the paired ratios of the candidate over the baseline on `screen-v2`, as the median and the maximum. The time ratio is the median time over the median time of the baseline on `screen-v2`.

| Idea | Named wins on `screen-v1` | Named wins on `screen-v2` | Named wins on `screen-v3` | B1 ratio | B3 q95 ratio | Time | New hard-rule breaks | Stage |
|---|---|---|---|---:|---:|---:|---|---|
| RULE-048 `curriculum` | R1 `better` 0 of 6 (2 ties), R2 `better` 0 of 6 (3 ties), R12 `better` 0 of 6 (3 ties) | R1 `better` 0 of 6 (2 ties), R2 `better` 0 of 6 (2 ties), R12 `better` 0 of 6 (3 ties) | R1 `better` 0 of 15 (8 ties), R2 `better` 0 of 15 (11 ties), R12 `better` 0 of 15 (11 ties) | 1.000 / 17.54 | 1.000 / 1.236 | 7.85 | 0 | `kept` |
| WILD-016 `detail` | B7, B1, R12 and Z4 `no verdict` 0 of 6 (6 ties) | B7, B1, R12 and Z4 `no verdict` 0 of 6 (6 ties) | B7, B1, R12 and Z4 `no verdict` 0 of 15 (15 ties) | 1.000 / 1.000 | 1.000 / 1.000 | 1.04 | 0 | `screened` |
| EDA-017 `balance` | B3 q95 `better` 1 of 6 (3 ties), R6 `no verdict` 0 of 6 (4 ties), R5 q95 `better` 0 of 6 (4 ties) | B3 q95 `better` 0 of 6 (4 ties), R6 `better` 0 of 6 (4 ties), R5 q95 `better` 0 of 6 (3 ties) | B3 q95 `better` 0 of 15 (13 ties), R6 `better` 0 of 15 (13 ties), R5 q95 `better` 0 of 15 (12 ties) | 1.000 / 3.201 | 1.000 / 1.011 | 1.66 | 0 | `kept` |
| RULE-044 `reroute` | R1 `worse` 0 of 6 (2 ties), R3 `no verdict` 1 of 6 (2 ties), R12 `better` 0 of 6 (2 ties), B2 `no verdict` 0 of 6 (4 ties) | R1 `worse` 0 of 6 (2 ties), R3 `worse` 1 of 6 (3 ties), R12 `better` 0 of 6 (2 ties), B2 `worse` 0 of 6 (3 ties) | R1 `worse` 0 of 15 (4 ties), R3 `no verdict` 6 of 15 (5 ties), R12 `better` 2 of 15 (4 ties), B2 `worse` 0 of 15 (6 ties) | 0.933 / 1.050 | 1.000 / 1.150 | 2.13 | 0 | `screened` |
| WILD-036 `manifolds` | B1 `better` 0 of 6, R3 `depends on the mix` 2 of 6 (1 tie), R14 `better` 0 of 6, B7 `no verdict` 4 of 6 | B1 `better` 0 of 6, R3 `no verdict` 3 of 6, R14 `better` 0 of 6, B7 `worse` 2 of 6 (3 ties) | B1 `better` 0 of 15 (1 tie), R3 `worse` 5 of 15 (1 tie), R14 `better` 0 of 15 (2 ties), B7 `better` 3 of 15 (5 ties) | 1.065 / 51.48 | 1.000 / 2.041 | 1.99 | 0 | `screened` |
| EDA-041 `leaders` | R1 `worse` 0 of 6 (1 tie), R11 `better` 0 of 6, R10 `no verdict` 0 of 6 (5 ties) | R1 `worse` 0 of 6, R11 `better` 0 of 6, R10 `worse` 0 of 6 (5 ties) | R1 `worse` 1 of 15 (2 ties), R11 `better` 1 of 15 (1 tie), R10 `worse` 0 of 15 (14 ties) | 0.843 / 1.658 | 1.053 / 2.333 | 1.08 | 0 | `screened` |

- `curriculum` and `balance` meet the rule of `kept`. Each named win with a value is `better` on `screen-v2` with 0 families against, and no named win is `worse` on `screen-v1`.
- The risk R6 of `curriculum` is `worse` on `screen-v2` and `screen-v3`, with 0 families against. Its time is 7.85 times `pipeline`, because it routes each board three times.
- The gains of `balance` come from 2 or 3 families. The other families have no ride with a stretch above `tau`, so they are ties.
- `manifolds` gets B1 and R14 `better` on each set. On `screen-v3`, 14 of 15 families are for B1 and 13 of 15 for R14.
  - The risk R5 is `worse` on each set, and B3 q95 is `worse` with 0 families against.
  - R3 and B7 have families against them, so the idea stays `screened`.
- `reroute` gets R12 `better`, but R1 and B2 are `worse`. The median B1 ratio is 0.933 on `screen-v2` and 0.887 on `screen-v3`.
- `leaders` changes the plugs of 60 of 60 inputs of `screen-v2`. R11 is `better`, but R1 is `worse` with 0 families against on `screen-v1` and `screen-v2`.
  - With `s`, the plugs are the plugs of `spread`, so each row of `leaders-s` is the same as `spread`.
- `detail` changes the level links of 20 of 60 inputs of `screen-v2` and of 66 of 150 inputs of `screen-v3`. Each family is a tie on each named win.

### The prediction of wave 4B

| Claim | Level | Result |
|---|---|---|
| 1. At most 1 of the 6 ideas gets B1 `better` against the default of its step on `screen-v2` with 0 families against it. | 0.65 | Not met: 2 of 6 (`manifolds`, and `curriculum` with 3 ties). |
| 2. At least 1 idea gets `better` on one of its named wins on `screen-v3` with 12 or more of 15 families for it. | 0.35 | Met: `manifolds` gets B1 with 14 of 15 families for it, and R14 with 13 of 15. |
| 3. EDA-041 changes the plugs on at least half of the inputs of `screen-v2` and adds 0 hard-rule breaks. | 0.5 | Met: 60 of 60 inputs, and 0 breaks. |
| 4. The 6 strategies add 0 new hard-rule breaks on all sets. | medium | Met: 0 on `screen-v1`, `screen-v2` and `screen-v3`. |
| 5. The defaults do not change. The release is a PATCH. | high | Met: the digest tests pass on #176. The job `xplat` does not fail on a route that differs, so it adds nothing here. |

### The queue after wave 4B

The six ideas of the wave are built, so they leave the queue. The newest set of the snapshots is `screen-v3`, so the queue reads its verdicts. `pnpm queue` gives these counts after the wave:

| Count | Before the wave | After the wave |
|---|---:|---:|
| rows | 186 | 186 |
| ranked ideas | 171 | 165 |
| duplicates | 9 | 9 |
| blocked ideas | 16 | 14 |
| open targets of the newest set | 46 (`screen-v2`) | 72 (`screen-v3`) |
| ideas of the back test | 62 | 69 |

- The new top 3 is `RULE-047`, `NAT-004` and `RULE-038`.
- The rank correlation of the back test goes from 0.322 to 0.555.

### The snapshots of the verdicts

The snapshots hold the screens of this wave, with the registered strategies only. The variants are only in this section and in the idea records.
The rows of the opt-in router `reroute` are in [`verdicts/opt-in/`](verdicts/README.md#the-opt-in-strategies), in a file for each set.
The run [40806222637](https://github.com/metrograph-labs/highways/actions/runs/40806222637) gives the rows of `annealing` and `tight` on `screen-v3`, for the measured gain of the queue.
The step `plugs` gets its first snapshots, and `screen-v3` gets its first snapshots for each step. For the other strategies, each row is the same as before.

- Over all the `better` verdicts of `screen-v2`, 46 of 118 have 1 or more families against them. Over all the `better` and `worse` verdicts, 106 of 255 have.
- Over all the `better` verdicts of `screen-v3`, 72 of 118 have 1 or more families against them. Over all the `better` and `worse` verdicts, 141 of 251 have.

### The measures with no value

- The screen has no measure of the strokes drawn at each level. Thus the real win of WILD-016 and EDA-038 has no value.
- The screen has no count of the crossings within 2 units of a box. The screen rule of EDA-041 reads that count, so R1 of all the routes takes its place.
- B3 q95 is the only B3 measure of the screen. The named win B3 of EDA-017 uses it. R5 uses the detour q95, and R6 the largest detour.

## Wave 4C (BUILD-W4C)

Wave 4C builds the next six ideas of the queue. Each one is a strategy of its step:

| Idea | Strategy | Step | Named wins | Baseline |
|---|---|---|---|---|
| RULE-047 | `slots` | `highway` | B2, B1, B9 | `shared` |
| NAT-004 | `canals` (opt-in) | `router` | R1, B1, B2 | `shared` |
| RULE-038 | `preferences` | `whole` | R1, R2, B1 | `pipeline` |
| NAT-047 | `fireflies` | `whole` | B1, R5 | `pipeline` |
| RULE-020 | `adam` (opt-in) | `router` | R1, R2, R8 | `shared` |
| WILD-057 | `tracing` | `whole` | R1, B4 (W4 has no value) | `pipeline` |

The screen examines each strategy alone and with three changes of its options. The modules are `scripts/screens/build-w4c*.ts`.
The verdict is the verdict over families of `scripts/screen-verdict.ts` against the baseline of the step, on the named wins of the idea.
The screen examines each step on `screen-v1`, `screen-v2` and `screen-v3`.

### The design notes

- `slots` follows the plan of `shared-ways`. An edge whose first route runs near a trunk joins that trunk when the pull is larger than its detour.
  - The weight of the pull is the option `pull`, not `k`, because `follow` reads `k` as an option of its ways.
  - After `follow`, the strategy removes each join that adds a break of a hard rule. It does this for 4 rounds or fewer.
- `canals` puts a conductance on each link. The flux of the edges to their hubs makes the conductance grow, and a decay makes it fall.
  - A link with the conductance `D` costs `d / (1 + 4 D)`. A link that another way of the key uses also gets the discount of `shared`.
  - `halfPower` gives `x^mu` with only `*` and `Math.sqrt`, so a decision does not depend on the engine.
- `preferences` fits five weights to made-up pairs of routes. A made-up panel of weights labels the pairs. The fit does not read the inputs of the screen.
  - The fit agrees with 0.90 of the held-out pairs. The record asks for 0.75 or more.
  - An edge takes the route of the pool with the least weighted cost, when that cost is lower than the cost of its route.
- `fireflies` searches the options `discount` and `margin` of `shared` on a grid of 20 by 8. The search is the firefly algorithm or the bee colony.
  - The option `budget` is the largest number of settings that it routes, from 4 to 40. The default is 12.
  - The default colony is 6 fireflies, with the range 4 to 20. The record gives 20, but the budget of 12 settings is smaller than one round of 20.
- `adam` moves the free legs of the routes of `shared` with the Adam steps. A leg near another leg or a box gets a push.
  - The points of runs and trunks, and the points of 2 or more routes, do not move.
  - The strategy undoes each move that adds a crossing or a break of a hard rule. The same seed gives the same routes.
- `tracing` gives each edge a load: its crossings, its merges and splits where it is not an outer lane, and its bends. The pick is the setting with the lowest load.
  - The setting list is the list of `board-portfolio`. The option `settings` takes the start of that list.
- `canals` and `adam` are opt-in. They get rows in the workflow `Scale`, not in the registry.

### The results

The records are these runs, at `6605f5d`:

- The step `highway`: [40814231102](https://github.com/metrograph-labs/highways/actions/runs/40814231102) on `screen-v2` and [40814233479](https://github.com/metrograph-labs/highways/actions/runs/40814233479) on `screen-v3`. The run [40812954341](https://github.com/metrograph-labs/highways/actions/runs/40812954341) on `screen-v1` is at `02cf22c`, the merge commit of the PR. It has no variants of `slots`.
- The step `router`: [40812972853](https://github.com/metrograph-labs/highways/actions/runs/40812972853) on `screen-v2`, [40812979037](https://github.com/metrograph-labs/highways/actions/runs/40812979037) on `screen-v3` and [40814235847](https://github.com/metrograph-labs/highways/actions/runs/40814235847) on `screen-v1`.
- The step `whole`: [40812975829](https://github.com/metrograph-labs/highways/actions/runs/40812975829) on `screen-v2`, [40812981446](https://github.com/metrograph-labs/highways/actions/runs/40812981446) on `screen-v3` and [40814238249](https://github.com/metrograph-labs/highways/actions/runs/40814238249) on `screen-v1`.

The rule of the stage is the rule of wave 3G. A cell gives the label and the breadth: the families against, of 6 or of 15, and the ties.
The ratios are the paired ratios of the candidate over the baseline on `screen-v2`, as the median and the maximum. The time ratio is the median time over the median time of the baseline on `screen-v2`.
B9 is the median lane fidelity. It has records on 3 families only. R5 is the detour q95, and R8 is the mean clearance.

| Idea | Named wins on `screen-v1` | Named wins on `screen-v2` | Named wins on `screen-v3` | B1 ratio | B3 q95 ratio | Time | New hard-rule breaks | Stage |
|---|---|---|---|---:|---:|---:|---|---|
| RULE-047 `slots` | B2 `no verdict` 0 of 6 (4 ties), B1 `better` 0 of 6 (3 ties), B9 `no verdict` 1 of 3 (1 tie) | B2 `no verdict` 0 of 6 (4 ties), B1 `better` 0 of 6 (3 ties), B9 `no verdict` 0 of 3 (2 ties) | B2 `no verdict` 1 of 15 (12 ties), B1 `better` 1 of 15 (10 ties), B9 `no verdict` 0 of 3 (2 ties) | 1.000 / 3.201 | 1.000 / 1.011 | 2.65 | 0 | `screened` |
| NAT-004 `canals` | R1 `better` 0 of 6 (4 ties), B1 `better` 0 of 6 (4 ties), B2 `no verdict` 0 of 6 (4 ties) | R1 `better` 0 of 6 (4 ties), B1 `better` 0 of 6 (4 ties), B2 `better` 0 of 6 (3 ties) | R1 `better` 0 of 15 (13 ties), B1 `better` 0 of 15 (13 ties), B2 `better` 0 of 15 (12 ties) | 1.000 / 1.180 | 1.000 / 1.055 | 0.83 | 0 | `kept` |
| RULE-038 `preferences` | R1 `better` 0 of 6 (2 ties), R2 `better` 0 of 6 (3 ties), B1 `better` 0 of 6 (4 ties) | R1 `better` 0 of 6 (2 ties), R2 `better` 0 of 6 (3 ties), B1 `better` 0 of 6 (3 ties) | R1 `better` 0 of 15 (8 ties), R2 `better` 0 of 15 (12 ties), B1 `better` 1 of 15 (10 ties) | 1.000 / 16.63 | 1.000 / 1.183 | 3.63 | 0 | `kept` |
| NAT-047 `fireflies` | B1 `better` 0 of 6 (1 tie), R5 `no verdict` 1 of 6 (1 tie) | B1 `better` 0 of 6 (1 tie), R5 `worse` 1 of 6 (1 tie) | B1 `better` 1 of 15 (4 ties), R5 `worse` 5 of 15 (1 tie) | 2.351 / 16.73 | 1.037 / 1.562 | 19.95 | 0 | `screened` |
| RULE-020 `adam` | R1 `no verdict` 0 of 6 (6 ties), R2 `no verdict` 0 of 6 (5 ties), R8 `no verdict` 0 of 6 (6 ties) | R1 `better` 0 of 6 (3 ties), R2 `no verdict` 0 of 6 (5 ties), R8 `no verdict` 0 of 6 (6 ties) | R1 `better` 0 of 15 (7 ties), R2 `better` 0 of 15 (10 ties), R8 `better` 1 of 15 (13 ties) | 1.000 / 1.000 | 1.000 / 1.144 | 7.17 | 0 | `screened` |
| WILD-057 `tracing` | R1 `no verdict` 0 of 6 (5 ties), B4 `no verdict` 0 of 6 (5 ties) | R1 `better` 1 of 6 (1 tie), B4 `worse` 0 of 6 (1 tie) | R1 `better` 1 of 15 (4 ties), B4 `worse` 0 of 15 (6 ties) | 1.000 / 16.63 | 1.000 / 1.687 | 4.61 | 0 | `screened` |

- `canals` and `preferences` meet the rule of `kept`. Each named win with a value is `better` on `screen-v2` with 0 families against, and no named win is `worse` on `screen-v1`.
- `canals` changes the routes of 21 of 60 inputs of `screen-v2`. Only 2 or 3 families change, and the others are ties.
  - The risk R5 is `worse` on `screen-v2` and `screen-v3` with 0 families against. R7 is a tie on each family.
  - The variants `canals-mu1`, `canals-mu3` and `canals-decay2` get the same signs on each family as `canals`.
- The baseline `pipeline` of the step `whole` bundles little, so a strategy of that step gets B1 `better` easily.
  - Against `curriculum`, `preferences` has the median B1 ratio 1.000 and the time ratio 0.63 on `screen-v2`.
  - Against `board-portfolio`, `fireflies` has the median B1 ratio 1.000 and the time ratio 3.49. `tracing` has the median B1 ratio 0.279.
- `slots` gets B1 `better` on each set, but B2 and B9 have no verdict. On `screen-v3`, 4 of 15 families are for B1 and 1 is against.
  - The risks B3 q95 and R6 are `better` on `screen-v2` and `screen-v3`.
  - With `from: corridors`, B1 has 3 of 15 families against on `screen-v3`.
- `fireflies` gets B1 `better`, but R5 is `worse` with 5 of 15 families against on `screen-v3`. The risk Z10 is `worse` on `screen-v2` and `screen-v3`.
- `adam` gets R1 `better` on `screen-v2` and `screen-v3`, but R8 tight is `worse`. The risks Z10 and R6 are `worse` with 0 families against.
  - With `steps: 2000`, the time is 54.55 times `shared`, and the signs do not change.
- `tracing` has no value for its real win W4, because the screen has no measure of the tracing load. R1 has 1 family against on `screen-v2`.

### The prediction of wave 4C

| Claim | Level | Result |
|---|---|---|
| 1. At most 2 of the 6 ideas get B1 `better` against the default of its step on `screen-v2` with 0 families against it. | 0.7 | Not met: 5 of 6 (`slots`, `canals`, `preferences`, `fireflies` and `tracing`). |
| 2. RULE-047 gets `better` on one of its named wins on `screen-v3` with 12 or more of 15 families for it. | 0.4 | Not met: B1 is `better` with 4 of 15 families for it and 10 ties. |
| 3. NAT-047 and RULE-020 each take 3 times or more the median time of the default of their step on `screen-v2`. | 0.55 | Met: 19.95 times `pipeline` and 7.17 times `shared`. |
| 4. The 6 strategies add 0 new hard-rule breaks on all sets. | medium | Met: 0 on `screen-v1`, `screen-v2` and `screen-v3`. |
| 5. The first push of the results passes `check-math` and the site tests. | 0.6 | Met on the local checks before the push. The CI of #177 gives the last word. |
| 6. The defaults do not change. The release is a PATCH. | high | Met: each row of the other strategies is the same in each snapshot, and the version does not change. |

### The queue after wave 4C

The six ideas of the wave are built, so they leave the queue. `pnpm queue` gives these counts after the wave:

| Count | Before the wave | After the wave |
|---|---:|---:|
| rows | 186 | 186 |
| ranked ideas | 165 | 159 |
| duplicates | 9 | 9 |
| blocked ideas | 14 | 13 |
| open targets of the newest set | 72 (`screen-v3`) | 78 (`screen-v3`) |
| ideas of the back test | 69 | 73 |

- The new top 3 is `NAT-009`, `WILD-039` and `EDA-022`.
- The rank correlation of the back test goes from 0.555 to 0.559.

### The snapshots of the verdicts

The snapshots hold the screens of this wave, with the registered strategies only. The variants are only in this section and in the idea records.
The rows of the opt-in routers `canals` and `adam` are in [`verdicts/opt-in/`](verdicts/README.md#the-opt-in-strategies), in a file for each router and set.
The steps `highway` and `whole` get new snapshots. For the other strategies, each row is the same as before.

- Over all the `better` verdicts of `screen-v1`, 27 of 98 have 1 or more families against them. Over all the `better` and `worse` verdicts, 54 of 200 have.
- Over all the `better` verdicts of `screen-v2`, 47 of 127 have 1 or more families against them. Over all the `better` and `worse` verdicts, 109 of 270 have.
- Over all the `better` verdicts of `screen-v3`, 78 of 127 have 1 or more families against them. Over all the `better` and `worse` verdicts, 149 of 266 have.

### The measures with no value

- The screen has no measure of the tracing load W4. Thus the real win of WILD-057 has no value, and R1 and B4 take its place.
- B9 has records on 3 families only, on `screen-v2` and on `screen-v3`.

## The promotion test of canals and preferences

PROMO-CANALS applies [the promotion rule](../PROMOTION.md) to the two candidates of wave 4C with the most support. `pnpm promotion` of `packages/core` reads the records of the screens and gives the tests.

- `canals` is the candidate of the step `router`. Its baseline is the router default `shared`.
- `preferences` is the candidate of the step `whole`. Its baseline is the step default `pipeline`.
- The promotion corpus is `screen-v3`: 150 inputs in 15 families. It holds the boards of `screen-v1` and `screen-v2`.
- The fresh set is the members 10 to 23 of each family: 210 inputs (`pnpm screen --members 10-23`). No screen used these seeds before.
- The guards are the guards of the step in the promotion rule. `whole` has no row, so it takes the guards of `router` and `highway`. `Z10.mean` is the stability guard.
- The gain test takes each measure. The sign tests get the Holm correction over the measures. The verdict over families also gets the Holm correction.
- The literal reading takes all the inputs. The exercised reading takes only the inputs where the output of the candidate is different.

The runs are [router on `screen-v3`](https://github.com/metrograph-labs/highways/actions/runs/40882200381), [router on the fresh set](https://github.com/metrograph-labs/highways/actions/runs/40882204699), [`whole` on `screen-v3`](https://github.com/metrograph-labs/highways/actions/runs/40882209077) and [`whole` on the fresh set](https://github.com/metrograph-labs/highways/actions/runs/40882213011).

### The results

| Candidate | Set | Changed inputs | Literal reading | Exercised reading |
|---|---|---|---|---|
| `canals` | `screen-v3` | 21 of 150 | Fail: no gain | Fail: `R4.turn` 1.046, `Z10.mean` tail 0.43, time 1.69 |
| `canals` | fresh | 28 of 210 | Fail: no gain | Fail: `R4.turn` 1.039, `Z10.mean` tail 0.39, time 1.64 |
| `preferences` | `screen-v3` | 53 of 150 | Fail: no gain, time 3.47, 3 tails | Fail: no gain, time 4.25, 4 tails |
| `preferences` | fresh | 70 of 210 | Fail: no gain, time 3.42, 4 tails | Fail: time 4.44, 4 tails |

- The hard rules pass for the two candidates on each set.
- `canals` changes only the families `dense-groups` and `small-clustered`. There it removes 6% of the crossings, and it saves more ink. The two gains pass the sign test and the bootstrap. This read has no control and no pair count, so it is no win.
- But on these inputs, `canals` adds 4% of turn, and its routes move more on a change. As a rule of the selector for clustered inputs, it also fails the guard `R4.turn`.
- `preferences` changes a third of the inputs. It removes 2% to 3% of the crossings, but the median time ratio is 3.4 against the limit of 1.5. This read has no control and no pair count, so it is no win.
- The tails of `preferences` fail on `R4.turn`, `Z10.mean`, `B3.q95` and `B6.max`. Its `Z10.mean` verdict is `worse` on 6 families with 0 for it.
- The verdicts agree in sign between `screen-v3` and the fresh set on each measure with a verdict on the two sets.

Thus no default changes, and each candidate stays opt-in. A next version of `canals` needs fewer turns. A next version of `preferences` needs less time.

### The prediction of PROMO-CANALS

This prediction was written before the runs, on 2026-10-29.

| Claim | Confidence | Result |
|---|---|---|
| 1. `canals` passes the promotion rule. | 0.55 | Not met: it fails the gain test on all the inputs. |
| 2. `canals` is `worse` with significance on 1 or more measures that the screens did not name. | 0.45 | Met: 11 measures on `screen-v3` and 12 on the fresh set, for example `R4.turn` and `Z10.moved`. |
| 3. `preferences` passes the promotion rule. | 0.35 | Not met: it fails the time test and 4 tails. |
| 4. On the fresh set, the signs of `canals` on R1, B1 and B2 agree with the screens. | 0.7 | Met: R1, B1 and B2 are `better` on the two sets. |
| 5. No default changes in this PR. | 0.95 | Met: the PR changes only scripts and docs. |

## The physical routers (PHYSICAL)

PHYSICAL builds three opt-in routers that move the points of the routes with forces. They use no grid and no search.

| Strategy | Step | Start | Target | Baseline |
|---|---|---|---|---|
| `repel` | `router` | the lines of `straight` | Z11.gain near `straight`, with no loss on R12 and R1 | `shared`, `straight` |
| `springs` | `router` | the routes of `shared` | R4.turn | `shared` |
| `nudge` | `router` | the routes of `shared` | R16.low, R16.cv | `shared` |

The module is `scripts/screens/physical.ts`. The highway strategies `fdeb` and `divided` were in the screens of BALANCE-STABILITY.

### The design notes

- `relaxRoutes` gives the forces. Each route gets legs of equal length, and its ends stay. All the points move together in each step.
  - The boxes push the points near them. The points of other routes push the points. A spring pulls each point to the middle of its neighbors.
  - After each step, a point in a box moves out of it with a space of 2.5 units. So each route acts as a rubber band round the boxes.
- `repel` moves each point out through the side of its chord that is away from the center of the box. So all the points of one route go round a box on one side.
  - That side changes only when the chord crosses the center of the box.
- `keepRules` keeps the rule `no-pass-through`. A route through a box gets a backup route: `corners` for `repel`, and `shared` for `springs` and `nudge`.
- `nudge` puts the legs of the routes into direction classes of near parallel legs. A track is the legs of one class on one line, so each lane of `shared` stays one lane.
  - The tracks of a group of neighbors get even free gaps. A group whose new routes go through a box stays where it is.
- The pseudo angle `dy / (|dx| + |dy|)` sorts the legs by direction, so `nudge` uses no `Math.atan2`.

### The two rounds

Each round screens the step `router` on `screen-v3` with 5 sets of 10 members. The sets go from the members 0 to 9 to the members 40 to 49.
Each value is the mean ± SD over the 5 sets of the median of the set.

- Round 1 ([0–9](https://github.com/metrograph-labs/highways/actions/runs/40920910957), [10–19](https://github.com/metrograph-labs/highways/actions/runs/40920915842), [20–29](https://github.com/metrograph-labs/highways/actions/runs/40920920277), [30–39](https://github.com/metrograph-labs/highways/actions/runs/40920925176), [40–49](https://github.com/metrograph-labs/highways/actions/runs/40920929706)) had the first `repel` and the first `nudge`.
  - The first `repel` had 16 legs for each route, and a projection only after the last step. On the members 0 of the 15 families, 836 of 1759 straight lines go through a box. The forces cleared only 230 of them. So 606 edges took the route of `corners`, and a change of the router is a jump.
  - The first `nudge` moved only the legs parallel to an axis. Most of the legs of `shared` are not parallel to an axis, so it changed no measure.
- Round 2 ([0–9](https://github.com/metrograph-labs/highways/actions/runs/40923661182), [10–19](https://github.com/metrograph-labs/highways/actions/runs/40923665787), [20–29](https://github.com/metrograph-labs/highways/actions/runs/40923669648), [30–39](https://github.com/metrograph-labs/highways/actions/runs/40923673609), [40–49](https://github.com/metrograph-labs/highways/actions/runs/40923678426)) has the routers of this PR.
  - The rubber band and the legs of 6 units or less bring the routes of `corners` from 606 to 175 on the members 0.
  - All the 94 edges of `packed-grid` keep the route of `corners`. Its boxes touch, so no point fits between them.

### The results

The values are of round 2. A paired value is the median ratio to `shared` on the same input.

| Router | Z11.gain | Z11.spill, clustered | R16.low | R16.cv | R12.share | Paired R1 | Paired R12 | Paired R4.turn | Time ratio |
|---|---|---|---|---|---|---|---|---|---|
| `straight` | 0.960 ± 0.001 | 0 | 0.236 ± 0.016 | 0.657 ± 0.021 | 0.286 ± 0.011 | 1.000 | 1.138 | 0 | 0.006 |
| `shared` | 3.973 ± 0.257 | 0.045 ± 0.007 | 0.309 ± 0.018 | 1.012 ± 0.016 | 0.203 ± 0.008 | 1 | 1 | 1 | 1 |
| `repel` | 6.880 ± 0.699 | 0.152 ± 0.012 | 0.149 ± 0.012 | 0.768 ± 0.010 | 0.112 ± 0.007 | 1.384 ± 0.034 | 0.613 ± 0.015 | 0.744 ± 0.021 | 52.1 ± 3.8 |
| `springs` | 4.198 ± 0.426 | 0.059 ± 0.007 | 0.361 ± 0.008 | 1.417 ± 0.058 | 0.369 ± 0.004 | 1.804 ± 0.024 | 1.141 ± 0.007 | 0.451 ± 0.004 | 6.6 ± 0.3 |
| `nudge` | 4.458 ± 0.581 | 0.120 ± 0.025 | 0.319 ± 0.010 | 0.954 ± 0.029 | 0.207 ± 0.010 | 1.127 ± 0.012 | 0.996 ± 0.004 | 1.011 ± 0.001 | 1.18 ± 0.00 |

- No router breaks a hard rule on the 750 inputs of each round.
- `repel` has the lowest R12.share and R16.low of the routers that go round the boxes. Its paired R12 is 0.61, and it halves R16.low.
  - But it adds 38% of crossings, and it takes 52 times the time of `shared`.
- `repel` does not bring Z11.gain down. Z11 adds the moves of all the routes. A rubber band round the moved box follows the box, so it adds to the gain and to the spill.
  - The side flips of the chords and the routes of `corners` also add jumps.
- `springs` removes 55% of the turn, but its curves cross 80% more, and R12 is worse.
- `nudge` lowers R16.cv by 6%. Its R16.low does not change, and it adds 13% of crossings.
- The second target of the review was the spill of the bundlers `cubu` and `territories` on the clustered families. These routers are not bundlers, so the target stays open.

Thus no default changes, and no router goes to the promotion test. Each router fails the guard R1, and `repel` also fails the time test.

### The ideas after PHYSICAL

These ideas come from the results. Each one needs a screen before a verdict.

- A crossing force for `repel`: two legs that cross push their points apart along the normal of the other leg.
- A Z11 that does not count a route that follows its box. A review decides if the measure changes.
- A border walk for boxes that touch: a route goes along the shared side, within the tolerance of the rule.
- A faster `repel`: fewer steps on the long free legs, or a projection only near the boxes.
- `nudge` with a test of the crossings: a group whose move adds a crossing stays where it is.

### The prediction of PHYSICAL

This prediction was written before the runs, on 2026-10-29. The results are of round 2.

| Claim | Confidence | Result |
|---|---|---|
| 1. `repel`: the mean median Z11.gain is 1.5 or less. | 0.55 | Not met: 6.88 ± 0.70. |
| 2. `repel`: the paired median R1 against `shared` is 1.02 or less. | 0.35 | Not met: 1.384. |
| 3. `repel`: the paired median R12.share is no worse than `shared`. | 0.4 | Met: 0.613. |
| 4. `repel`: 0 breaks of a hard rule on all the inputs. | 0.85 | Met: 0 of 750. |
| 5. `repel`: the median Z11.spill on the clustered families is 0.10 or less. | 0.5 | Not met: 0.152. |
| 6. `nudge`: R16.low falls by 20% or more, with Z11.gain within 10% of `shared`. | 0.5 | Not met: R16.low 0.319 against 0.309, Z11.gain +12%. |
| 7. `springs`: the median R4.turn falls by 10% or more. | 0.6 | Met: the paired R4.turn is 0.451. |
| 8. `repel`: the time ratio against `shared` is 3 or less. | 0.4 | Not met: 52.1. |
| 9. No default output changes. | 0.97 | Met: the routers are opt-in, and the hashes of `ROUTERS` stay. |

### Do the other routes stay when one box moves?

Z11 adds the moves of all the routes. It cannot tell a route that follows its box from a route that jumps for no reason. Z11b gives two values. Z11 and the results above stay as they are.

- `route.stability.move.others` is the mean move of the routes with no end on the moved box. 0 is a board where they all stay.
- `route.stability.move.own` is the mean move of the routes of the moved box, for each unit that the box moves. 1 or less is a route that follows its box.

The record is `packages/core/scripts/data/move-others/record.json`, from `scripts/move-others.ts`. It reads the 9 built-in routers and the 3 physical routers on the same 5 sets of 10 members of each family of `screen-v3`.

#### The prediction of the read

This prediction was written before the run of the 50 boards of each family, on 2026-12-22. The author saw a trial of 3 boards first.

| Claim | Confidence | Result |
|---|---|---|
| 1. `straight` and `plugs`: each other route stays on each board, and `own` is 1 or less. | 0.97 | Met. `straight` and `plugs` stay on 600 of 600 boards. `own` is 0.962 and 0.996. |
| 2. `corners`: on the clustered families, `others` is below `shared`. | 0.8 | Met: 0.111 against 0.140. The gap is near one SD of the sets. |
| 3. `sections-tree` has the largest `others` of the built-in routers on the clustered families. | 0.7 | Met: 0.243. |
| 4. `nudge` has the largest `others` of the physical routers on the clustered families. | 0.65 | Not met. `springs` has 0.170, `nudge` 0.157 and `repel` 0.123. |
| 5. `springs`: `others` on the clustered families is within 25% of `shared`. | 0.7 | Met: 0.170 against 0.140 is 21% more. |
| 6. `repel`: `own` is above 1.2. | 0.6 | Met: 1.388. |
| 7. `springs` adds painted crossings mostly by repeated crossings of a pair: they are more than half of its added pair crossings. | 0.7 | Met: 99% of the added pair crossings. |
| 8. `repel` has fewer pair crossings than `shared`, so its loss on R1 is the ink that it does not share. | 0.7 | Met: 435,588 against 467,832, which is 6.9% fewer. |
| 9. `nudge` changes the pair crossings by less than 10%, so its loss on R1 is split trunks. | 0.7 | Met: 5.5% more pair crossings. |

#### The other routes do not stay

The read has 600 boards. The boxes of `packed-grid`, `frame-rows` and `local-mesh` have no free place, so a move has no read on their 150 boards.
Each value is the mean and the SD over the 5 sets of the median of a set. The last column is the share of the boards where each other route stays.

| Router | Others | Others, clustered | Own | `spill`, clustered | `gain` | Boards with no move |
|---|---:|---:|---:|---:|---:|---:|
| `straight` | 0.000 ± 0.000 | 0.000 ± 0.000 | 0.962 ± 0.002 | 0.000 ± 0.000 | 0.960 ± 0.001 | 100% |
| `plugs` | 0.000 ± 0.000 | 0.000 ± 0.000 | 0.996 ± 0.009 | 0.000 ± 0.000 | 0.995 ± 0.009 | 100% |
| `corners` | 0.048 ± 0.003 | 0.111 ± 0.024 | 1.000 ± 0.000 | 0.031 ± 0.009 | 3.962 ± 0.248 | 22% |
| `corners-smooth` | 0.047 ± 0.003 | 0.109 ± 0.025 | 1.023 ± 0.032 | 0.031 ± 0.009 | 3.869 ± 0.242 | 26% |
| `trunks` | 0.048 ± 0.004 | 0.100 ± 0.017 | 1.000 ± 0.000 | 0.033 ± 0.008 | 3.956 ± 0.252 | 20% |
| `shared` | 0.052 ± 0.008 | 0.140 ± 0.028 | 1.000 ± 0.000 | 0.045 ± 0.007 | 3.973 ± 0.257 | 21% |
| `shared-all` | 0.069 ± 0.007 | 0.130 ± 0.043 | 1.052 ± 0.093 | 0.074 ± 0.039 | 4.992 ± 0.627 | 21% |
| `sections` | 0.077 ± 0.017 | 0.175 ± 0.050 | 1.028 ± 0.036 | 0.057 ± 0.010 | 5.480 ± 0.467 | 25% |
| `sections-tree` | 0.095 ± 0.029 | 0.243 ± 0.078 | 1.080 ± 0.094 | 0.075 ± 0.010 | 6.047 ± 1.037 | 25% |
| `repel` | 0.107 ± 0.012 | 0.123 ± 0.004 | 1.388 ± 0.108 | 0.152 ± 0.012 | 6.880 ± 0.699 | 13% |
| `springs` | 0.055 ± 0.011 | 0.170 ± 0.026 | 1.063 ± 0.087 | 0.059 ± 0.007 | 4.198 ± 0.426 | 19% |
| `nudge` | 0.065 ± 0.013 | 0.157 ± 0.032 | 1.032 ± 0.058 | 0.120 ± 0.025 | 4.458 ± 0.581 | 16% |

- **Only `straight` and `plugs` keep each other route.** They read no other route and no box between the ends. Each router that goes around boxes or shares ink moves some other route on 74% of the boards or more.
- **The move is small at the median.** The mean move of the other routes is 0.05 to 0.11 units for a box that moves by one unit. On the clustered families it is 0.10 to 0.24.
- **The routes of the box follow it.** `own` is 1.08 or less for each router except `repel`. Thus a high Z11 of a built-in router comes from the other routes and from the number of edges. The own routes do not jump.
- **`corners` moves other routes too.** It shares no ink on purpose, but its routes turn at the corners of the boxes. A moved box moves the corner.

#### Which part of R1 the physical routers break

`route.crossings` counts drawn ink. The table splits the sum over the 600 boards. The last column has the pair crossings with a route that equals a route of the backup router. The backup is `corners` for `repel`, and `shared` for the two others.

| Router | Drawn crossings | Pair crossings | Repeated crossings of a pair | With a route of the backup |
|---|---:|---:|---:|---:|
| `shared` | 243,934 | 467,832 | 13,828 | 0 |
| `repel` | 425,717 | 435,588 | 19,969 | 113,766 |
| `springs` | 756,509 | 765,643 | 310,101 | 689 |
| `nudge` | 307,786 | 493,652 | 28,553 | 333,057 |

- **`repel` breaks the shared ink.** It has 7% fewer pair crossings than `shared`, but 75% more drawn crossings. Its loss on R1 is the ink that its routes do not share.
- **`springs` breaks the one crossing of a pair.** 99% of its added pair crossings are repeated crossings of a pair that crossed before. Its routes wave across each other. A pass that removes a double crossing is the repair for it.
- **`nudge` breaks the shared ink.** It has 5.5% more pair crossings and 26% more drawn crossings. It moves routes of one trunk apart, and each crossing of the trunk counts again.
- The backup column of `nudge` also has the routes of `shared` that `nudge` leaves as they are. It is no count of failed routes.

## The work budget of search (SEARCH-BUDGET)

The option `work` of `search` stops the search after a counted work, not after a time. Thus a budget gives the same plan on each machine.

### The unit

- The first unit was the edges times the evaluations. Its fit failed: R² 0.878, and the ms of 1000 edge routes went from 157 to 7285 over the windows.
- The split fit (run 40950938005) found the cause. `follow` takes 27.3 s of the 31.5 s of one evaluation on 1000 boxes.
- The lane order of `follow` is a pair loop. On 1000 boxes, `partAfter` and `partBefore` walk 3.1 billion steps over 9.3 million pairs.
- The new unit is the weighted sum of 5 counters in `src/work.ts`: `lane`, `corner`, `sight`, `score` and `route`.
- Each hot loop adds its count when it ends. The counts are deterministic.
- A fit of the relative error gave the first weights: `lane` 1, `corner` 11, `sight` 0, `score` 13 and `route` 24000.
- Since 2026-12-24, the weights are `lane` 0, `corner` 11, `sight` 0, `score` 7 and `route` 24000. [The second fit](#the-second-fit-of-the-weights) gives the cause.

### The gates

| Run | Weights | R² | The worst window | Gate (a) | Gate (b) |
|---|---|---:|---:|---|---|
| 40956237301 | All 1, 4 counters | 0.9997 | +1085% | Fail | Pass |
| 40960950349 | Fitted, 5 counters | 0.9999 | -5.4% | Pass | Pass |
| 40964639537 | Fixed, on new times | 0.9889 | +14.2% | Pass | Pass |

- Gate (a) needs R² of 0.95 or more, and the slope of each window within 20% of the global slope. Since 2026-12-22, the check fails at 40%, and 20% writes a warning (`CI.md`).
- Gate (b) needs a byte-equal stop for each budget on Linux and on Windows.
- One million units take 1.9 ms to 3.2 ms on a CI runner. The speed of the runner changes this value, but not the stop.

### The second fit of the weights

The lane order of a highway plan got a table of common points. It walks almost no lane step on a dense board, but the counter `lane` keeps the count of the full walk.
Thus gate (a) failed on run 51556899593. The windows of 60, 125 and 250 boxes were 65% to 115% off the slope.

- The search on 1000 boxes takes 0.41 of its old time on the same CPU model. On 60 and 125 boxes, the time does not change.
- No price of a lane step alone repairs the fit. With `score` 13, the worst window is 60% off at the lane price 0.
- The old fit had a part of the lane price in `score`, because the two counters grow together. On the old times, `lane` 2 and `score` 8 fit 4 of 5 runs better than 1 and 13.
- The new weights change `lane` and `score` only. On run 51556899593, R² is 0.9988 and the worst window is 24% off.
- The 38 runs of `work-fit-2026-12-22.json` give the spread of the CPU models. With that spread, the worst window of a new run is 31% off. This value is an estimate.
- On the same CPU model, one million units take 2.44 ms. Before, they took 2.26 ms and 2.43 ms in two runs.

On some boards, a budget stops at another plan than before. These are the stops that changed, of 16 stops of gate (b). The final plan of each search is the same.

| Boxes | Budget, millions of units | Evaluations with the old weights | Evaluations with the new weights |
|---:|---:|---:|---:|
| 125 | 100 | 7 | 9 |
| 250 | 100 | 1 | 2 |
| 250 | 1000 | 9 | 16 |
| 500 | 1000 | 2 | 3 |

The claims 2 and 3 of the prediction below used the old unit.

### The size of the pair loop

These counts of one evaluation are the baseline of the search with kept routes.

| Boxes | Edges | `lane` | `score` | `route` |
|---:|---:|---:|---:|---:|
| 60 | 77 | 14292 | 17530 | 137 |
| 125 | 236 | 955149 | 467043 | 361 |
| 250 | 620 | 17709410 | 5453792 | 870 |
| 500 | 1588 | 216559482 | 50890960 | 2088 |
| 1000 | 4000 | 3094883932 | 535904365 | 5000 |

The screen of the first unit found that `search` with 0 evaluations is nearly as good as the default. SEARCH-OBJECTIVE examines this result.

### The search with kept routes

A move changes a few highways, but each plan routed and scored all the edges. The search keeps the parts that a move does not change:

- One corner graph serves all plans. An edge keeps its route when the points of its spine pieces stay the same.
- A run keeps its lane order when its points and the routes on it stay the same. `searchPlan` with no work budget orders no lanes, because the score does not read them.
- A route keeps its length, its turns and its drawn segments. A drawn segment keeps the set of its edges.
- The ambiguity counts again only the nodes at a segment with a change. The crossings lose the pairs of the old segments and get the pairs of the new segments.
- Each sum adds the same numbers in the same order as the full measures. Thus the scores have equal bits.

A kept part adds the counts of its first calculation to the work counters. Thus each work budget stops at the same plan as before. The time for one million units is lower than the fit gives, so the budget stays a bound of the worst case.

Gate (c) of `scripts/search-work.ts` runs each input with kept routes and with `full`. It compares the score bits, the routes, the runs, the work and the plan. The opt-in terms have their own run.

| Inputs | Searches | Equal |
|---|---:|---:|
| `screen-v1` | 28 | 28 |
| `screen-v2` to `screen-v6` | 1480 | 1480 |

The gate finds a fault: a compare of only half of the numbers of a spine piece leaves 11 of 28 searches equal.

These times are from one shared computer (2026-12-22), so they only show the size. The workflow `Search work` gives the times on a runner.

| Boxes | Edges | `searchPlan` before | With kept routes | Only the start plan |
|---:|---:|---:|---:|---:|
| 250 | 620 | 3.4 s | 1.0 s | |
| 500 | 1588 | 27.3 s | 9.1 s | 7.0 s |

On 1588 edges, the 15 plans after the start plan take 2.0 s of the 9.1 s. Before, they took approximately 20 s. The start plan and the pool of highways are the largest cost at this time.

### The prediction of SEARCH-BUDGET

| Claim | Confidence | Result |
|---|---|---|
| 1. The default output does not change. | 0.95 | Met. |
| 2. On the dense board, 8 evaluations take 50% or less of the time of the default. | 0.6 | Not met: approximately 61%. |
| 3. On `screen-v3`, the paired median B1 with a small budget is within 5% of the default. | 0.5 | Met. |
| 4. On `screen-v3`, 0 evaluations is within 5% of the default on the median B1. | 0.45 | Met. |
| 6. The fixed weights pass gate (a) on new times. | 0.8 | Met. |
| 7. Each window of that run is within 10%. | 0.55 | Not met: +14.2%. |
| 8. Gate (b) passes with the new weights. | 0.9 | Met. |

Claim 5 was not tested. The mean Brier score of the 7 claims is 0.181.

## The objective of search (SEARCH-OBJECTIVE)

This item examines if the score of `search` follows the bench measures. The script `scripts/search-objective.ts` runs in the workflow `Search objective`.
It runs `search` with 5 seeds on the 150 inputs of `screen-v3` and on the dense windows of 60, 125 and 250 boxes.

### Part 1: the score against the measures

For each input, the Spearman correlation of the score delta of each move with the change of ink, R1 and R4. A positive value means that a higher score gives a better measure.

| Variant | ink | R1 | R4 |
|---|---:|---:|---:|
| The default | 0.182 | 0.084 | 0.526 |
| Only ink (no penalties) | 0.500 | 0.421 | -0.743 |
| Half penalties | 0.467 | 0.292 | 0.316 |
| `crossingWeight` 0.1 | 0.386 | 0.354 | 0.401 |
| `crossingWeight` 0.3 | 0.562 | 0.593 | 0.277 |
| `crossingWeight` 0.3, half penalties | 0.763 | 0.763 | 0.114 |

- The score of the default follows R4, but not ink or R1.
- The term B1 follows ink (0.70) and R1 (0.60), and it goes against R4 (-0.71).
- The penalties B3, B4 and B6 go against ink and R1, and they follow R4. Thus the penalties hold the search back from the ink.
- The families `packed-grid` and `local-mesh` give no spread: no move changes their measures.

### Part 2: each variant against the default

A gain is a mean over the seeds that is better than the mean of the default by more than 2 sd. Holm runs over the 18 tests.

| Against the default | ink gains, drops | R1 gains, drops | R4 gains, drops | Holm p of ink, R1, R4 |
|---|---|---|---|---|
| 0 evaluations | 5, 7 | 4, 5 | 4, 6 | 1, 1, 1 |
| Only ink | 8, 1 | 5, 0 | 0, 28 | 0.41, 0.56, below 0.0001 |
| `crossingWeight` 0.3 | 9, 0 | 14, 0 | 0, 6 | 0.055, 0.002, 0.41 |
| `crossingWeight` 0.3, half penalties | 14, 0 | 20, 0 | 0, 6 | 0.002, below 0.0001, 0.41 |

- 0 evaluations is within the floor of the default on 92% of the inputs. Thus the annealing of the default changes little.
- `crossingWeight` 0.3 with half penalties gains on ink and R1 with no drop. Its R4 has 6 drops, but Holm does not find them significant. This read has no control and no pair count, so it is no win.
- The effect of the best variant is small: the median ratio of R1 is 0.962, and p10 is 0.863. It takes 1.18 times the time of the default.
- The work counters do not count the crossing term yet. A change of the default needs that counter.

The default does not change with this screen. The item SEARCH-CROSS tests the change of the default on new seeds.

### The prediction of SEARCH-OBJECTIVE

| Claim | Confidence | Result |
|---|---|---|
| 1. The median ρ of the score against ink is 0.3 or more. | 0.45 | Not met: 0.182. |
| 2. The median ρ against R1 is 0.1 or less. | 0.7 | Met: 0.084. |
| 3. The median ρ against R4 is 0.1 or less. | 0.6 | Not met: 0.526. |
| 4. At least one term has a negative median ρ against ink. | 0.5 | Met: B3, B4 and B6. |
| 5. The start plan gains on R1 with Holm p below 0.05. | 0.5 | Not met: Holm p 1. |
| 6. The observer does not change the output. | 0.97 | Met. |
| 7. The screen job ends within 30 minutes. | 0.6 | Met: 4.5 minutes. |
| 8. `crossingWeight` 0.3 has a median ρ against R1 of 0.3 or more. | 0.5 | Met: 0.593. |
| 9. That variant gains on R1 with Holm p below 0.05. | 0.35 | Met: 0.002. |
| 10. Only ink has a median ρ of 0.5 or more against ink, and below 0 against R4. | 0.55 | Met: 0.500 and -0.743. |
| 11. No variant passes Holm on the three measures. | 0.75 | Met. |

The mean Brier score of the 11 claims is 0.205.

## A score of search for ink, R1 and R4 (SEARCH-CROSS)

SEARCH-OBJECTIVE found no variant of the score that follows the three measures. This item finds the cause, and it screens candidate scores.

### Step 1: the cause

The records come from the run [41446536480](https://github.com/metrograph-labs/highways/actions/runs/41446536480) of the workflow `Search objective`, at `98f4613`.
The run has 9064 moves of the default on 153 inputs. The script `scripts/search-objective.ts` gives each number of this section.

B1 is `1 - drawn / length`. The value `drawn` is the drawn ink, and `length` is the total length of the routes of the plan.
Thus a move that makes the routes longer raises B1, also when the drawn ink does not go down.

| Part of the score of the default | ink | R1 | R4 |
|---|---:|---:|---:|
| B1 | 0.704 | 0.598 | -0.707 |
| B1 with a fixed length: minus the drawn ink | 1.000 | 0.799 | -0.217 |
| The length of the routes, the direction in which B1 goes up | 0.126 | 0.151 | -0.880 |

- The cause is the length that B1 divides by. Longer routes turn more, and B1 goes up with the length. Thus B1 goes against R4.
- The drawn ink alone goes against R4 only with ρ -0.217.
- 4235 moves raise B1. 1603 of them (38%) also raise the drawn ink. B1 rewards these moves only for the greater length.
- The moves of `cross-0.3-half` give the same split: -0.748 for B1, -0.177 for the drawn ink and -0.898 for the length (9095 moves).
- The penalties B3 (ρ 0.826 against R4), B4 (0.625) and B6 (0.606) hold R4 against B1. Half penalties halve that hold, so R4 falls to 0.114.

### The candidates

Two new options of `search` give the candidates. Their defaults do not change the score or the routes.

- `turnWeight` takes the mean total turn of the routes (R4, in half turns) off the score. The default is 0, no turn term.
- `inkBase` `first` divides the drawn ink of B1 by the length of the first routes. This length is fixed for each input. The default `routes` keeps B1 as before.

The option `--variants search-cross` of the script gives these variants. The last column is a fit on the old moves of the run 41446536480.

| Variant | Options | ρ of ink, R1 and R4 on the old moves |
|---|---|---|
| `cross-0.3-half` | `crossingWeight` 0.3 and half penalties, the reference | 0.763, 0.763, 0.114 |
| `turn-1` | `cross-0.3-half` and `turnWeight` 1 | 0.603, 0.548, 0.517 |
| `ink-first` | `cross-0.3-half` and `inkBase` `first` | 0.744, 0.698, 0.259 |
| `ink-first-turn-1` | the two changes together | 0.579, 0.504, 0.544 |
| `turn-1.5-cross-0.6` | `crossingWeight` 0.6, `turnWeight` 1.5 and the full penalties | 0.573, 0.524, 0.529 |

- A new score makes other moves, so the fit only gives the weights. The screen gives the result.
- The records do not hold the first routes. Thus the fit uses the length of the start plan as the fixed length of `ink-first`.

### Step 2: the work counters

When an opt-in term is on, `searchRun` also gives `terms`. Each term has `calls`, the plans that it scored, and `steps`, the route points that it read.

- The terms are `crossing`, `turn` and `inkFirst`. The term `inkFirst` reads the points of the first routes one time.
- The units of `work` do not hold this work. Thus a work budget stops at the same plan as before.
- The report of the screen gives the median calls and steps of each term next to the median ρ of the variant.

### The measure of a pass

A candidate passes step 1 when its median ρ is 0.5 or more for ink, R1 and R4, on `screen-v3` and the dense windows.
Step 3 then gates the default on the seeds 6 to 10.

### Step 1: the result of the screen

The screen of 2026-12-22 has the seeds 1 to 5 on `screen-v3` and the dense windows of 60, 125 and 250 boxes: 153 inputs. The runs were in 16 shards on version 0.20.0.
A ρ and a measure do not depend on the machine. The default and `cross-0.3-half` give the numbers of the run 41446536480 again. The screen has no time.

A drop of R4 is an input where the mean over the seeds rises by more than 2 sd against the default.

| Variant | ρ of ink, R1 and R4 | Pass | Ink, gains : drops | R1, gains : drops | R4, gains : drops |
|---|---|---|---:|---:|---:|
| default | 0.182, 0.084, 0.526 | no | | | |
| `cross-0.3-half` | 0.763, 0.763, 0.114 | no | 14 : 0 | 20 : 0 | 0 : 6 |
| `turn-1` | 0.593, 0.540, 0.473 | no | 11 : 0 | 18 : 0 | 0 : 7 |
| `ink-first` | 0.747, 0.701, 0.240 | no | 14 : 0 | 18 : 0 | 1 : 8 |
| `ink-first-turn-1` | 0.569, 0.500, 0.502 | yes | 10 : 0 | 15 : 0 | 1 : 6 |
| `turn-1.5-cross-0.6` | 0.521, 0.533, 0.475 | no | 15 : 0 | 13 : 0 | 1 : 7 |

A second round on the same seeds has five more weights, each with `inkBase` `first`:

| Options | ρ of ink, R1 and R4 | Pass | R1, gains : drops | R4, gains : drops |
|---|---|---|---:|---:|
| `crossingWeight` 0.3, half penalties, `turnWeight` 1.5 | 0.516, 0.496, 0.565 | no | 11 : 0 | 1 : 7 |
| `crossingWeight` 0.3, half penalties, `turnWeight` 2 | 0.424, 0.428, 0.606 | no | 7 : 0 | 2 : 3 |
| `crossingWeight` 0.5, half penalties, `turnWeight` 2 | 0.556, 0.516, 0.538 | yes | 17 : 0 | 1 : 7 |
| `crossingWeight` 0.3, full penalties, `turnWeight` 1 | 0.435, 0.402, 0.573 | no | 8 : 0 | 1 : 4 |
| `crossingWeight` 0.6, full penalties, `turnWeight` 1.5 | 0.504, 0.510, 0.486 | no | 12 : 0 | 2 : 5 |

- The fixed length is the correction of the cause. With it, no move raises B1 with more drawn ink: 0 of 2431 moves, against 1794 of 3904.
- More weight on R4 takes the gains of R1 away before it takes the drops of R4 away.

### Step 3: the gate of the default

The two candidates that pass step 1 went to the gate. It reads the seeds 6 to 10 on `screen-v3` and on the dense window of 500 boxes, thus 151 inputs.
The prediction before the run: the gains on ink and R1 hold, and R4 drops on 5 to 8 inputs, so the gate fails. The prediction held.

| Candidate | Measure | ρ | Gains : drops | Effect, median | p10 | Holm p |
|---|---|---:|---:|---:|---:|---:|
| `ink-first-turn-1` | ink | 0.526 | 17 : 0 | 0.993 | 0.951 | 0.0001 |
| | R1 | 0.510 | 18 : 0 | 0.978 | 0.885 | 0.0001 |
| | R4 | 0.577 | 4 : 5 | 0.999 | 0.940 | 1 |
| The same with `crossingWeight` 0.5 and `turnWeight` 2 | ink | 0.514 | 18 : 0 | 0.995 | 0.953 | 0.0001 |
| | R1 | 0.463 | 18 : 1 | 0.976 | 0.885 | 0.0005 |
| | R4 | 0.631 | 4 : 6 | 0.999 | 0.934 | 1 |

- **The verdict: no change of the default.** R4 drops on 5 of 151 inputs (3.3%), and the limit is 2%, thus 3 inputs.
- `ink-first-turn-1` holds each other part of the gate on fresh seeds. The routes move on 111 of 151 inputs (74%).
- The 5 drops are all in the family `sparse-long`, which has long edges and routes with few turns. There R4 goes up on 10 of 10 boards. One board goes from 0.342 to 0.460 half turns.
- On the same 10 boards, the drawn ink goes down by 0.2% to 12%, and the crossings go down by 3% to 26%. So this is a trade between the measures, not noise.
- The start plan with no search also has 7 drops of R4 on these seeds. Thus the limit of 2% is stricter than the difference between search and no search.
- On the dense window of 500 boxes, the default makes few moves, and the ink of the three scores is the same to 0.001%.

A user can set the options of `ink-first-turn-1`: `crossingWeight` 0.3, `turnWeight` 1, `inkBase` `first`, `stretchWeight` 0.25, `ambiguityWeight` 0.25 and `angleWeight` 0.125.
The gate leaves one question: a default that gets less ink and fewer crossings for more turns on boards with long edges. That is a choice between measures, and no run can answer it.

To repeat the gate, start each shard, then make the report:

```sh
cd packages/core
node scripts/search-objective.ts --variants "$V" --first-seed 6 --dense 500 --time-repeats 0 --shard 1/16 --out s1.jsonl
node scripts/search-objective.ts --variants "$V" --first-seed 6 --dense 500 --time-repeats 0 --records s1.jsonl,s2.jsonl
```

## What the choosers optimize

Some strategies make more than one output and keep the best one. This section reads the goal of each one from its code, and it tests one part of that goal: the count of the crossings.

| Strategy | What it chooses | Its goal | How it counts a crossing |
|---|---|---|---|
| `board-portfolio` | one of the settings of its list | the rank of the crossings, of the median detour (R5) and of the ink saved (B1), each with the weight 1 | drawn, or pairs with `crossingCount` |
| `crops` | one of the settings of its list, on windows of the board | the score of `board-portfolio` | drawn, or pairs with `crossingCount` |
| `fireflies` | two options of `shared` | crossings per edge, plus the median detour minus 1, minus the ink saved | drawn, or pairs with `crossingCount` |
| `search` | the plan of the highways | ink saved, bundle stretch, ambiguity and merge angle. Crossings and turns have a weight of 0 by default | drawn, or pairs with `crossingCount` |
| `adam` | its own output or the output of `shared` | no more breaks of a hard rule, and no more crossings than `shared` | drawn, or pairs with `crossingCount` |
| `tracing` | one of the settings of its list | the 0.95 quantile of the load of an edge: crossings, merges, splits and bends | pairs |
| `curriculum`, `preferences` | one route of a pool for each edge | the crossings, the lanes, the angles and the detour of the pairs of routes | pairs |
| `choice` | one of the settings of its list, with no trial | the winner of `board-portfolio` on the nearest made-up boards. Its table is empty, so it has no data to choose with yet | as `board-portfolio` |

### One shared line counts two times

A drawn crossing is one place where two lines cross. When five routes share a line and cross a line of four routes, the drawn count is 1. The count of the pairs is 20.
Thus a shared line lowers the drawn count, and it also raises the ink saved. A goal with both of them rewards the same shared line two times.

The option `crossingCount` picks the count. The value `drawn` is the default and keeps each output. The value `pairs` does not change when two routes share a line.

### The result on screen-v1

The module `scripts/screens/chooser-count.ts` runs each chooser with the two counts on the 14 boards of `screen-v1`. Each value is the sum over the boards. The strategy `search` has a `crossingWeight` of 0.3 here.

| Strategy | Boards that differ | Drawn crossings | Pairs that cross | Ink saved (B1) | Detour q0.95 (R5) | Bundle stretch q0.95 (B3) |
|---|---:|---|---|---|---|---|
| `board-portfolio` | 8 | 6439 → 11480 | 16273 → 14033 | 2.464 → 0.554 | 17.480 → 15.568 | 16.456 → 14.167 |
| `crops` | 8 | 6482 → 11480 | 17219 → 14033 | 2.592 → 0.554 | 18.134 → 15.568 | 17.177 → 14.167 |
| `fireflies` | 7 | 6325 → 9438 | 16791 → 14063 | 2.186 → 1.141 | 17.209 → 15.198 | 16.198 → 14.264 |
| `search` | 5 | 10009 → 10145 | 13999 → 13979 | 1.341 → 1.277 | 15.483 → 15.482 | 14.060 → 14.047 |
| `adam` | 6 | 6936 → 6947 | 16065 → 16061 | 1.821 → 1.819 | 16.517 → 16.639 | 15.310 → 15.484 |

- With `pairs`, `board-portfolio` has fewer pairs that cross on each of the 8 boards that differ. Its routes are also shorter. It loses most of the shared ink.
- The two counts do not disagree on a small detail. They pick different kinds of drawings: many shared lines, or many short single lines.
- `search` and `adam` change little. Their other terms and checks decide first.

### The decision

- The default stays `drawn` for each chooser. This library draws highways, and a reader sees the drawn lines. The drawn count agrees with R1, the measure of the screens.
- A caller whose readers follow single edges sets `crossingCount` to `pairs`.
- The score with `drawn` holds a hidden weight for shared lines. A caller that wants the drawn count with a smaller reward sets the option `ink` of `board-portfolio` below 1.
- These sums come from one set of 14 boards. They tell what the choosers do. They are not a gain test, so no verdict changes.

## Nine operators from the catalog

These nine ideas had no code. Each one has an operator of its step, by its key. `UNSCREENED_STRATEGIES` holds them, so no default race, chooser or page offers them.

| Idea | Key | What it does | How it differs from the idea |
|---|---|---|---|
| WILD-004 | `plugs/spill` | A side holds a limited number of plugs. The plugs with the lowest cost move to the next side | None |
| NAT-032 | `plugs/golden` | The plugs of a side take the places of the golden ratio, in the order of their arrival | The default is the order of the arrival, so a new edge moves no old plug. The option `order: "angle"` sorts by the angle |
| WILD-008 | `group/lines` | The nodes go along a Hilbert curve, and the best line breaks make the groups | It makes the tree from the leaves up, with one pass of line breaks for each level |
| NAT-033 | `group/foam` | The cells of equal size relax to their centers, as the cells of a foam do | The capacity has no tolerance, and the cost has no term for the edges |
| NAT-039 | `group/sorting` | A node takes the label of its neighbours when that lowers the adhesion energy | It accepts only moves that lower the energy (the temperature 0) |
| WILD-011 | `levels/ladder` | The line breaks pick the depths whose sizes make an even ladder of scales | The number of levels is free, and the budget is a cost of each level |
| WILD-013 | `levels/frontier` | Each level opens the most useful groups until its budget is empty | The budgets grow by a fixed ratio |
| WILD-017 | `room/fill` | The free growth fills the lowest gaps first, as water does | None |
| NAT-042 | `room/remodel` | A gap with a high load grows, and a gap with a low load shrinks | It uses the whole budget of the area |

### The result on screen-v1

The module `scripts/screens/catalog-operators.ts` starts the screen. Each value is the sum over the 14 boards. The columns `higher` and `lower` count the boards against the baseline.

| Operator | Baseline | Measure | Baseline → operator | Higher | Lower |
|---|---|---|---|---:|---:|
| `spill` | `facing` | crossings (R1) | 11484 → 11588 | 5 | 1 |
| | | plug spacing q0.05 (R11) | 2.338 → 2.475 | 9 | 0 |
| `golden` | `facing` | crossings (R1) | 11484 → 12725 | 14 | 0 |
| | | plug spacing q0.05 (R11) | 2.338 → 7.267 | 14 | 0 |
| | | plug angle (R10) | 83.508 → 111.583 | 3 | 0 |
| `lines` | `quadtree` | share of the cut edges (G2) | 6.579 → 6.903 | 8 | 6 |
| | | overlaps of the groups | 142 → 122 | 5 | 8 |
| `foam` | `kd` | silhouette (G4) | 4.450 → 4.412 | 6 | 6 |
| | | overlaps of the groups | 143 → 236 | 7 | 4 |
| `sorting` | `cut` | share of the cut edges (G2) | 5.896 → 5.688 | 6 | 7 |
| | | overlaps of the groups | 190 → 363 | 11 | 1 |
| `ladder` | `depths` | spread of the level ratio (Z5) | 4.338 → 2.578 | 1 | 8 |
| | | link agreement (Z9) | 89.219 → 112.301 | 6 | 3 |
| `frontier` | `depths` | spread of the level ratio (Z5) | 4.338 → 5.036 | 9 | 5 |
| | | level links through a box (Z3) | 14 → 79 | 3 | 1 |
| `fill` | `routes` (room) | area (M1) | 18.633 → 17.124 | 1 | 7 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | mean move of the boxes (M3) | 77.642 → 47.004 | 4 | 8 |
| `remodel` | `routes` (room) | area (M1) | 18.633 → 17.564 | 5 | 6 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | mean move of the boxes (M3) | 77.642 → 52.325 | 7 | 7 |

- `ladder` has the clearest gain: the steps between the zoom levels are more even on 8 boards. Its level links agree less with the routes.
- `golden` does what it promises for the spacing. The plugs then sit in an order that does not follow the edges, so more routes cross on each board.
- `spill` changes few sides, because few sides of these boards are full. A board with large fans is the correct test for it.
- `foam` and `sorting` overlap more than their baselines. `sorting` cuts fewer edges than `cut` on 7 boards and more on 6.
- `frontier` opens the groups at different depths, so its ladder is less even and more level links go through a box.
- `fill` and `remodel` take less area than `routes` at the same limit. They also move the boxes less, and no lane goes through a box with any of the three.
- The room rows are from the read of 2026-12-24. The section "A correction of the room numbers" gives the reason.

No operator gets a verdict here. The sums come from one set of 14 boards, and no gain test ran. The idea records hold the stage `screened`.

## Thirteen more operators from the catalog

These ideas had a full rule in their records, and no code. The steps with the largest gaps came first: `room`, `curve`, `group`, `plugs` and `levels`.
Each one is in `UNSCREENED_STRATEGIES`, with tests of its rule. Its idea has the stage `screened` from the first read below. [The local screens](#the-local-screens-of-core-0232) give the verdict on the larger sets.

| Idea | Key | What it does | How it differs from the idea |
|---|---|---|---|
| EDA-018 | `room/rudy` | The wire of each link spreads evenly over the box of the link, and a gap needs the lanes of its peak or its mean | The demand of a gap is the peak or the mean along the gap, not an integral on a grid |
| NAT-006 | `room/desire` | The straight lines of the edges with a long detour open the gaps that they cross, inside an area budget | None |
| RULE-033 | `room/sandpile` | A place with more lanes than its limit topples, and its lanes go to the two places next to it | A place has two neighbours, the gaps next to it on its axis, not four |
| EDA-051 | `room/prices` | The price of a gap is the share of its lanes that do not fit. The highest prices open first | The prices come from a new count of the lanes in each round, not from the router |
| EDA-027 | `curve/schematic` | A dynamic program gives a path with few legs in 4, 6 or 8 directions | It sees one route at a time, so it does not keep the sides of the other routes |
| EDA-024 | `curve/pegs` | A band goes tight around round pegs at the box corners, with arcs and tangents | The curve sees one route, so the lanes of a bundle have no concentric arcs |
| RULE-007 | `curve/rod` | The bending energy of an elastic rod goes down, and a projection keeps the clearance | The energy is the sum of the squared second differences, with no term for the stretch |
| WILD-044 | `curve/pick` | Each route tries four curves, and a score of three measures picks one | The score has C3, the variation of the curvature and C8. Each curve type keeps out of the boxes itself (C7) |
| WILD-009 | `group/vote` | Four grouping rules vote on each pair of neighbours, and the pairs with the most votes merge first | The voters are four fixed rules, and each one has a weight |
| WILD-007 | `group/corridors` | Two nodes are similar when their edges use the same cells of the board | The ways come from `levelLinks`, not from a full routing |
| WILD-006 | `plugs/diagonal` | The edges near 45 degrees leave from a corner of the box | The plug sits on the corner, with no inset |
| EDA-037 | `levels/simplify` | The links of the far levels lose the points below a tolerance that doubles with each level | Only the links of the levels lose points. The routes do not change |
| WILD-012 | `levels/medoid` | A link takes the route with the least sum of the Fréchet distances to the other routes of its edges | It has no option for the route with the most shared length |

The module `scripts/screens/catalog-operators.ts` holds the 13 predictions. They are from before the first run. The workflow `Screen` runs it for each step.

### The first numbers of the thirteen

The table comes from a short run on 6 boards of the families `tiny-uniform` and `small-clustered`. Each value is a median over the boards. It shows the direction only, and the screen in CI decides.

| Operator | Measure | Baseline | Operator |
|---|---|---:|---:|
| `diagonal` | mean turn | 0.548 | 0.469 |
| | crossings for each edge | 3.140 | 3.175 |
| `vote` | share of the cut edges (G2) | 0.512 (`cut`) | 0.383 |
| `corridors` | share of the cut edges (G2) | 0.512 (`cut`) | 0.379 |
| `pegs` | bending (C3, median) | 20.8 (`arc`) | 22.3 |
| `rod` | bending (C3, median) | 32.9 (`smooth`) | 39.1 |
| `schematic` | bending (C3, median) | 20.8 (`arc`) | 90.0 |
| `pick` | bending (C3, median) | 20.8 (`arc`) | 20.8 |

- `rod` bends more than `smooth` here, against its prediction.
- `rudy` does not hold the keep rule of its idea on 7 boards. Its ranks agree with the lanes of the routes at 0.17 to 0.70, and the rule asks 0.8.

### The first read of the catalog operators

This read has the 14 small boards of `screen-v1`, on one shared computer. It is deterministic and it has no times. Each value is the sum over the boards.
The columns `higher` and `lower` count the boards against the baseline. The modules are `catalog-operators.ts` and, for the hubs, `build-w6-hubs.ts`.
The table also has `springs` of the next section, and `auction` and the hubs of `termites` from the two waves of twelve.

| Operator | Baseline | Measure | Baseline → operator | Higher | Lower |
|---|---|---|---|---:|---:|
| `rudy` | `routes` (room) | area (M1) | 18.633 → 46.798 | 13 | 0 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | detour q0.95 (R5) | 24.237 → 21.624 | 0 | 13 |
| `desire` | `routes` (room) | area (M1) | 18.633 → 16.949 | 3 | 8 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | detour q0.95 (R5) | 24.237 → 25.056 | 12 | 1 |
| `sandpile` | `routes` (room) | area (M1) | 18.633 → 25.011 | 11 | 2 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | detour q0.95 (R5) | 24.237 → 24.580 | 5 | 8 |
| `prices` | `fill` (room) | area (M1) | 17.124 → 17.035 | 4 | 4 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | detour q0.95 (R5) | 25.217 → 24.048 | 7 | 6 |
| `springs` | `routes` (room) | area (M1) | 18.633 → 22.516 | 10 | 3 |
| | | lanes through a box (M4) | 0 → 0 | 0 | 0 |
| | | detour q0.95 (R5) | 24.237 → 24.272 | 5 | 8 |
| `schematic` | `arc` | bending (C3, median) | 206.461 → 1071.618 | 11 | 0 |
| | | length (C6) | 13.946 → 14.352 | 14 | 0 |
| | | largest distance from the route (C8) | 2.172 → 7.678 | 14 | 0 |
| `pegs` | `arc` | bending (C3, median) | 206.461 → 206.975 | 3 | 5 |
| | | length (C6) | 13.946 → 13.934 | 3 | 11 |
| | | largest distance from the route (C8) | 2.172 → 2.582 | 8 | 6 |
| `rod` | `smooth` | bending (C3, median) | 335.816 → 385.130 | 11 | 2 |
| | | length (C6) | 13.955 → 13.988 | 7 | 7 |
| | | largest distance from the route (C8) | 1.884 → 2.971 | 11 | 3 |
| `pick` | `arc` | bending (C3, median) | 206.461 → 204.623 | 0 | 4 |
| | | length (C6) | 13.946 → 13.947 | 8 | 0 |
| | | largest distance from the route (C8) | 2.172 → 3.739 | 7 | 1 |
| `vote` | `cut` | share of the cut edges (G2) | 5.896 → 4.170 | 1 | 13 |
| | | silhouette (G4) | 3.139 → 5.200 | 12 | 2 |
| | | overlaps of the groups | 190 → 137 | 3 | 7 |
| `corridors` | `cut` | share of the cut edges (G2) | 5.896 → 3.261 | 1 | 13 |
| | | silhouette (G4) | 3.139 → 5.004 | 11 | 3 |
| | | link agreement (Z9) | 87.114 → 95.146 | 10 | 4 |
| `sections-termites` | `sections` | crossings (R1) | 7961 → 6673 | 1 | 11 |
| | | ink saved (B1) | 3.494 → 3.806 | 12 | 2 |
| | | detour q0.95 (R5) | 25.662 → 25.799 | 9 | 2 |
| `diagonal` | `facing` | crossings (R1) | 11650 → 11385 | 3 | 8 |
| | | mean turn (R4) | 6.354 → 5.191 | 0 | 11 |
| | | tight share (R8) | 2.846 → 2.921 | 4 | 3 |
| | | breaks of `no-pass-through` | 239 → 203 | 0 | 3 |
| `auction` | `facing` | crossings (R1) | 11650 → 11964 | 8 | 5 |
| | | plug spacing q0.05 (R11) | 2.298 → 5.571 | 14 | 0 |
| | | breaks of `no-pass-through` | 239 → 258 | 3 | 0 |
| `simplify` | `depths` | level links through a box (Z3) | 14 → 14 | 0 | 0 |
| | | link agreement (Z9) | 87.402 → 88.088 | 4 | 8 |
| `medoid` | `depths` | level links through a box (Z3) | 14 → 14 | 0 | 0 |
| | | link agreement (Z9) | 87.402 → 72.552 | 0 | 14 |

- `diagonal`, `vote`, `corridors` and `medoid` have the clearest gains. Each one is better on 11 boards or more in the measure of its prediction.
- The predictions of `rudy`, `desire`, `prices`, `rod` and `medoid` are not met. `medoid` lowers the link agreement by 17%, and its prediction is 50%.
- `rudy`, `sandpile` and `springs` take more area than `routes`. No lane goes through a box with `routes` on this set, so more area buys nothing here. `rudy` also has a lower detour.
- `prices` and `fill` have the same limit of the area, and their areas are within 1%.
- The room rows are from the read of 2026-12-24, as the next section tells.
- The hubs of `termites` give 16% fewer crossings and 9% more saved ink in the router `sections`. The detour does not fall.
- The keep rules of the ideas name larger boards, so no idea is kept or dropped here. The records hold the stage `screened`.

### A correction of the room numbers

The first reads of the room operators had a fault in the screen, and this file held its numbers until 2026-12-24.

- A whole strategy with a room step returns new boxes with its routes. The screen compared those routes with the boxes of the input.
- So a lane through the old place of a box was a fault (M4), and each moved plug broke the rule `ends-at-plugs`. The area (M1) also came from the old boxes.
- On the packed grid board, the old read gave 106 lanes through a box and 129 ends away from their nodes. The correct count is 0 for the two.
- The measures of the routes and the hard rules read the board of the output. M2, M3 and M5 compare that board with the input. The test `moved-board.test.ts` holds this.
- The change has an effect only on a strategy that moves the boxes. No built-in whole strategy moves them, and the records of `pipeline` are the same before and after.
- The claim "fewer lanes in a box for more area" of `rudy`, `sandpile` and `springs` came from the fault. The detours (R5) and the moves (M3) of the old read were correct.

### The ideas with no operator

Each idea of the steps `room`, `curve`, `group`, `plugs` and `levels` has a read or a reason since 2026-12-25. No record of these steps has the stage `cataloged`.

[A later section](#the-last-ten-ideas-of-these-steps) has the last ten ideas. Some of them are options or helpers for a host, because the input of their step does not give what they need.

The four ideas on the lanes of a gap (`EDA-005`, `EDA-006`, `EDA-007` and `EDA-013`) are not operators of a step, but options of `gapLanes`.
[Their first read](FIELDS.md#the-lane-rules-that-follow-the-left-edge) is in the note of the other fields.
Three more ideas came after that. [A later section](#a-market-badges-and-a-river) has their operators.
Two ideas came on 2026-12-24. `RULE-053` is the operator [`levels/gate`](#a-gate-on-the-sides-of-the-links).
`EDA-036` is `dropped`, because it hides links by its definition, and the rule `counts-sum` forbids that. Its field `barred` holds the rule and the reason.

## Three more operators: cracks, anchor and spots

These three ideas had no code. Each one is in `UNSCREENED_STRATEGIES`, with tests of its rule and a prediction in `catalog-operators.ts`.

| Idea | Key | What it does | How it differs from the idea |
|---|---|---|---|
| NAT-029 | `group/cracks` | Each split follows the cheapest crack through the gaps between the boxes | The crack takes one place in each band of the section, on a grid of 24 bands and 64 places. A dynamic program gives the least cost on this grid |
| RULE-045 | `levels/anchor` | Each link of a level moves toward the link of its parents in the level before it | The own way of the link stands for the energy of the rules. Thus the least value has a closed form |
| NAT-040 | `group/spots` | The spots of a reaction-diffusion pattern are the hubs, and each node goes to the nearest spot | Each section runs the reaction on its own grid of 32 cells. So a deeper level gets a smaller spacing with no ladder of ranges. A section has 8 spots or fewer |

### The first read of the three

This read has the 14 boards of `screen-v1`, on one shared computer. It has no times. Each value is the sum over the boards.

| Operator | Baseline | Measure | Baseline → operator | Higher | Lower |
|---|---|---|---|---:|---:|
| `cracks` | `cut` | share of the cut edges (G2) | 5.896 → 5.558 | 3 | 10 |
| | | overlaps of the groups | 190 → 154 | 5 | 7 |
| | | level links through a box (Z3) | 179 → 107 | 0 | 6 |
| | | link agreement (Z9) | 87.114 → 62.130 | 6 | 8 |
| `anchor` | `depths` | level links through a box (Z3) | 14 → 14 | 0 | 0 |
| | | link agreement (Z9) | 87.402 → 87.183 | 5 | 6 |
| `spots` | `cut` | share of the cut edges (G2) | 5.896 → 7.300 | 12 | 2 |
| | | overlaps of the groups | 190 → 212 | 9 | 5 |
| | | spread of the level ratio (Z5) | 6.211 → 9.134 | 13 | 1 |
| | | level links through a box (Z3) | 179 → 266 | 6 | 1 |
| | | link agreement (Z9) | 87.114 → 61.934 | 2 | 12 |

- `cracks` cuts fewer edges than `cut` on 10 boards. Its level links go through 40% fewer boxes, and no board has more of them.
- The option `turns: 0` gives straight cracks. On a board with two groups that fit into each other, the straight crack cuts edges and the bent one cuts none.
- `anchor` changes the two measures of the screen by less than 1%. No measure of the screen reads the distance between two levels in sequence, so the gain of its idea has no value here.
- The boxes stop many moves of `anchor`. On `small-clustered`, the distance of the links from their parents falls by 11%.
- `spots` is worse than `cut` on each measure of its idea. It cuts more edges on 12 boards, and the spread of the level ratio rises on 13.
- The two rises of the overlaps and of the spread are against the prediction. The keep rule of NAT-040 fails on this set, and a larger set decides.

## Four room operators that move single boxes

A room strategy gave the widths of whole gaps only. A gap also has the optional field `moves`, with one shift for each box. A strategy with `moves` leaves the far boxes in their places.
The four ideas are in `UNSCREENED_STRATEGIES`, with tests of their rules and a prediction in `catalog-operators.ts`.

| Idea | Key | What it does | How it differs from the idea |
|---|---|---|---|
| WILD-019 | `room/squeeze` | The lanes of a gap move closer, down to a floor. The gap opens only for the lanes that do not fit at the floor | It has one floor for the board |
| EDA-039 | `room/displace` | Each box moves by the least amount that gives each pair of facing boxes the room of its lanes | A projection on the constraints solves the least squares, one axis at a time |
| WILD-020 | `room/seams` | Width goes in along a path that crosses the crowded gaps and no box | The path goes over the lines where the boxes start, not over cells |
| WILD-021 | `room/gusset` | A gap opens near the place of its need, and the shift fades along the gap | A pass after the shift pushes apart each pair that is too near, so no full line opens |

### The first read of the four

The packed grid board is the board of the keep rules. The limit of the area is off here, and the tests of the operators hold these values.

| Operator | Area (M1) | Mean move of the boxes (M3) | Lanes through a box (M4) | Route separation (R12) |
|---|---:|---:|---:|---:|
| `routes` | 1.504 | 196.7 | 0 | 0.450 |
| `squeeze` | 1.313 | | 0 | 0.744 |
| `displace` | 1.413 | 70.6 | 0 | |
| `seams` | 1.397 | 160.9 | 0 | |
| `gusset` | 1.438 | 160.4 | 0 | |

The next table has the 14 boards of `screen-v1`, on one shared computer, with the area limit 1.25. It has no times. Each value is the sum over the boards.

| Operator | Baseline | Measure | Baseline → operator | Higher | Lower |
|---|---|---|---|---:|---:|
| `squeeze` | `routes` (room) | area (M1) | 18.633 → 18.505 | 0 | 8 |
| | | mean move of the boxes (M3) | 77.642 → 76.222 | 1 | 7 |
| | | route separation (R12) | 5.098 → 5.069 | 5 | 3 |
| | | detour q0.95 (R5) | 24.237 → 24.368 | 8 | 0 |
| `displace` | `routes` (room) | area (M1) | 18.633 → 14.905 | 0 | 13 |
| | | order faults (M2) | 1768 → 4298 | 4 | 9 |
| | | mean move of the boxes (M3) | 77.642 → 2.163 | 0 | 13 |
| | | detour q0.95 (R5) | 24.237 → 19.087 | 10 | 3 |
| `seams` | `routes` (room) | area (M1) | 18.633 → 15.260 | 0 | 13 |
| | | order faults (M2) | 1768 → 1658 | 4 | 9 |
| | | mean move of the boxes (M3) | 77.642 → 12.977 | 3 | 10 |
| | | detour q0.95 (R5) | 24.237 → 19.663 | 10 | 3 |
| `gusset` | `routes` (room) | area (M1) | 18.633 → 15.084 | 0 | 13 |
| | | order faults (M2) | 1768 → 5327 | 6 | 6 |
| | | mean move of the boxes (M3) | 77.642 → 6.796 | 0 | 13 |
| | | detour q0.95 (R5) | 24.237 → 19.607 | 10 | 3 |

- No lane goes through a box with any of the four, or with `routes`. No arm breaks a hard rule.
- The large falls of M3 are not all a gain of the rules. Most boards of this set are loose, and `routes` opens whole gaps there between boxes that do not face each other.
- The detour rises on 10 boards with each of the three rules that move single boxes. The falls on the 3 other boards are larger, so the sum falls.
- `displace` holds the keep rule of EDA-039 on the packed grid board: the boxes move 64% less, and the area is smaller. Without the move of the board as a whole, they move 31% less.
- `squeeze` takes 13% less area there. Its keep rule also asks a route separation below 0.05. `squeeze` has 0.744 and `routes` has 0.450, so the rule fails.
- `seams` reaches no lane in a box below the area 1.50, but it has order faults. `gusset` moves the boxes 18% less, and its rule asks 30%.
- The prediction of more order faults for `seams` is not met on the sum. The other predictions are met.
- With an area limit, `displace` and `seams` leave 5 routes on the set with no way in the graph. `routes` leaves none.

## A grouping rule that keeps the old groups

The rule `group/incumbent` is WILD-010. Each node picks the neighbour group with the best payoff: its edges into the group, minus a cost for each other node in it.
The option `previous` takes the board and the tree of groups before an edit. Then the old group of a node pays a bonus. The rule finds a node by its id, so nodes can come and go.

Two reads show the effect of the old groups. The stability (G9) is the adjusted Rand index of the groups before and after an edit. The test of the rule holds these values.

| Read | `incumbent` with no old groups | With old groups, bonus 0 | With old groups, bonus 2 |
|---|---:|---:|---:|
| one move of a node, 5 seeds of `mid-clustered`, least stability | 0.922 | 1.000 | 1.000 |
| 60 edits in sequence on `small-clustered`, mean stability | 0.785 | 0.982 | 0.999 |
| 60 edits in sequence on `small-clustered`, least stability | 0.292 | 0.865 | 0.917 |
| 60 edits in sequence on `small-clustered`, share of cut edges at the end | 0.715 | 0.680 | 0.715 |

- The keep rule of WILD-010 is met, and its test is weak. On 9 of the 10 seeds, the rule keeps each group also with no old groups.
- The largest part of the gain comes from the start at the old groups. The bonus adds the rest, and it stops a few moves that cut fewer edges.

The next table has the 14 boards of `screen-v1`, with no old groups. Each value is the sum over the boards.

| Operator | Baseline | Measure | Baseline → operator | Higher | Lower |
|---|---|---|---|---:|---:|
| `incumbent` | `cut` | share of the cut edges (G2) | 5.896 → 5.147 | 2 | 11 |
| | | silhouette (G4) | 3.139 → 2.660 | 2 | 12 |
| | | overlaps of the groups | 190 → 641 | 12 | 0 |
| | | stability after an edit (G9) | 12.383 → 10.782 | 2 | 10 |

- The two parts of the prediction are met: fewer cut edges, and more overlaps. The payoff has no term for the shape of a group, so its groups overlap 3 times as often.
- Thus the rule fits a host that has the old groups. For a new drawing, `cut` gives tighter groups.
- The screen gives a rule no old groups, so its G9 does not show the gain of the idea.

## Two ways to draw the lanes of a bundle

The curves `curve/glide` (WILD-041) and `curve/optical` (WILD-043) are the curve `highway` with one change each. Both need the lanes of the board, so they give a lone route the curve of `arc`.

- `glide` changes the S curve where a lane joins or leaves a bundle. Its length is `max(length, slope · shift)`, so a large shift does not bend more than a small one.
- `optical` puts the lanes a little farther apart at the middle of a bend. The factor is `1 + gain · s / R`, for the lane spacing `s` and the bend radius `R`. On the legs, the lanes keep their spacing.

The screen draws one line for each edge, so it does not show lanes. `benchHighways` reads the lanes instead, with the router `shared-all`, the lane spacing 4 and a bundle width of 16 at most.

| Board | Curve | Median peak curvature of the S curves | Largest peak | Lane distance to spacing, mean | R12 of the curves | Arcs below the smallest radius |
|---|---|---:|---:|---:|---:|---:|
| `case-many-groups` | `highway` | 0.0833 | 32.0 | 0.9997 | 75.631% | 451 |
| | `glide` | 0.0284 | 32.0 | 1.0023 | 76.130% | 452 |
| | `optical` | 0.0833 | 32.0 | 1.0337 | 75.461% | 450 |
| `case-dense-groups` | `highway` | 0.0833 | 12.8 | 1.0020 | 50.367% | 413 |
| | `glide` | 0.0308 | 12.8 | 1.0020 | 50.631% | 411 |
| | `optical` | 0.0833 | 12.8 | 1.0610 | 50.205% | 413 |
| `case-hub-chain` | `highway` | 0.0833 | 1.6 | 1.0004 | 78.642% | 33 |
| | `glide` | 0.0139 | 1.6 | 1.0002 | 78.489% | 31 |
| | `optical` | 0.0833 | 1.6 | 1.0619 | 78.646% | 33 |
| `small-clustered` | `highway` | 0.0833 | 19.9 | 0.9999 | 54.141% | 218 |
| | `glide` | 0.0284 | 19.9 | 0.9999 | 54.198% | 216 |
| | `optical` | 0.0833 | 19.9 | 1.0042 | 54.002% | 218 |

R12 is the share of the ink that is nearer than 3.9 to a parallel lane. It is high for all curves, because a bundle with more than 5 lanes has less than 4 between its lanes.

- The keep rule of WILD-041 is not met. The largest peak does not fall, because that S curve is on a leg with no room for a longer one. The median peak falls by 63% to 83%.
- The default lengths of `glide` are the largest ones of the idea, and the read came before that choice. With the lengths 8 and `4 · shift`, the median peak falls by 3% on `case-many-groups`.
- The keep rule of WILD-043 is met, with a very small effect. R12 falls on 3 of 4 boards, by 0.3% of its value or less.
- The first version of `optical` made 84 more arcs too small on `case-many-groups`, and 6 breaks of the tangent. An inner lane then started its arc past the half of its leg. In this version, the extra space shrinks until each arc fits.
- No number here tells if the lanes look more even. That needs a study with readers.

## A market, badges and a river

These three ideas needed more than the input of their step gives. Each one is in `UNSCREENED_STRATEGIES`, with tests of its rule and a prediction in `catalog-operators.ts`.

| Idea | Key | What it does | How it gets its input |
|---|---|---|---|
| WILD-018 | `room/market` | Each place of a gap has a price for its width. The links go around the costly places, and the prices move until the width meets the demand | It routes the links itself, on the corners of the boxes, in some rounds with new prices |
| EDA-042 | `room/badges` | A short shared line with no free place for its count badge opens its gap | `placeBadges` gives each badge a place, or tells that there is none |
| EDA-016 | `curve/river` | The lanes that go on from one bundle to the next one change their places in one shift, at one distance | `highwayCurves` finds the lanes with the same two segments and gives them the same two arc centers |

### The first read of the market

The reads are against `room/routes`, with no limit of the area. The tests of the operator hold the values of the packed grid board.

| Board | Area with `routes` | Area with `market` |
|---|---:|---:|
| `packed-grid` | 1.504 | 1.410 |
| `nested-grid` | 1.611 | 1.492 |
| `case-dense-groups` | 3.693 | 3.261 |
| `case-many-groups` | 1.339 | 1.114 |
| `case-hub-chain` | no change | no change |
| `tiny-uniform` | 1.278 | 1.263 |
| `small-clustered` | 2.084 | 1.881 |
| `grid-400` | 2.692 | 1.113 |
| `mid-uniform` | 28.1 | 26.6 |
| `mid-clustered` | 23.7 | 22.4 |

- The area falls on 9 of 10 boards. On the packed grid board, the mean detour goes from 1.321 to 1.327.
- The keep rule of WILD-018 gives no answer there, because no lane goes through a box at any growth (M4 is 0). So the read of the same area decides.
- At the same area, there is no gain. `routes` with `maxGrowth` 0.21 has the area 1.412 and the route separation 0.557. `market` has the area 1.410 and the route separation 0.588.
- The cause is the order of the steps. The router after the room does not see the prices, so its lanes go back to the costly places.
- `market` takes 11 s on a board of 1,000 nodes, and the idea says 5 s.

### The first read of the badges

`measureBadges` is the measure `P1`. It counts the badges that cover a box, another badge or a crossing. The baseline puts each badge at the middle of its line, with the router `shared-all` and badges of 16 units.

| Board | Badges on a box at the middle, given board | The same after `routes` | With `placeBadges` |
|---|---:|---:|---:|
| `case-dense-groups` | 49 of 159 | 12 of 124 | 0 |
| `case-many-groups` | 55 of 92 | 26 of 86 | 0 |
| `packed-grid` | 60 of 79 | | 0 |
| `nested-grid` | 171 of 225 | | 0 |

- `placeBadges` meets the first part of the keep rule by its construction. A line with no free place goes to the list `missing`, and it gets no badge.
- After `routes`, 1 of 124 lines has no free place on `case-dense-groups`, and 2 of 86 on `case-many-groups`. On the given boards, it is 5 of 159 and 25 of 92.
- `room/badges` gives the same area as `routes` on each case board, so the second part of the rule holds (M1 rises by 0%).
- The prediction of fewer lines with no place is not met. The gaps of `routes` are already as wide as a badge, or a crossing is in the way, and no width moves a crossing.
- `placeBadges` takes 0.3 to 6 ms on these boards.

### The first read of the river

The router is `shared-all`, the lane spacing is 4, and a bundle has a width of 16 at most. `measureMerges` reads the distance between two lanes at the ends of the bundles.
A sample is an error when the distance is below 95% of the gap of the two lanes.

| Board | Errors of the pairs that go on together | Errors of all pairs | Crossings of the lanes at the ends | R12 of the curves | Arcs below the smallest radius |
|---|---:|---:|---:|---:|---:|
| `case-dense-groups` | 4992 → 2166 | 10304 → 7540 | 865 → 775 | 56.308% → 55.970% | 413 → 442 |
| `case-hub-chain` | 534 → 50 | 938 → 466 | 91 → 90 | 78.597% → 78.733% | 33 → 40 |
| `case-many-groups` | 4583 → 1703 | 7702 → 5055 | 686 → 631 | 77.986% → 78.252% | 451 → 452 |

R12 has another limit than the table of the section on the two ways to draw the lanes. Compare it only inside one row.

- The errors of the pairs that go on together fall by 57% to 91%, so these pairs meet the 50% of the keep rule. R1 does not change, because no route changes.
- Over all pairs, the errors fall by 27% to 50%. So the rule fails on `case-many-groups`, its board. The other errors are pairs that part at the end of the bundle, and legs with no room for a shift.
- The samples below 75% of the gap rise a little, for example from 2977 to 3165 on `case-many-groups`.
- The river draws the lanes from one bundle to the next one only. The part of the idea on `k` lanes that meet `k` plugs has no code.

The screen draws one line for each edge, so it does not show this gain. No gain test ran for the three operators.

## A gate on the sides of the links

RULE-053 is the operator `levels/gate`. It is in `UNSCREENED_STRATEGIES`, with tests of its rule and a prediction in `catalog-operators.ts`.

- The discrete choice of a level link is its two sides: the side that it leaves, and the side that it goes to.
- The old choice is that of the link between the parents of its two items. With the option `previous`, it is that of the same link in the drawing before an edit.
- The link keeps its old sides when a way from them is at most `1 + margin` times as long as its own way. The way goes through no more boxes.
- The idea speaks of the highway of an edge. The step `levels` starts after the routes, so this operator has the same test on the sides of the links.

### The first read of the gate

The screen has the 14 boards of `screen-v1`, on one shared computer, with no times. Each value is the sum over the boards.

| Operator | Baseline | Measure | Baseline → operator | Higher | Lower |
|---|---|---|---|---:|---:|
| `gate` | `depths` | level links through a box (Z3) | 14 → 14 | 0 | 0 |
| | | link agreement (Z9) | 87.402 → 87.225 | 3 | 4 |
| | | length of the level links | 1,555,609 → 1,520,372 | 0 | 7 |

The second read moves one box by 8 or 32 units and draws the board again. It has five boards: `nestedGridBoard`, `small-clustered` and the three case boards.
Each board gives 16 moves or a few more for each distance. A flip is a link with a different side in the two drawings.

| Margin | Flips of `depths` | Flips of `gate` | Change |
|---:|---:|---:|---:|
| 0.1 | 217 | 152 | -30% |
| 0.5 | 217 | 137 | -37% |

- The keep rule asks for 50% fewer flips, so the gate does not meet it. In the other flips, the old sides have no free way, or their way is longer than the margin permits.
- Each flip is on `small-clustered` or `case-dense-groups`. The other three boards have no flip in the two strategies.
- The rule names `nestedGridBoard` with a move of 1 unit. No link of that board flips after such a move, with or without the gate.
- A kept way is not longer than the own way in the sum. The way from a kept side leaves at the point nearest to the other box, and `depths` leaves at the middle.

## The last ten ideas of these steps

Ten ideas had no operator, because each one needs more than the input of its step gives. Each one has a build and a read, or a rule that forbids it.

| Idea | Build | What it does | How it differs from the idea |
|---|---|---|---|
| NAT-049, EDA-049 | `levels/follow` with `pass: "down"` | The link of a coarse level sets a corridor for the links of its children. A place outside the corridor has a higher price | One search with prices takes the place of the fluid and of the cluster graph. The routes exist before the levels, so the router gets no faster |
| RULE-024 | `levels/follow` with `pass: "cycle"` | One pass goes from fine to coarse, and one pass goes back | A pass moves a link only when its price falls. The idea carries a rest of an equation |
| EDA-014 | `levels/medoid` with `most: 1` | A link with one edge takes the route of that edge | The level keeps each link, because `counts-sum` asks for each edge. The idea takes the edge out of the level link |
| WILD-014 | `holdLevel` | The picked level stays until the scale leaves a dead band | It is a helper for the host, because the host picks the level |
| WILD-015 | `morphLine`, `morphShare` | A link turns into a route in small steps while the scale grows | It is a helper for the host, because the host draws the change |
| NAT-013 | `strokeLanes`, `strokeGaps` | A highway gets the width of the cube root of its count, and each gap opens for these widths | The angles of the idea are not built |
| RULE-031 | The option `levels` of `router/image` | The loss of the image is the mean over the zoom levels | The routes move, and the links of the levels do not |
| RULE-049, WILD-042 | The term `angle` of `router/rules` | A torque turns two legs toward a right angle at their crossing | It works on the routes, and not on the curves |
| EDA-040 | None | Each item gets a range of scales | The rule `counts-sum` forbids it. The field `barred` of the record has the reason |

### The first read of the levels

The record [`level-ideas`](../../packages/core/scripts/data/level-ideas/record.json) has the 14 boards of `screen-v1` and `nestedGridBoard`. It has no times. Each value is the sum over the 15 boards.
`apart` is the share of a link that is outside the corridor of the link of its parents.

| Strategy | Link agreement (Z9) | Length of the links | `apart` |
|---|---:|---:|---:|
| `depths`, the base | 91.98 | 1,751,989 | 8.643 |
| `follow` with `kappa: 0`, the control | 87.44 | 1,455,494 | 8.906 |
| `follow` with `pass: "down"` | 91.71 | 1,602,151 | 8.248 |
| `follow` with `pass: "up"` | 86.40 | 1,502,257 | 8.877 |
| `follow` with `pass: "cycle"` | 87.27 | 1,494,260 | 8.714 |
| `medoid` with `most: 1` | 81.41 | 1,742,363 | 8.544 |
| `medoid` | 76.65 | 1,715,525 | 8.358 |

- No strategy adds a link through a box or a break of a hard rule.
- With `kappa: 0`, each link takes the shortest way between any two sides of its items, with no corridor. That search alone lowers Z9 by 4.9% and the length by 17%.
- Thus most of the gain of `follow` comes from the free choice of the sides. The corridor of the pass `up` adds 1.2% to it.
- The pass `down` brings the links nearer to the links of their parents, and it gives most of the gain in Z9 back.
- The keep rules ask for a Z9 that is 20% or 30% lower. `follow` does not meet them on these boards.
- `medoid` with `most: 1` lowers Z9 by 11.5%, and its keep rule asks for 10%. It is better on 14 of the 15 boards.

### The first read of the helpers

| Idea | Read | Result | Keep rule |
|---|---|---|---|
| WILD-014 | A slow zoom path of 200 steps with 2% noise over one threshold | 6 changes of the level with no band, and 2 with a band of 0.02 to 0.1. The path needs 2 | Met for the changes. With the band 0.1, the median item falls to 0.902 of its threshold, and the rule asks for 0.909. With 0.05, it is 0.954 |
| WILD-015 | `mid-clustered`, a blend over a zoom of 2, in steps of 1% | A plain blend moves a point by 1.96u at most, and 1545 of 2935 edges go through a box at one half. With the option `clear`, the move is 6.6u and the count is 10 | Each half is met alone, and not the two together |
| NAT-013 | The routes of `shared-all` on three boards | The area falls from 2.18 to 1.21 times the packed area on `case-many-groups`. The strokes over a box fall from 66 to 15 | Met for the area. The count of the strokes is not 0 |

The reads of RULE-027, RULE-029 and RULE-031 are in the record [`image-read`](../../packages/core/scripts/data/image-read/record.json). The read of RULE-049 is in [`energy`](../../packages/core/scripts/data/rules/energy.json).
`follow` has [a screen on the three sets](#the-local-screens-of-core-0232), and no idea of this section has a run in CI. So each strategy stays outside of `STRATEGIES`, and each option is off by default.

## Two physical operators

The steps `router` and `room` had no operator for two physical ideas: stress on the bends and springs on the gaps. They are in `UNSCREENED_STRATEGIES`, as the nine operators above.

| Idea | Key | What it does | How it differs from the idea |
|---|---|---|---|
| RULE-008 | `router/stress` | The bends of `shared` move by stress majorization. Each route pulls toward its straight line, and two near bends push apart | It moves one bend at a time, with no sparse solve. A pair has no target to a box corner. The router refuses a move that brings a leg too near to a box |
| RULE-055 | `room/springs` | Each gap pushes for the room of its lanes, and one spring on each axis pulls the board together | None |

- No pass of `stress` raises the stress, because the router refuses each move that does. The bends of many routes at one point move as one bend, so a shared way stays shared.
- The target distances are 0.75 of the distances on the straight line. With the full distances, the stress of a nearly straight route is almost flat. The bends then stop far from the line.
- `springs` has no limit of the growth. The option `tension` is the price of the area: the stiffness of the board against that of one lane. `fill` and `remodel` take a limit of the area in its place.

### The result on two families

The module `scripts/screens/catalog-operators.ts` starts the screen. Each value is the sum over the 6 boards of `tiny-uniform` and `small-clustered` in `screen-v1`. [The local screens](#the-local-screens-of-core-0232) have all the boards of the three sets.

| Operator | Measure | Baseline → operator |
|---|---|---|
| `stress` against `shared` | crossings (R1) | 2072 → 2071 |
| | total turn (R4) | 3.802 → 2.357 |
| | worst detour (R6) | 8.491 → 7.690 |
| | median detour (R5) | 6.175 → 6.068 |
| | tight share (R8) | 0.210 → 2.535 |
| | ink saved (B1) | 0.744 → 0.720 |
| `springs` against `routes` at the area 1.25 | area (M1) | 7.796 → 9.017 |
| | lanes through a box (M4) | 0 → 0 |
| `springs` with the tension 4 | area (M1) | 7.796 → 7.734 |
| | lanes through a box (M4) | 0 → 0 |

- `stress` has 38% less turn and a 9% smaller worst detour, with the crossings of `shared`. It breaks no hard rule, and it is on the front of each of the 6 boards.
- Its cost is the clearance. The legs go to the distance `clearance` of a box, so more of the length is near a box.
- The rule of RULE-008 asks for the family `mid-clustered`, so it has no verdict yet.
- `springs` takes 16% more area than `routes`. With the tension 4, it takes 1% less. No lane goes through a box with any of them, so these boards do not show a gain.
- The rows of `springs` are from the read of 2026-12-24, as the section "A correction of the room numbers" tells.

## Variants through the distinctness gate

A variant is a strategy with one change. The module `src/variants` makes the variants, and `variantsOf(strategy)` gives them. A variant is not an operator of its own.
It counts only when its output differs from the output of each operator of its step on at least one board. Two variants with the same output count one time.

| Kind | Suffix | What changes | Steps |
|---|---|---|---|
| `metric` | `diamond`, `rank` | The rule sees the nodes in other coordinates: the plane turned by 45 degrees, or the place of each center on each axis | `group` |
| `neighbors` | `gabriel` | A grouping rule also reads the links of the Gabriel graph. The backbone of `venation` is that graph | `group`, `levels` |
| `neighbors` | `k4`, `k16` | Each corner links to 4 or 16 near corners, not to 8 | `router`, `highway` |
| `edge-order` | `stable`, `short`, `long` | The edges go in the order of a hash, or by their length | All steps of the gate |
| `repair` | `repair` | One repair step (RULE-046) runs after the routes | `router`, `whole` |
| `cost-term` | `links` | Each link between two corners costs 20 more (`linkCost`) | `router`, `highway` |

A strategy gets no variant when its schema refuses the value.

### The counts on screen-v1

The script `scripts/variants.ts` writes the record `scripts/data/variants/record.json`. The gate reads the hashes of the 14 boards of `screen-v1` for the 155 strategies with a key in these steps.

| Step | Operators | Variants | Distinct | Duplicates | Same as an operator |
|---|---:|---:|---:|---:|---:|
| `group` | 16 | 96 | 39 | 2 | 55 |
| `plugs` | 12 | 36 | 25 | 1 | 10 |
| `router` | 29 | 144 | 58 | 4 | 82 |
| `highway` | 78 | 316 | 133 | 6 | 177 |
| `levels` | 10 | 31 | 4 | 0 | 27 |
| `whole` | 10 | 40 | 12 | 1 | 27 |
| All | 155 | 663 | 271 | 14 | 378 |

| Kind | Variants | Distinct | Duplicates | Same as an operator |
|---|---:|---:|---:|---:|
| `metric` | 32 | 28 | 2 | 2 |
| `neighbors` | 117 | 101 | 8 | 8 |
| `edge-order` | 465 | 98 | 1 | 366 |
| `repair` | 39 | 35 | 2 | 2 |
| `cost-term` | 10 | 9 | 1 | 0 |

- Most strategies do not read the order of the edges, so 366 of 465 variants of that kind change nothing. Only `leiden` reads it in the step `group`, and only `medoid` in the step `levels`.
- The plug rules read it most: 25 of their 36 variants are distinct.
- A repair step changes something on 3 boards of 14 for the typical strategy. On the other boards it finds no break to correct, or no correction.
- The count of near corners changes the output of each router and highway plan that has the option. The variants `k4` and `k16` give 100 of the 271 distinct ones.

### The limits of the count

- Distinct means different. It does not mean better, and no screen or gain test of the variants ran.
- One board of 14 is enough. Thirteen distinct variants differ from their own operator on one board only.
- The gate compares a hash of rounded values. A small move of one route is a new output.
- The steps `curve` and `room` have no transform.

## Wave 4D (BUILD-W4D)

Wave 4D builds the next six ideas of the queue. Each one is a strategy of its step:

| Idea | Strategy | Step | Baseline |
|---|---|---|---|
| NAT-009 | `two-way` | `highway` | `shared` |
| WILD-039 | `global-order` | `highway` | `shared` |
| WILD-031 | `approval` | `highway` | `shared` |
| EDA-022 | `escape` | `plugs` | `facing` |
| WILD-048 | `crops` | `whole` | `pipeline` |
| WILD-046 | `choice` | `whole` | `pipeline` |

The screen examines each strategy alone and with three changes of its options. The modules are `scripts/screens/build-w4d*.ts`.
The verdict is the verdict over families of `scripts/screen-verdict.ts` against the baseline of the step, on the named wins of the idea.

### The design notes

- `two-way` and `global-order` keep the highways of their plan `from`. They add a lane rule to the plan, so only the lane order of each run changes.
  - `HighwayPlan.laneRule` is a new optional field. A plan with no lane rule gives the same runs as before, so the routes of each other strategy do not change.
- `two-way` puts the edges of one direction of a run side by side. With `right`, the edges against the spine go first. With `outer`, the edges along the spine take the two outer sides.
  - The option `weight` mixes the direction key with the bundle order. The value 0 gives the bundle order.
- `global-order` gives the edges one order for all the runs. The key is the Hilbert rank of the source and the target, or the pseudo-angle of the edge.
  - Sifting then moves each edge to the place with the fewest pairs that the runs put the other way. Sifting stops after 2000 edges.
- `approval` routes each edge on the corner graph. Each link of a way within `1 + eps` of the shortest way gets the approval of the edge.
  - The search of each edge stops at `1 + eps` times its first length. The pick `score` keeps the links with the most approvals, and `cover` keeps a greedy cover.
  - The kept links go to `sharedStretches`, so the corridors are the stretches that 2 or more edges share.
- `escape` routes the way of each edge between the facing plugs. The first leg after the stub gives the order of the plugs on each wall.
  - It uses the walls of `spread` and the ranges of PORT-RANGE. A fixed plug does not move, and a plug of a port with a range stays in its range.
- `crops` ranks the settings of `board-portfolio` on seeded windows of the board. Only the whole board with the pick routes in full.
  - A board with `nodes` nodes or fewer runs `board-portfolio` with the same number of settings.
- `choice` reads 9 features of the board and picks a setting by the vote of the nearest rows of `CHOICE_TABLE`.
  - The table holds made-up boards of the families only, with seeds from 100 000, outside the screen sets.
  - With an empty table, `choice` routes the first setting of the list, `shared`.
- The new strategies use the helpers of the package. These are `MinHeap` of `visibility.ts`, `rng` of `fixtures.ts`, `summarize` of the bench measures and the walls of the plugs.

### The results

The records are these runs. The runs on `screen-v2` are at `557e3ac`, and the others are at `1c6fa5a`. The two commits differ only in one line of the roadmap.

- The step `highway`: [41499056825](https://github.com/metrograph-labs/highways/actions/runs/41499056825) on `screen-v2`, [41508652642](https://github.com/metrograph-labs/highways/actions/runs/41508652642) on `screen-v3` and [41505308236](https://github.com/metrograph-labs/highways/actions/runs/41505308236) on `screen-v1`.
  - The first run on `screen-v3`, 41505228802, stopped at the limit of 15 minutes. The run 41508652642 has the limit of 45 minutes.
- The step `plugs`: [41499105575](https://github.com/metrograph-labs/highways/actions/runs/41499105575) on `screen-v2`, [41505273341](https://github.com/metrograph-labs/highways/actions/runs/41505273341) on `screen-v3` and [41505325487](https://github.com/metrograph-labs/highways/actions/runs/41505325487) on `screen-v1`.
- The step `whole`: [41499124847](https://github.com/metrograph-labs/highways/actions/runs/41499124847) on `screen-v2`, [41505291190](https://github.com/metrograph-labs/highways/actions/runs/41505291190) on `screen-v3` and [41505342707](https://github.com/metrograph-labs/highways/actions/runs/41505342707) on `screen-v1`.

The rule of the stage is the rule of wave 3G. A cell gives the label and the breadth: the families against, of 6 or of 15, and the ties.
The ratios are the paired ratios of the candidate over the baseline on `screen-v2`, as the median and the maximum. An input with a B1 of 0 for the baseline has no ratio.
The time ratio is the median time over the median time of the baseline on `screen-v2`. B5 is the lane crossings, R10 is the plug angle and R11 is the least plug spacing.

| Idea | Named wins on `screen-v1` | Named wins on `screen-v2` | Named wins on `screen-v3` | B1 ratio | B3 q95 ratio | Time | New hard-rule breaks | Stage |
|---|---|---|---|---:|---:|---:|---|---|
| NAT-009 `two-way` | B5 `no verdict` 0 of 6 (5 ties), R1 `better` 1 of 6 (3 ties) | B5 `no verdict` 1 of 6 (4 ties), R1 `better` 0 of 6 (3 ties) | B5 `no verdict` 1 of 15 (13 ties), R1 `better` 1 of 15 (8 ties) | 1.031 / 3.201 | 1.000 / 1.011 | 1.73 | 0 | `screened` |
| WILD-039 `global-order` | B5 `worse` 0 of 6 (4 ties), R1 `better` 1 of 6 (3 ties) | B5 `worse` 0 of 6 (4 ties), R1 `better` 0 of 6 (3 ties) | B5 `worse` 0 of 15 (13 ties), R1 `better` 1 of 15 (8 ties) | 1.031 / 3.201 | 1.000 / 1.011 | 1.64 | 0 | `screened` |
| WILD-031 `approval` | B1 `better` 0 of 6 (1 tie), B2 `better` 0 of 6 (1 tie), B3 `depends on the mix` 2 of 6 (1 tie) | B1 `better` 0 of 6 (1 tie), B2 `better` 1 of 6 (1 tie), B3 `no verdict` 2 of 6 (1 tie) | B1 `better` 0 of 15 (2 ties), B2 `better` 2 of 15 (2 ties), B3 `worse` 2 of 15 (3 ties) | 3.403 / 18.189 | 1.003 / 1.145 | 4.06 | 0 | `screened` |
| EDA-022 `escape` | R1 `worse` 0 of 6 (1 tie), R11 `better` 1 of 6 (0 ties), B5 `no verdict` 0 of 6 (6 ties), R10 `no verdict` 0 of 6 (5 ties) | R1 `worse` 1 of 6 (0 ties), R11 `better` 1 of 6 (0 ties), B5 `no verdict` 0 of 6 (6 ties), R10 `worse` 0 of 6 (5 ties) | R1 `worse` 3 of 15 (3 ties), R11 `better` 2 of 15 (2 ties), B5 `no verdict` 0 of 15 (15 ties), R10 `worse` 0 of 15 (14 ties) | 0.879 / 2.000 | 1.008 / 1.500 | 1.48 | 0 | `screened` |
| WILD-048 `crops` | R5 `worse` 0 of 6 (2 ties), B1 `better` 1 of 6 (1 tie) | R5 `worse` 0 of 6 (1 tie), B1 `better` 0 of 6 (1 tie) | R5 `worse` 0 of 15 (2 ties), B1 `better` 0 of 15 (2 ties) | 5.158 / 76.431 | 1.232 / 1.907 | 14.85 | 0 | `screened` |
| WILD-046 `choice` | R1 `better` 0 of 6 (3 ties), R5 `worse` 0 of 6 (4 ties), B1 `better` 1 of 6 (3 ties) | R1 `better` 0 of 6 (3 ties), R5 `worse` 0 of 6 (3 ties), B1 `better` 0 of 6 (3 ties) | R1 `better` 3 of 15 (8 ties), R5 `worse` 0 of 15 (12 ties), B1 `better` 1 of 15 (10 ties) | 1.059 / 16.625 | 1.000 / 1.309 | 1.71 | 0 | `screened` |

- No idea meets the rule of `kept`. Each idea has a named win that is not `better` on `screen-v2`, or that is `worse` on `screen-v1`.
- `two-way` and `global-order` keep the highways of `shared-ways`. Only the lane order of the runs changes.
  - Their R1 `better` against `shared` is the gain of `shared-ways`. Against `shared-ways`, R1 is a tie on each family of each set.
  - Against `shared-ways`, `two-way` gets B5 `better` on `screen-v2` and `screen-v3` with 0 families against. `global-order` gets B5 `worse`.
  - The lane order changes the routes of 21 of 60 inputs of `screen-v2` for `two-way`, and of 20 of 60 for `global-order`. The median time is 1.07 and 1.01 times `shared-ways`.
- `approval` gets B1 `better` on each set with 0 families against, and B2 `better` with 1 family against on `screen-v2`.
  - B3 q95 has no verdict on `screen-v2` and is `worse` on `screen-v3`. The guard B6 max is `worse` on `screen-v2` and `screen-v3`.
  - The median crossings of each edge are 1.288 on `screen-v3`, against 2.079 of `shared`. The median turn R4 is 0.888, against 0.545. This read has no control and no pair count, so it is no win.
  - The variants `approval-eps0.05` and `approval-budget0.5` also get B1 and B2 `better` with 0 families against on `screen-v2`. B3 has no verdict for them.
- `escape` gets R11 min `better` on each set, but R1 is `worse` on each set. R10 is `worse` on `screen-v2` and `screen-v3`, and B5 is a tie on each family.
- `crops` gets B1 `better` and R5 q95 `worse` against `pipeline`. Against `board-portfolio`, B1 is `worse` and R5 is `better` on `screen-v3`, each with 2 families against.
  - The median time is 14.85 times `pipeline` and 2.60 times `board-portfolio` on `screen-v2`.
- The table of `choice` is empty, so `choice` routes the first setting, `shared`, unless that setting breaks a hard rule. The screen does not test the learned choice.
  - Against `board-portfolio`, R1 and B1 are `worse` and R5 q95 is `better` on `screen-v2` and `screen-v3`. The median time is 0.30 times `board-portfolio`.
- The variants of each strategy get the same labels as the strategy on most named wins. No variant meets the rule of `kept`.

### The prediction of wave 4D

| Claim | Result |
|---|---|
| 1. The head of the PR passes its checks. | The CI of #255 gives the last word. |
| 2. The expected values of the digest tests do not change. | Met: no expected value changes. Each row of the other strategies in the 9 snapshots is the same as before. |
| 3. One or more of the 6 ideas is `kept`. | Not met: each of the 6 ideas is `screened`. |
| 4. Each of the 6 ideas is screened on `screen-v1`, `screen-v2` and `screen-v3`. | Met: 9 runs, one for each step and set. |
| 5. The wave adds 1300 to 5200 lines. | Met: 1854 lines in the first push, before the records of the screens. |

### The queue after wave 4D

The six ideas of the wave are built, so they leave the queue. `pnpm queue` gives these counts after the wave:

| Count | Before the wave | After the wave |
|---|---:|---:|
| rows | 186 | 186 |
| ranked ideas | 159 | 153 |
| duplicates | 9 | 9 |
| blocked ideas | 13 | 12 |
| open targets of the newest set | 78 (`screen-v3`) | 87 (`screen-v3`) |
| ideas of the back test | 73 | 79 |

- The new top 3 is `EDA-010`, `WILD-035` and `EDA-032`.
- The rank correlation of the back test goes from 0.559 to 0.522.
- The measured gains are 35.5 for WILD-031, 10.5 for NAT-009 and WILD-039, 5.5 for WILD-048, 3 for WILD-046 and 1.5 for EDA-022.

### The snapshots of the verdicts

The snapshots of the steps `highway`, `plugs` and `whole` hold the screens of this wave, with the registered strategies only. The variants are only in this section and in the idea records.
For the other strategies, each row is the same as before. The snapshots of the step `plugs` also get the first rows of `assign` (PLUG-ASSIGN), a registered strategy that had no screen.

- Over all the `better` verdicts of `screen-v1`, 34 of 112 have 1 or more families against them. Over all the `better` and `worse` verdicts, 61 of 222 have.
- Over all the `better` verdicts of `screen-v2`, 48 of 141 have 1 or more families against them. Over all the `better` and `worse` verdicts, 115 of 295 have.
- Over all the `better` verdicts of `screen-v3`, 87 of 141 have 1 or more families against them. Over all the `better` and `worse` verdicts, 163 of 290 have.

### The read of the 9 highway variants

The module `build-w4d.ts` has 9 variants of `two-way`, `global-order` and `approval`. The rows of `docs/research/verdicts/all` hold them, and the page does not.
Against `shared`, the variants read `better` on 69 of 108 rows (64 %). The other built-in strategies read `better` on 263 of 756 rows (35 %).

**What the stored rows say.** The gap is not a gain of the options:

- The 3 built-in strategies of the variants read `better` on 24 of 36 rows (67 %), with no option changed.
- Of the 69 `better` rows of the variants, 67 are also `better` for the built-in strategy of the same family.
- Each of the 72 rows of the `two-way` and `global-order` variants has the label of `shared-ways`, the plan that they start from.

**The method.** The read compares each variant with its own built-in strategy, on the same board. A second read compares it with `shared`.
The boards are the members 30 to 43 of each family of `screen-v3`: 210 boards that no screen used before. The verdict is the verdict over families, at the level 0.05.

- The named wins are B5 and R1 for `two-way` and `global-order`, and B1, B2 and B3 q95 for `approval`.
- The guards are R1, B1, B3 q95 and B6 max. The partners are the crossing pairs, `through`, the turn R4, the detour R5 q95, the ambiguity B4, the peak of B11 and the ink.
- A variant holds when one named win is `better` than its built-in strategy, and no guard and no partner is `worse`.

**The prediction, written before the run:**

1. No variant of `two-way` or `global-order` changes R1, B1, B3, B6 or a partner against its built-in strategy. Only B5 moves.
2. `global-order-p0` reads B5 `worse` than `global-order`, and `global-order-p3` is a tie.
3. `approval-eps0.05` reads B1 `worse` than `approval`, and the turn and the detour `better`.
4. `approval-budget0.5` reads B1 `better` than `approval`, and the turn `worse`.
5. `approval-cover` reads B1 `worse` than `approval`.
6. No variant holds, so no default changes.

**The result.** The read ran on 2026-12-22 on the 210 boards. The table compares each variant with its own built-in strategy. A measure that is not in the table is `no verdict`. Each strategy has 1,313 routes through a box in total.

| Variant | Boards with other routes or lanes | `better` | `worse` | Answer |
|---|---:|---|---|---|
| `two-way-left` | 30 | none | none | Keep out. It is the mirror of `right`, and B5 is equal on each board. |
| `two-way-outer` | 30 | none | B5 | Keep out. B5 goes from 72 to 993. |
| `two-way-w0.5` | 29 | none | B5 | Keep out. B5 goes from 72 to 494. |
| `global-order-angle` | 27 | none | none | Keep out. B5 is equal on each board. |
| `global-order-p0` | 32 | none | none | Keep out. B5 is equal on each board. |
| `global-order-p3` | 12 | none | none | Keep out. B5 is equal on each board. |
| `approval-eps0.05` | 178 | R1, B1, B2, pairs, B11 peak, ink | B6, R4, B4, B5 | Keep out. It is a stronger bundle, with more turns and more ambiguity. |
| `approval-cover` | 178 | B3, B6, R4, R5, B4, B5, pairs, B11 peak | R1, B1, B2, ink | Keep out. It is a weaker bundle: the median B1 is 0.469 times that of `approval`. |
| `approval-budget0.5` | 169 | B2, B3, pairs, B4, B11 peak | R1 | Keep out. It is the closest one, and the guard R1 stops it. |

- **`approval-budget0.5`.** The crossing pairs go from 137,558 to 129,389 (6 % fewer), with 1 family against. R1 goes from 40,995 to 43,128 (5 % more), with 4 families against.
  - R1 counts a crossing of two shared stretches one time, and the pairs count each route. So the two measures disagree on a bundle.
  - A new default of `budget` needs a ruling on which of the two measures is the guard. This read does not make that ruling.
- **`global-order`.** B5 is equal for each key and each number of passes. A pair of edges has one sequence in the global order, so a flip comes only from the direction of a run.
  - The options `key` and `passes` can thus not move the named win. A test holds this on one dense board.
  - B5 of `global-order` is 1,128, against 119 of `shared-ways`.
- **`two-way`.** The built-in strategy keeps its win over `shared-ways`: B5 goes from 119 to 72, with 0 families against and 13 ties. Each other measure is equal.
- **Against `shared`.** The `two-way` and `global-order` variants have the labels of `shared-ways` on each measure but B5. `approval-eps0.05` and `approval-budget0.5` read B3 and B6 `worse`.
  - `approval-cover` breaks no guard there, and B1 and the pairs are `better`. The turn, the ambiguity and the peak of B11 are `worse`, so its partners stop it.

**The prediction against the result:**

| Claim | Result |
|---|---|
| 1. Only B5 moves for `two-way` and `global-order` | Met |
| 2. `global-order-p0` reads B5 `worse`, and `p3` is a tie | Not met for `p0`: it is a tie on each board. Met for `p3`. |
| 3. `approval-eps0.05` reads B1 `worse`, and the turn and the detour `better` | Not met: B1 is `better`, the turn is `worse` and the detour has no verdict |
| 4. `approval-budget0.5` reads B1 `better` and the turn `worse` | Not met: the two have no verdict |
| 5. `approval-cover` reads B1 `worse` | Met |
| 6. No variant holds | Met |

The 9 answers are "keep out", so no default changes and the page keeps its rows. The 64 % of the stored rows comes from the choice of the 3 strategies, not from the tuning.

To make the read again, start these commands in `packages/core`. Each family gives the same output each time. The read holds no times, because the run was not in CI.

```sh
node scripts/screen.ts --set screen-v3 --members 30-43 --step highway --strategy shared-ways,two-way,global-order,approval --module scripts/screens/build-w4d.ts --no-baseline --out read.jsonl
node scripts/screen-verdict.ts read.jsonl --default approval --measures route.crossings,route.crossings.pairs,route.bundle.ink-saved
```

### The measures with no value

- The table of `choice` is empty, so the screen has no value for the learned choice of WILD-046.
- B5 is 0 at the median for `shared`, `two-way` and `global-order`, and for `facing` and `escape`. Half of the inputs or more have no lane crossing.

## Two waves of twelve ideas

These twelve ideas have code, tests and a key. The six rows from WILD-035 to EDA-010 are the first wave, and the other six rows are the second wave.
Each strategy has a verdict on the three sets. [The verdicts](#the-verdicts-on-the-three-sets) are after the first read.

| Idea | Key | What it does |
|---|---|---|
| WILD-035 | `highway/cut-streets` | A grouping cuts the board with lines. The free pieces of the lines become streets, and the edges between groups ride them |
| EDA-032 | `highway/concave-convex` | A link gets cheaper as it fills, up to its lane capacity. After that, it gets more expensive |
| RULE-051 | `highway/currents` | The edges of one direction drive a current through the free space, and their ways follow it |
| WILD-003 | `plugs/auction` | The edges of a box bid for the slots of its sides, and no two edges share a slot |
| WILD-054 | `whole/moats` | The pipeline tries a fixed list of settings, and the setting with the largest share of the most ink to save wins |
| EDA-010 | `router/rip-up` | Each round removes the worst routes and finds a new way for them |
| WILD-033 | `highway/savings` | The two bundles that save the most ink merge first, and each edge gets a fair share of the gain |
| NAT-037 | `highway/current-corridors` | A current flows from each source to its target over all ways, and the links with a high total are the corridors |
| NAT-034 | `highway/grassfire` | The free space burns from its walls, and the ridges where two fires meet are the corridors |
| NAT-010 | `group/termites` | The straight lines drop material on a grid, and the hub of a section goes to the strongest peak in it |
| WILD-025 | `router/angle-cross` | A crossing at a small angle costs more than a crossing at a right angle |
| RULE-017 | `whole/layers` | The hard rules go first. Then each rule holds its value within a slack while the next rule picks |

### The first read on screen-v1

This read has the 14 small boards of `screen-v1` from 6 families, on one shared computer. It has no times. A verdict needs the larger sets, so these labels are only a first look.
A positive number is a gain. `Families` counts the families with a gain and the families with a loss.

| Idea | Strategy | Baseline | Added breaks | R1 | Families | B1 | Families |
|---|---|---|---:|---|---:|---|---:|
| WILD-035 | `cut-streets` | `shared` | 0 | no verdict, -167.4 | 2 / 2 | no verdict, -0.003 | 2 / 2 |
| EDA-032 | `concave-convex` | `shared` | 0 | better, +333.4 | 4 / 0 | better, +0.312 | 5 / 0 |
| RULE-051 | `currents` | `shared` | 0 | depends on the mix, +40.7 | 2 / 2 | no verdict, +0.110 | 2 / 2 |
| WILD-003 | `auction` | `facing` | 19 | no verdict, -17.2 | 2 / 4 | worse, -0.015 | 0 / 5 |
| WILD-054 | `moats` | `pipeline` | 0 | better, +260.4 | 4 / 1 | better, +0.217 | 5 / 0 |
| EDA-010 | `rip-up` | `shared` | 0 | worse, -61.7 | 0 / 4 | worse, -0.038 | 0 / 4 |
| WILD-033 | `savings` | `shared` | 0 | depends on the mix, +0.5 | 2 / 2 | no verdict, +0.113 | 3 / 2 |
| NAT-037 | `current-corridors` | `shared` | 0 | better, +298.3 | 5 / 0 | better, +0.235 | 5 / 0 |
| NAT-034 | `grassfire` | `shared` | 0 | worse, -240.8 | 1 / 2 | worse, -0.074 | 0 / 3 |
| NAT-010 | `sections-termites` | `sections` | 0 | better, +78.1 | 6 / 0 | better, +0.023 | 6 / 0 |
| WILD-025 | `angle-cross` | `shared` | 0 | no verdict, +107.5 | 4 / 0 | depends on the mix, +0.055 | 2 / 2 |
| RULE-017 | `layers` | `pipeline` | 0 | better, +330.7 | 5 / 0 | better, +0.175 | 5 / 0 |

- `concave-convex` and `current-corridors` have fewer crossings and save more ink. The bundle stretch q0.95 (B3) of `concave-convex` is worse by 0.276.
- `auction` adds 19 breaks of `no-pass-through`, all on the three boards of `packed-grid`. A hard rule is a guard, so the default options do not pass. With `slots` 10, 7 added breaks stay.
- `rip-up` has more crossings and saves less ink than `shared` on 4 of the 6 families, and it gains on none.
- `moats` and `layers` gain ink and lose detour. The median detour (R4) is worse by 0.534 for `moats` and by 0.240 for `layers`.
- `termites` keeps the tree of `quadtree` and moves only the hubs. In the step `group`, only the link agreement (Z9) thus reads a difference, and that screen cannot give a verdict on the hubs.
  The module `scripts/screens/build-w6-hubs.ts` puts the same hubs into the router `sections`. There, the crossings and the ink are better in each of the 6 families.

### The verdicts on the three sets

The rows of the steps `highway`, `plugs` and `whole` come from the CI runs 51578020595 and 51251303323. The three rows of the step `router` come from [the local screens](#the-local-screens-of-core-0232), because no CI run has read these strategies.
A cell with three labels gives `screen-v1`, `screen-v2` and `screen-v3`. `none` is `no verdict`, `mix` is `depends on the mix`, and `-` is a measure that is no guard of the step.

| Idea | Strategy | Baseline | R1 | R4 | R5 q0.95 | B1 | B3 q0.95 | B6 max |
|---|---|---|---|---|---|---|---|---|
| WILD-035 | `cut-streets` | `shared` | none / worse / worse | - | - | none | none / none / worse | none |
| EDA-032 | `concave-convex` | `shared` | better | - | - | better | worse | worse |
| RULE-051 | `currents` | `shared` | mix / none / better | - | - | none / better / better | none / better / worse | mix / worse / worse |
| WILD-033 | `savings` | `shared` | none / none / better | - | - | none / better / better | mix / worse / worse | worse |
| NAT-037 | `current-corridors` | `shared` | better | - | - | better | none / worse / worse | none / worse / worse |
| NAT-034 | `grassfire` | `shared` | worse | - | - | worse | better / better / worse | none / better / none |
| WILD-003 | `auction` | `facing` | none / worse / worse | worse | none / none / worse | worse | - | - |
| WILD-054 | `moats` | `pipeline` | better | worse | worse | better | - | - |
| RULE-017 | `layers` | `pipeline` | better | worse | worse | better | - | - |
| EDA-010 | `rip-up` | `shared` | worse | none / worse / worse | none / none / worse | worse | - | - |
| WILD-025 | `angle-cross` | `shared` | none / better / better | worse | better / better / none | mix / better / better | - | - |
| NAT-010 | `sections-termites` | `sections` | better | none | none | better | - | - |

- `current-corridors` and `concave-convex` give the most of the six operators of the step `highway`: R1 and B1 are better on each set. The price is B3 and B6, a longer way in the bundles and larger merge angles.
- `cut-streets` and `grassfire` do not help: R1 is worse, and B1 has no gain.
- `moats` and `layers` save ink and crossings, and they pay with R4 and R5. This confirms the first read.
- `auction` lowers the turn next to a plug (R11) and gets worse on R4 and B1.
- `rip-up` is worse on R1 and B1 on each set. Its aim was a smaller spread over the orders of the edges. That spread is 0 for `shared` and for `rip-up`, so the strategy has nothing to win.
- `angle-cross` has 26% fewer crossings on `screen-v3` and saves 52% more ink. R4 rises by 22%.
- The decision of 2027-01-01: the compare page does not show `rip-up` and `angle-cross` yet. Its notes state only times from CI, and CI has no time of these two. The nightly race of `Bench` times both from this date (`NEXT_OPT_IN` of `scripts/opt-in-race.ts`).
  After 2 nights, `scripts/opt-in-times.ts` gives the ratio of each board. Then the two routers go on `OPT_IN_STRATEGIES` with their notes, and their names leave `NEXT_OPT_IN`.
- The row of `sections-termites` is against `sections`, because only the hubs differ. The hubs of the termites have fewer crossings and save more ink on each set, and no guard gets worse. So they are a candidate for the hubs of `sections`.

One keep rule of the twelve records holds as it is written: the test of `layers`. The test of `moats` holds too, because its rule is a limit that the tests hold. Each of the other ten has a number in the record of its idea.


## Four trees of a fan

A fan is the set of the edges from one node. These four ideas from the notes on nature make one tree for each fan, as `knee` and `bronchial` do.
The six strategies share one shell (`fan-plan.ts`): the root, the test of the detour, and the stretches that become highways. The four new trees also share the way around the boxes (`fan-tree.ts`), and `branched` and `vascular` share the best place of a junction.
The four strategies have a key and no place in `STRATEGIES`, so no default race, chooser or page offers them.

| Idea | Key | What it does | How it differs from the idea |
|---|---|---|---|
| NAT-011 | `highway/drainage` | The edges flow along the corner graph. A channel with the flow `Q` costs `Q^gamma` for each unit of length, so the flows merge | It accepts only moves that lower the energy. There is no annealing |
| NAT-012 | `highway/branched` | Two neighbours around the root merge at the point where the pulls of the three links balance | It merges only neighbours in the order of the angle. There is no order by distance |
| NAT-014 | `highway/vascular` | Each new target joins the segment where the split adds the least volume | The order of the targets does not change while the tree grows |
| NAT-015 | `highway/colonies` | Each target pulls the nearest point of the tree, and the pulled points grow one step | There is no limit on the reach of a target, and no rule for a box. The corner graph repairs the links that hit a box |

### The result on screen-v2

The module `scripts/screens/build-w7.ts` starts the screen. This read has the 60 boards of `screen-v2` from 6 families, on one shared computer. It has no times.
Each value is the median over the boards. The text in parentheses is the label of the verdict against `shared`.

| Strategy | R1 | B1 | B3 q0.95 | B6 max |
|---|---:|---:|---:|---:|
| `shared` | 380.5 | 0.059 | 1.000 | 90.0 |
| `trunks` | 502.0 | 0.064 | 1.000 | 90.0 |
| `knee` | 460.0 (worse) | 0.121 (no verdict) | 1.012 (no verdict) | 90.0 (worse) |
| `bronchial` | 495.5 (worse) | 0.102 (no verdict) | 1.076 (worse) | 117.8 (worse) |
| `drainage` | 456.0 (worse) | 0.154 (no verdict) | 1.232 (worse) | 128.7 (worse) |
| `branched` | 466.5 (worse) | 0.172 (better) | 1.104 (worse) | 130.7 (worse) |
| `vascular` | 453.0 (worse) | 0.164 (better) | 1.068 (no verdict) | 124.1 (worse) |
| `colonies` | 474.0 (worse) | 0.153 (better) | 1.121 (worse) | 144.5 (worse) |

- Each new tree saves more ink than `knee` and `bronchial`. The median of B1 goes from 0.121 for `knee` to 0.172 for `branched`.
- Each tree has more crossings than `shared` and larger merge angles. A tree sees only its own fan, so two trees can cross many times.
- `vascular` pays the least for its ink: its median B3 is 1.068, and `branched` has 1.104.
- With `sweeps` 0, `drainage` keeps the shortest ways. The sweeps then raise its median B1 from 0.100 to 0.154.
- With `alpha` 0, `branched` makes the shortest tree. Its median B1 is 0.202, the highest of this read, and its median B3 is 1.196.

### The test of each idea record

Each idea record has its own test. The tests name other boards, so this read on `screen-v2` is only a first answer.

| Idea | The test | This read |
|---|---|---|
| NAT-011 | The point (B1, B3) is on the front against `trunks` | Yes: more ink saved and a longer stretch |
| NAT-012 | The largest merge angle is 60 degrees or less, and B1 is not below `trunks` | No for the angle (130.7), yes for B1 |
| NAT-014 | B1 is higher than NAT-012 at an equal stretch | No: B1 is lower, and the stretch is lower too |
| NAT-015 | B1 rises by 0.05 and B3 by 0.10 or less against `trunks`, with no break of a hard rule | No: B1 rises by 0.089, and B3 rises by 0.121. No break is added |

### The predictions

The predictions are in the module of the screen. They are older than the first run.

| Claim | Result |
|---|---|
| 1. No strategy adds a break of a hard rule. | Met: 0 added breaks on the 74 boards of the two sets. |
| 2. Each strategy reads B1 `better` than `shared` on `screen-v2`. | Not met: 3 of 4. `drainage` has no verdict. |
| 3. Each strategy reads R1 `worse` than `shared` on `screen-v2`. | Met. |
| 4. `vascular` has a lower median B1 than `branched` on `screen-v2`. | Met: 0.164 against 0.172. |
| 5. `branched` has a lower median B6 max than `drainage` on `screen-v2`. | Not met: 130.7 against 128.7. |

The snapshots of the verdicts have no row for these strategies, because the screen in CI did not run. The idea records hold the stage `screened`, as the nine operators of the catalog do.

## The snapshots of the step `plugs` on core 0.16.1

Version 0.16.1 added the plug rule `charges`. The snapshots of the step `plugs` had no rows for it. Run 42582811615 is the read on release of 0.16.1. It gave 5 new rows on each set, so the job `stamps` did not stamp these snapshots. A snapshot with new rows needs a new snapshot.

The 3 snapshots of the step `plugs` hold the 35 rows of that run. Each old row keeps its label and its count of families against it.

| Set | `R1` | `R4` | `R5` q0.95 | `R11` | `B1` |
|---|---|---|---|---|---|
| `screen-v1` | `worse` | `no verdict` | `better` | `better` | `worse` |
| `screen-v2` | `worse` | `worse` | `no verdict` | `better` | `worse` |
| `screen-v3` | `worse` | `worse` | `better` | `better` | `worse` |

- Over all the `better` verdicts of `screen-v1`, 33 of 114 have 1 or more families against them. Over all the `better` and `worse` verdicts, 61 of 226 have.
- Over all the `better` verdicts of `screen-v2`, 48 of 142 have 1 or more families against them. Over all the `better` and `worse` verdicts, 116 of 299 have.
- Over all the `better` verdicts of `screen-v3`, 89 of 143 have 1 or more families against them. Over all the `better` and `worse` verdicts, 166 of 295 have.
- The line of `screen-v1` in [wave 4D](#wave-4d-build-w4d) gives 34 of 112 and 61 of 222. The snapshots of that wave give 33 of 112 and 60 of 222.
- The open targets of the newest set go from 87 to 89.

## The snapshots on core 0.21.0

Run 51251303323 read the 15 snapshots on core 0.21.0. The 3 snapshots of the step `levels` have the same rows, so they have its stamp. The other 12 are new. The 3 snapshots of `router` are from later runs, which have the repair of `corners-smooth`. Run 51253417171 gives `screen-v1`, and run 51263720131 gives `screen-v2` and `screen-v3`.

Two changes of core 0.21.0 move the rows:

- **The crossing count reads a shared run from its two sides.** The routes are the same, and only `R1` moves. Each moved label of the step `highway` is a label of `R1`, except `hough` on `B6`.
- **A free plug moves to an open side when its facing side is closed.** This changes the routes on `packed-grid`. Before, such a route went through the boxes.

This table has the sums over the 10 boards of `packed-grid` in `screen-v3`. The new crossing count reads both sides of each arrow. `trunks`, `shared` and `shared-all` have the numbers of `corners` there.

| Router | Pass-throughs | Crossings | Length | Bends | Overlap share | Detour q0.95 |
|---|---:|---:|---:|---:|---:|---:|
| `corners` | 924 → 783 | 2,691 → 2,189 | 315,449 → 361,838 | 0.0 → 2.7 | 0.39 → 2.43 | 10.00 → 12.15 |
| `sections` | 924 → 783 | 2,451 → 2,073 | 375,544 → 415,087 | 5.5 → 7.2 | 1.69 → 3.75 | 18.42 → 18.10 |
| `sections-tree` | 924 → 783 | 2,520 → 2,264 | 530,889 → 543,883 | 12.2 → 12.5 | 3.30 → 4.55 | 31.15 → 28.96 |

- The new routes are better on the hard rule `no-pass-through` and on the crossings. They are longer, with more bends and more overlap, because they go around the boxes.
- `corners-smooth` was worse. Its curve between two outer sides went up to 780 units out of the board, and its detour q0.95 went from 10.00 to 23.63. With the repair, the shorter of the curve and the way around wins, and the detour q0.95 is 12.07.
- The repair moves only the 10 boards of `packed-grid`, and only for `corners-smooth`. Their crossings go from 2,329 to 2,190, and the pass-throughs stay at 783. The mean turn of a board goes from 0.127 to 0.136, the value of `corners`.
- With the repair, `R5` of `corners-smooth` reads `better` on `screen-v2` and `no verdict` on `screen-v3`, as before core 0.21.0.
- Over all the `better` verdicts of `screen-v1`, 33 of 127 have 1 or more families against them. Over all the `better` and `worse` verdicts, 57 of 245 have.
- Over all the `better` verdicts of `screen-v2`, 59 of 162 have 1 or more families against them. Over all the `better` and `worse` verdicts, 134 of 336 have.
- Over all the `better` verdicts of `screen-v3`, 96 of 157 have 1 or more families against them. Over all the `better` and `worse` verdicts, 182 of 328 have.

## The snapshots on core 0.24.0

Run 52296037847 read the 15 snapshots on core 0.24.0. 12 of them have the same rows, so they have its stamp. The three snapshots of the step `highway` are new.

One change of core 0.24.0 moves the rows. The nearest point of a segment comes from layout-contract, and its last bits differ in four places. The routes of `meet` and `frechet` change on a few boards, because a limit is at the last bit. In `screen-v1`, these boards are all of the family `dense-groups`. In `screen-v3`, they are of 5 families.

In each set, 5 of 292 rows move. No label moves. The largest move of a stratified mean is 0.22 crossings (`meet`, `screen-v1`).

## The snapshots on core 0.23.0

Run 51578020595 read the 15 snapshots on core 0.23.0. The 6 snapshots of the steps `levels` and `plugs` have the same rows, so they have its stamp. The other 9 are new.

One change of core 0.23.0 moves the rows. The search of the corner graph has a tie rule, and `shared` is the base of the steps `router`, `highway` and `whole`. So the difference of each strategy from its base moves, also when its own routes are the same.

6 of the 1,281 labels move. No label changes between `better` and `worse`.

| Set | Strategy | Guard | Core 0.21.0 | Core 0.23.0 |
|---|---|---|---|---|
| `screen-v1` | `diffusion` | `B6` | `depends on the mix` | `no verdict` |
| `screen-v1` | `hough` | `B6` | `no verdict` | `worse` |
| `screen-v1` | `savings` | `R1` | `depends on the mix` | `no verdict` |
| `screen-v1` | `savings` | `B3` | `no verdict` | `depends on the mix` |
| `screen-v3` | `divided` | `B1` | `no verdict` | `better` |
| `screen-v3` | `corridors+hysteresis` | `R1` | `no verdict` | `worse` |

- On the families with no key, `shared` has the routes of `corners` from this core on. Before, a tie of two path costs gave other routes there, and a family with such a tie read as against a label.
- Over all the `better` verdicts of `screen-v1`, 30 of 127 have 1 or more families against them. Over all the `better` and `worse` verdicts, 50 of 246 have.
- Over all the `better` verdicts of `screen-v2`, 53 of 162 have 1 or more families against them. Over all the `better` and `worse` verdicts, 128 of 336 have.
- Over all the `better` verdicts of `screen-v3`, 76 of 158 have 1 or more families against them. Over all the `better` and `worse` verdicts, 158 of 330 have.
- With the base `corners`, 101 labels of `screen-v3` move, and before 102. On the families with no key, 0 labels move.

## The local screens of core 0.23.2

These operators had a first read on one small set only. Each one has a screen on `screen-v1`, `screen-v2` and `screen-v3`, with 224 boards in all. The screens are [local](verdicts/README.md#the-local-screens): they read quality, and they give no time.

A cell with one label has the same label on the three sets. A cell with three labels gives the sets in their sequence. `none` is the label `no verdict`, and `mix` is `depends on the mix`.

### The plugs, the levels and the curves

**The plug rules** against `facing`:

| Strategy | R1 | R4 | R5 q0.95 | R11 min | B1 |
|---|---|---|---|---|---|
| `spill` | none / worse / worse | worse / none / none | none | none | worse |
| `golden` | worse | worse | none / better / better | better | worse |
| `diagonal` | none | better | mix / better / better | better | mix / none / none |

**The level rules** against `depths`:

| Strategy | Z4 | Z5 | Z9 |
|---|---|---|---|
| `venation` | none | none | better |
| `frontier` | none / worse / worse | none / better / better | mix / none / none |
| `ladder` | none | mix / none / none | none / worse / worse |
| `medoid` | none | none | better |
| `anchor` | none | none | none / none / better |
| `follow` | none | none | none / better / better |

No guard has a verdict on any set for `detail`, `simplify` and `gate`.

**The curve rules** against `arc`:

| Strategy | C3 | C5 | C8 max |
|---|---|---|---|
| `straight` | worse | none | better |
| `rounded` | mix / none / none | worse | none / none / better |
| `clothoid` | worse | worse | better |
| `elastic` | worse | worse | worse |
| `hobby` | better | better | worse |
| `bspline` | worse | worse | better |
| `biarc` | worse | none / none / worse | better |
| `superellipse` | worse | worse | better |
| `smooth` | worse | worse | better |
| `spline` | worse | worse | worse |
| `schematic` | worse | none | worse |
| `pegs` | none | none / worse / worse | none |
| `rod` | worse | worse | none / worse / none |
| `pick` | none / better / better | none / worse / worse | worse |

No guard has a verdict on any set for `highway`, `glide`, `optical` and `river`.

- `diagonal` has a better turn and plug spacing on each set, and no guard gets worse. It is the first candidate for the default of the step `plugs`.
- `medoid` and `venation` bring the level links nearer to their edges on each set, and no guard gets worse. `follow` does so on the two larger sets.
- `hobby` is better on C3 and C5 on each set, and worse on C8. Each of the other three curves of CURV3 is worse on C3.
- The level rules change no route of an edge. So their guards are those of the tree and its links, and not those of the router.

### The rooms

**The room rules** against `pipeline`:

| Strategy | R1 | R12 |
|---|---|---|
| `room-routes` | worse | none / worse / worse |
| `room-fill` | worse | none |
| `room-rudy` | worse | none / none / worse |
| `room-desire` | worse | none / worse / worse |
| `room-sandpile` | worse | none / none / worse |
| `room-prices` | worse | none / worse / worse |
| `room-remodel` | none / worse / worse | none / none / worse |
| `room-squeeze` | worse | none / worse / worse |
| `room-displace` | none / worse / worse | none / worse / worse |
| `room-seams` | none / worse / worse | none / worse / worse |
| `room-gusset` | none / worse / worse | none / worse / worse |
| `room-market` | worse | none / none / worse |
| `room-badges` | worse | none / worse / worse |
| `room-springs` | worse | none |

The aim of a room rule is a board with no lane through a box (M4), and that measure is no guard of this step. This table has the means on `screen-v3`.

| Strategy | Lanes through a box (M4) | Area (M1) | Crossings (R1) | Detour (R5 q0.95) |
|---|---:|---:|---:|---:|
| `pipeline` | 5.2 | 1.007 | 473.9 | 1.270 |
| `room-routes` | 0.0 | 1.175 | 522.0 | 1.396 |
| `room-fill` | 0.0 | 1.141 | 514.5 | 1.398 |
| `room-rudy` | 0.0 | 2.207 | 581.1 | 1.292 |
| `room-desire` | 0.0 | 1.208 | 519.9 | 1.502 |
| `room-sandpile` | 0.0 | 1.351 | 550.3 | 1.392 |
| `room-prices` | 0.0 | 1.137 | 520.9 | 1.407 |
| `room-remodel` | 0.0 | 1.256 | 511.8 | 1.390 |
| `room-squeeze` | 0.0 | 1.143 | 520.0 | 1.417 |
| `room-displace` | 0.0 | 1.029 | 494.1 | 1.340 |
| `room-seams` | 0.0 | 1.061 | 496.3 | 1.338 |
| `room-gusset` | 0.0 | 1.056 | 497.9 | 1.319 |
| `room-market` | 0.0 | 1.303 | 548.6 | 1.385 |
| `room-badges` | 0.0 | 1.175 | 522.0 | 1.396 |
| `room-springs` | 0.0 | 1.284 | 550.4 | 1.391 |

- Each room rule brings M4 to 0 on each of the 224 boards. Without a room rule, a board of `screen-v3` has 5.2 such lanes in the mean.
- The guards tell the price: each rule is worse on R1 on the two larger sets.
- `room-displace` has the lowest price in area and crossings: 2% more area and 4% more crossings. Its detour rises by 5.5%. `room-seams` and `room-gusset` are near to it. These three move single boxes.
- The first screen on `screen-v3` stopped with an error on the boards with frames. A room rule moved the rows of a frame apart from the frame. The function `openBoard` corrects it.

The rules of the step `group` have [their table](GROUPING.md#the-screen-of-the-options-of-cut) in the grouping note.

### The routers

**The opt-in routers** against `shared`:

| Strategy | R1 | R4 | R5 q0.95 | R11 min | B1 |
|---|---|---|---|---|---|
| `rip-up` | worse | none / worse / worse | none / none / worse | none | worse |
| `angle-cross` | none / better / better | worse | better / better / none | none | mix / better / better |
| `rules-image` | better | none / worse / worse | none / worse / worse | none | worse |
| `rules-repulsion` | none / better / better | worse | none / worse / worse | none | worse |
| `rules-magnetic` | none / better / better | worse | worse | none | worse |
| `rules-torque` | none / better / better | worse | worse | none | worse |
| `sections-termites` | none / better / better | worse | worse | none | better |
| `stress` | none / worse / none | better | better | none | worse |

The baseline of the table is `shared`, and `sections-termites` builds on `sections`. Against `sections`, the hubs of the termites are better on R1 and B1 on each set, and R4, R5 and R11 have no verdict.

**The rule files and the image losses** against `shared`, from a local screen of core 0.24.1 on 2026-12-28:

| Strategy | R1 | R4 | R5 q0.95 | R11 min | B1 |
|---|---|---|---|---|---|
| `rules` | better | worse | none / none / better | none | none / worse / better |
| `rules-elastic` | none / better / better | none / none / better | better | none | better |
| `rules-energy` | none / better / better | none / none / better | better | none | better |
| `image` | better | worse | worse | none | none / worse / none |
| `image-clutter` | none / better / better | none / worse / worse | none / worse / worse | none | worse |
| `image-zoom` | better | worse | worse / none / worse | none | none |
| `attraction` | better | none / worse / worse | none / worse / worse | none | better |

- `rules-elastic` and `rules-energy` move the points of the routes. They are the only routers of the two tables with no worse label. On `screen-v3`, they have 12% less turn and 0.4% fewer crossings than `shared`. The gain of B1 is below 0.3%. The partners agree: the crossings between pairs of routes (`route.crossings.pairs`) and the ambiguity of the bundles fall too. No route goes through one more box.
- `rules` is the same elastic band on the free legs, with its default options. On `screen-v3`, it has 0.1% fewer crossings and 0.4% more turn.
- The image losses pay for fewer crossings with turn. On `screen-v3`, `image-zoom` has 3.0% fewer crossings and 5.3% more turn. `image` has 1.9% fewer crossings and 6.4% more turn.
- The crossings of `attraction` fall, but its crossings between pairs of routes rise on each set. So its label on R1 is no win.
- The small records keep the measures of the guards only. For the other numbers, start the screen again in `packages/core`: `node scripts/screen.ts --set screen-v3 --step router --baselines shared --module src/routers/index.ts,scripts/screens/rules.ts,scripts/screens/image.ts --export rulesStrategy,attractionStrategy,rulesElastic,rulesEnergy,imageDefault,imageClutter,imageZoom --out <screen.jsonl>`.
- `angle-cross` has 26% fewer crossings than `shared` on `screen-v3`, and its mean crossing angle rises from 51 to 56 degrees. It pays with 22% more turn.
- `stress` has 32% less turn and 6% less detour on `screen-v3`. It loses 3% of the saved ink, and R1 gets worse on `screen-v2` only.
- The four rule files move the routes of `shared` by small steps. `rules-image`, `rules-repulsion`, `rules-magnetic` and `rules-torque` change R1 by less than 1%, and they get worse on R4 and B1.
- `rules-torque` raises the mean crossing angle from 52.3 to 54.2 degrees on `screen-v2`, with 16% more turn. On `screen-v3`, the angle rises from 51.0 to 52.9 degrees, with 20% more turn. This is far below the 15 degrees of its keep rule.
- `rip-up` gets worse on R1 and B1 on each set.
- The guard `routes` reads only the segments of one route for each trial (GUARD-COUNT). Before that, one board of `dense-groups` took 80 seconds with `rules-magnetic`. The slowest board takes less than 2 seconds. Both times come from one shared computer.

### What these screens do not decide

A default changes only with the rule of [PROMOTION](../PROMOTION.md), and that rule needs a paired time from CI. So each strategy of this section stays outside of the defaults.

## Seven physical operators

A table has a row for each step of the grammar and a column for each physical method. The methods are coarse levels first, the skeleton of the free space, repulsion, springs, divided bundling and the nudge.
`packages/core/scripts/physical-fits.ts` holds the table. Each cell has its operators, or the reason why the method does not fit. A test fails on an empty cell and on an operator with no verdict.

The table has 39 operators, and seven of them are new. Another 14 were in the code before, and the old table did not name them. So a rise of the counts in `kpi.json` is not only from new code.

Seven cells had a fit and no operator. These seven operators fill them. Each one is in `UNSCREENED_STRATEGIES`, and no default changes. Each one has a work limit as an option.

| Idea | Key | What it does | How it differs from a near operator |
|---|---|---|---|
| RULE-056 | `group/hub-springs` | Springs pull the hub of each section to its boxes and to the far ends of its edges. The hubs of one depth push each other apart | `quadtree` keeps the same sections and takes the center as the hub |
| RULE-057 | `plugs/divided` | The edges that leave a box and the edges that come in use two halves of a side | `charges` pushes the plugs apart and does not read the direction |
| RULE-058 | `router/multilevel` | The forces move few long legs first, and then more short legs | `repel` moves the short legs in each step |
| RULE-059 | `router/skeleton` | The bends of each route move to the middle of the free space between the boxes | `shared` keeps the bends near the corners of the boxes |
| RULE-060 | `levels/repel` | The groups push the links of a zoom level, and the links push each other | `depths` leaves each link on the route of its hubs |
| RULE-061 | `levels/nudge` | The parallel legs of the links push each other to even gaps | `depths` leaves the legs on one line |
| RULE-062 | `levels/divided` | The two links of a pair of groups become the two sides of a road | `depths` puts most of these pairs on one line |

### The read of the seven on the three sets

This read is from one shared computer on 2026-12-29. It has no times, because a time comes only from CI. Each value is the change of the sum over the boards.

| Idea | Baseline | Measure of the keep rule | v1 | v2 | v3 | Limit | Keep rule |
|---|---|---|---:|---:|---:|---|---|
| RULE-056 | `sections` | mean detour (R5) | -1.1% | -0.2% | +0.1% | -3% | not met |
| | | crossings (R1) | -8.2% | -6.0% | -7.8% | +5% | |
| RULE-057 | `facing` | plug spacing (R11 q0.05) | +196% | +259% | +78% | +20% | not met |
| | | crossings (R1) | +5.7% | +6.3% | +8.5% | +5% | |
| RULE-058 | `repel` | crossings (R1) | +0.5% | +0.1% | +1.4% | +5% | not met |
| | | detour (R5 q0.95) | +5.6% | +3.7% | -0.2% | +5% | |
| | | tight share (R8) | +5.5% | +8.6% | +14.5% | +5% | |
| RULE-059 | `shared` | mean clearance (R8) | +3.0% | +2.0% | +1.9% | +20% | not met |
| | | crossings (R1) | +17.6% | +16.6% | +18.4% | +5% | |
| | | length (R5) | +6.5% | +6.1% | +6.0% | +3% | |
| RULE-060 | `depths` | near links (R12) | -12% | -18% | -15% | -20% | not met |
| RULE-061 | `depths` | near links (R12) | 0% | 0% | -2% | -20% | not met |
| RULE-062 | `depths` | links under the opposite link | -95% | -96% | -98% | -80% | met |

- `levels/divided` is the one winner. On `screen-v3`, 3,792 of 17,641 links lie under the link of the other direction. With `divided`, 94 do.
- A shift that no reader sees does not count as a gain. The links that stay within a lane width of the opposite link fall by 94%, 95% and 97% on the three sets.
- The gain of `divided` is only in these pairs. The mean of R12 over all the links falls by 1%, 7% and 7%.
- The three level operators send no more links through a box. Their links stay as near to the routes (Z9) as the limits ask.
- `plugs/divided` gives much more space between the plugs, and it pays with crossings. `charges` is the operator with a like trade.
- `router/skeleton` is worse than `shared` on each part of its rule. On `screen-v1`, 77% of its 5,077 free bends come to the middle line, and the guard of the boxes stops 1%.
- So the bends move as planned, and the mean clearance of the whole route stays nearly the same.
- `levels/nudge` moves 303 of the 2,677 links of `screen-v1`.
- `router/multilevel` has nearly the crossings of `repel`. Its gain is the time, and only a run of CI gives that number.
- `router/sections-springs` has fewer crossings than `sections` on each set. Its rule asks for less detour, and the detour stays the same.
- The table of [the verdict of each idea](RULES.md#the-verdict-of-each-idea) compares each router with `shared`, the default. The keep rules above have their own base. Against `shared`, `sections-springs` saves more ink (B1) on each set, and it is worse on R4 and R5. `sections` is its base, and `sections-termites` has the same trade.
- The links with the hubs of `hub-springs` are farther from their routes than those of `quadtree`, on each set (Z9).
- `room/levels` is a built-in operator with no screen before this read. Against the pipeline with no room step, it is worse on R1 on each set.

R12 of the links, the links under an opposite link and the count of the moved links are not measures of the screen. `packages/core/scripts/link-gaps.ts` gives them, and its record is in `packages/core/scripts/data/link-gaps/`.

## Two solvers of the rule files, and a limit for each step

The rule files had one solver, and its guard read only the final routes. The guard sent back each route with a new box crossing or a new route crossing. On `screen-v3` it sent back 28% of the moved routes of `elastic`, and these routes kept the shape of the base.

The guard `moves` limits each step in place of that. A point moves at most half of the distance to the nearest box edge or leg. So no step crosses a box or a route. Three builds use it: the option `guard` of `router/rules`, and the two new routers `energy` and `xpbd`.

| Idea | Row | What it does | How it differs from a near row |
|---|---|---|---|
| RULE-011 | `router/rules` with `guard: "moves"` | Each step of a point is limited, so the topology stays | The guard `routes` sends a whole route back at the end |
| RULE-023 | `router/energy` | Newton steps on the rules plus a barrier at the boxes | The rule file `energy` takes gradient steps with no barrier |
| RULE-026 | `router/energy` with `spread` | Each step spreads along its route, as in the planner CHOMP | `energy` moves each point alone |
| RULE-022 | `router/xpbd` | One projection for each rule in turn, with a compliance | The rule files move all rules at the same time |
| RULE-009 | `router/xpbd` with `least` | The least gap between two routes has no compliance | `nudge` moves parallel legs to even gaps |

### The read of the solvers on the three sets

This read is from one shared computer on 2026-12-29. It has no times, because a time comes only from CI. [The times](#the-times-of-the-solvers-in-ci) have their own section. The options of `energy` and `xpbd` were set on `screen-v1` only. Each value is the mean over the boards.

| Row | Turn (R4) v1 | v2 | v3 | Mean clearance (R8) v3 | Tight share (R8) v3 |
|---|---:|---:|---:|---:|---:|
| `shared` | 0.566 | 0.571 | 0.603 | 17.33 | 0.091 |
| `rules-elastic` | 0.491 | 0.534 | 0.528 | 17.26 | 0.133 |
| `rules-energy` | 0.490 | 0.534 | 0.531 | 17.21 | 0.137 |
| `rules-moves` | 0.481 | 0.484 | 0.502 | 17.23 | 0.076 |
| `energy` | 0.460 | 0.468 | 0.470 | 17.12 | 0.074 |
| `energy-spread` | 0.501 | 0.515 | 0.512 | 17.03 | 0.081 |
| `xpbd` | 0.526 | 0.533 | 0.550 | 17.10 | 0.077 |

| Idea | Keep rule | Result |
|---|---|---|
| RULE-011 | No box crossing and no new route crossing, at 2 times the time or less | The two parts are met on the boards of the screens |
| RULE-022 | The clearance of `rules-elastic` in half the time, with no box crossing | Not met: the mean clearance on `screen-v3` is 17.10, and `rules-elastic` has 17.26. No box crossing. The time is also not met |
| RULE-023 | No box crossing at each step, at 2 times the time or less | The two parts are met on the boards of the screens |
| RULE-026 | 20% less bending energy than `rules-elastic` | Not met: 3% less turn on `screen-v3` |
| RULE-009 | No narrow gap where the channel has room | Not met: 2,400 stay on `screen-v3` |

- The module `packages/core/scripts/screens/rule-times.ts` has the five rows of the time parts. Its header gives the inputs of the paired run of `Screen`, which reads the three times in CI. Two runs are [in the record](#the-times-of-the-solvers-in-ci).
- `energy` is the best row. On `screen-v3` it has less turn than `shared` on 138 of 150 boards, and more on 6. Its verdict is better on R4, R5 and B1, and no guard is worse.
- The tight share is the share of the legs that are nearer to a box than the limit, so less is better. On `screen-v3`, each row that limits its steps has less than `shared`.
- `energy` also has a cost. The mean clearance falls by 1%, and the alignment (P3) gets worse on 97 of 150 boards.
- No board of the three sets has a new crossing, for each row of the table.
- `xpbd` has a better R4 and a worse R5 on each set. So `energy` is the better choice for the same rules.
- The preset `repulsion` with the guard `moves` is worse than `shared` on R4 and B1. The guard does not make each rule file better.
- `packages/core/scripts/leg-gaps.ts` counts the gaps under 4 px between parallel legs. On `screen-v3`, `shared` has 2,504 with room for more, `nudge` has 3,081 and `xpbd` has 2,407. The option `least` lowers this to 2,400 only, because the limits of a step win over the gap.
- So `nudge` does not give the gaps that RULE-009 asks for, and the old reason of that idea was wrong.
- An equal constraint for the alignment (RULE-052) had a build, and it is not in the package. It gave 4% to 5% more leg coordinates, and its rule asks for 30% fewer.

### The times of the solvers in CI

Two runs of the workflow `Screen` read these times, with 5 jobs each. Run 52615821202 has the 14 boards of `screen-v1`, and run 52638870268 has the 60 boards of `screen-v2`. The two arms of a ratio ran in turn on one computer.

A claim is `within` its limit when 95% of the boards are within it. It is `beyond` when more than 5% of the boards are beyond it. Each board has an interval over the jobs, and the time of `rules-elastic` against itself gives the noise.

| Idea | Ratio | Limit | Set | Median | Largest | Boards within | Outcome |
|---|---|---:|---|---:|---:|---:|---|
| RULE-011 | `rules-moves` / `rules-elastic` | 2 | `screen-v1` | 1.10 | 1.65 | 14 of 14 | within |
| RULE-011 | `rules-moves` / `rules-elastic` | 2 | `screen-v2` | 1.13 | 1.71 | 60 of 60 | within |
| RULE-022 | `xpbd` / `rules-elastic` | 0.5 | `screen-v1` | 0.72 | 0.82 | 2 of 14 | beyond |
| RULE-022 | `xpbd` / `rules-elastic` | 0.5 | `screen-v2` | 0.64 | 0.85 | 15 of 60 | beyond |
| RULE-023 | `energy` / `rules-energy` | 2 | `screen-v1` | 0.35 | 0.62 | 14 of 14 | within |
| RULE-023 | `energy` / `rules-energy` | 2 | `screen-v2` | 0.34 | 0.67 | 60 of 60 | within |

This table has the time of each router divided by the time of `shared`: the median over the boards. These times are not paired, so they have no outcome.

| Router | `screen-v1` | `screen-v2` |
|---|---:|---:|
| `rules-moves` | 7.82 | 11.02 |
| `rules-energy` | 31.94 | 42.81 |
| `energy` | 8.49 | 12.15 |
| `xpbd` | 3.64 | 4.98 |
| `rules-elastic` | 5.55 | 7.91 |

- `energy` needs 0.34 of the time of `rules-energy` on `screen-v2`, and it has less turn. So the Newton steps are the better solver of the same energy.
- `rules-moves` needs 13% more time than `rules-elastic` on `screen-v2`. Its rule permits 2 times the time.
- `xpbd` needs 0.64 of the time of `rules-elastic` on `screen-v2`, and its rule asks for 0.5. It is the fastest of the five rows.
- Each row is slower than `shared`. The quality of `energy` has the price of 12 times the time of `shared` on `screen-v2`.
- The keep rule of RULE-023 names the input `mid-clustered`, and the two sets do not have it. So its stage stays `screened`.
- The record is [`rule-times/record.json`](../../packages/core/scripts/data/rule-times/record.json), from `packages/core/scripts/rule-times.ts`. A test calculates each row again from the reports of the jobs.
- `screen-v3` has no timed run.
- The module `packages/core/scripts/screens/rule-untimed.ts` has the 12 rows of the rule routers that have no time. Its header gives the inputs of one run of `Screen` for all of them. The rule files `torque`, `image`, `repulsion` and `magnetic` are settings of `rules`, and they have no time of their own.
- With these times, `energy` and `xpbd` are in `OPT_IN_STRATEGIES`. So the nightly bench races them, and the demo and the compare page show them. The bench part `opt-in` took 86 s of its 30 minutes before they came.
- [Three sweep records](sweeps/README.md#the-source-of-each-record) give the curves of the options of 8 rule routers. The explorer page draws one record, the newest one that fits: `rules`, `energy` and `xpbd`. It links the file of each other record.
- `routeDrawSpace` does not draw them, and it does not draw the value `moves` of the guard of `rules`. The plan of the first grammar screen has measured times, and a new draw has other points. They enter the draw after that screen.

### The image losses in the energy

The router `image` draws the routes into a small image and moves the bends down its loss. Its verdict is better on R1, and worse on R4 and R5. The router `energy` can add the same losses to its other rules: the options `ink` (RULE-027), `clutter` (RULE-029) and `levels` (RULE-031).

Each value is the mean over the boards of one shared computer on 2026-12-29. It has no times.

| Row | Options | Turn (R4) v1 | v2 | v3 | Verdict on `screen-v3` against `shared` |
|---|---|---:|---:|---:|---|
| `energy` | the default | 0.460 | 0.468 | 0.470 | better: R4, R5, B1 |
| `energy-ink` | `ink` 3 | 0.472 | 0.486 | 0.489 | better: R4, R5, B1 |
| `energy-clutter` | `clutter` 0.5 | 0.467 | 0.476 | 0.483 | better: R4, B1. worse: R5 |
| `energy-zoom` | `ink` 3, `levels` 3 | 0.457 | 0.465 | 0.471 | better: R4, R5, B1 |

The record `image-read/1` has the losses on the 15 families of `screen-v3`, each against `shared`. This table has the median family.

| Setting | Ink over the cap | Peak ink | Direction clutter | Loss at the zoom level with the least gain |
|---|---:|---:|---:|---:|
| `image` with the ink | -7.2% | -0.3% | | -0.9% |
| `energy`, no image loss | -1.2% | -0.3% | | -0.6% |
| `energy-ink` | -5.2% | -0.8% | | -0.9% |
| `image` with the clutter | | | -3.6% | |
| `energy-clutter` | | | -8.4% | |
| `image` with three levels | -3.6% | -0.6% | | -1.8% |
| `energy-zoom` | -2.2% | -0.6% | | -1.1% |

- With the energy, the ink over the cap falls by nearly as much as with `image`, and the turn also falls. So the image loss is a term beside others, and not a router alone.
- No keep rule of the three is met. They ask for 30% less peak ink, 20% less clutter and 20% less loss at the worst level.
- The clutter of `energy-clutter` falls by 20% or more on 3 of 15 families. No family of the router `image` with the symmetry 2 reaches that.
- `energy-zoom` has the turn of `energy` and less detour. On `screen-v3`, 109 and 104 of 150 boards have fewer near lanes (R12) with `energy-ink` and `energy-zoom`.
- The cost is the alignment (P3). It gets worse on 131 of 150 boards with `energy-zoom`, against 97 with `energy`. So the default of `energy` has no image loss.

## Four ideas from the top of the queue

This wave takes the four ideas with the largest score in [the build queue](#the-build-queue) that a screen can decide. The two ideas above them are not in the wave:

- RULE-043 imitates an exact solver. That solver is RULE-013, and it has no build.
- NAT-046 tunes the options of a strategy. It gives no route of its own, so B2, B3 and B6 cannot read it.

| Idea | Score | Key | What it does | How it differs from a near operator |
|---|---:|---|---|---|
| NAT-007 | 12.25 | `router/ants` | Ants walk the corner graph, and a short way gets more pheromone | `reroute` changes the prices by the use of a link, with no random walk |
| NAT-025 | 12.25 | `highway/soap-film` | The shortest tree of a fan around the boxes, with junctions of 120 degrees | `branched` with `alpha` 0 merges neighbours by their angle around the root |
| WILD-024 | 11.69 | `router/best-response` | Each edge takes its cheapest way against the ways of all other edges, until no edge moves | `angle-cross` starts from `shared` and prices the angle of a crossing |
| NAT-001 | 10.68 | `highway/physarum` | A tube grows with its flow and dies with no flow, and the tubes that stay are the highways | `current-corridors` solves the currents one time, with no growth |

### The predictions of the four

The predictions are older than the first run of each strategy. Each value is the change of the mean over the 10 boards of a family of `screen-v2`.

| Idea | Base | B2 share | B3 q0.95 | B6 max | The measure of its rule | Chance to keep |
|---|---|---|---|---|---|---:|
| NAT-007 | `shared` | 0.00 on `dense-groups` | +0.03 on `dense-groups` | 0 on `dense-groups` | B1: -0.02 on `dense-groups`. The rule asks for +0.03 | 15% |
| NAT-025 | `branched` with `alpha` 0 | 0.00 on `small-clustered` | +0.03 on `small-clustered` | -15 degrees on `small-clustered` | B1: +0.03 on `small-clustered`. The rule asks for a larger B1 | 60% |
| WILD-024 | `corners` | -0.05 on `dense-groups` | +0.08 on `dense-groups` | +10 degrees on `dense-groups` | R1: -25% on `dense-groups` and `small-clustered`. The rule asks for -15%, and for less than +5% on R5 q0.95 | 45% |
| NAT-001 | `shared-all` | -0.05 on `small-clustered` | -0.10 on `small-clustered` | 0 on `small-clustered` | B1: -0.15 on `small-clustered`. The rule asks for +0.05 | 10% |

- No strategy adds a break of a hard rule, on each board.
- The board `mid-fanout` of the records is not in a screen set. The family `fan-out` of `screen-v3` takes its place.

### The settings of the four

A read on `screen-v1` set the default options before the runs on `screen-v2` and `screen-v3`.

- **`best-response`.** The price of a crossing is 5. At 40, R1 falls more, but the R5 q95 rises by 13% on `dense-groups`.
- **`ants`.** The sight has the power 5, and the last search has the discount 0.9. No setting of 5 has a larger B1 than `shared` with no larger R5 q95.
- **`physarum`.** The growth has the power 3. No setting of 7 meets the two parts of the rule.
- **`soap-film`.** The film and its base have the same detour limit. The screens have the limits 1.5 and 3.

### The results of the four

Each value is the change of the mean over the 10 boards of a family, against the base of the idea. `fan-out` is from `screen-v3`, and the other families are from `screen-v2`.

| Idea | Family | B1 | B2 | B3 q0.95 | B6 max | R5 q0.95 | Verdict |
|---|---|---:|---:|---:|---:|---:|---|
| WILD-024 `best-response` | `dense-groups` | +0.102 | +0.107 | +0.053 | +8.2 | +1.9% | `kept` |
| | `small-clustered` | +0.067 | +0.071 | +0.045 | +1.1 | +1.0% | |
| | `fan-out` | +0.010 | +0.033 | +0.016 | +1.2 | +0.5% | |
| NAT-007 `ants` | `dense-groups` | -0.039 | +0.032 | -0.046 | +15.7 | -3.5% | `dropped` |
| | `small-clustered` | -0.024 | +0.023 | -0.038 | +8.4 | -3.2% | |
| | `fan-out` | 0 | 0 | 0 | 0 | 0 | |
| NAT-025 `soap-film` | `dense-groups` | -0.001 | -0.013 | +0.019 | +0.7 | +3.0% | `dropped` |
| | `small-clustered` | -0.006 | -0.018 | -0.002 | +0.8 | +0.9% | |
| | `fan-out` | -0.011 | -0.019 | -0.050 | -42.8 | -3.2% | |
| NAT-001 `physarum` | `dense-groups` | -0.058 | -0.092 | -0.007 | -5.5 | -2.5% | `dropped` |
| | `small-clustered` | -0.051 | -0.076 | +0.010 | -15.9 | -1.9% | |
| | `fan-out` | -0.003 | -0.098 | +0.100 | -28.1 | +2.6% | |

No strategy adds a break of a hard rule. Each router has the 783 pass-throughs of `corners` on `packed-grid`, and no other break.

The verdicts of `best-response` against its base `corners` come from the same records. The folder [`own-base`](verdicts/own-base/) has them, and also the ones of `physarum` against `shared-all` and of `soap-film` against `branched` with `alpha` 0. The gain is the mean over the families, and a value above 0 is better.

| Set | Measure | Verdict | Gain | p | Families better, equal and worse |
|---|---|---|---:|---:|---|
| `screen-v2` | R1 | `better` | 290.7 | 0.00005 | 5, 1, 0 |
| `screen-v2` | R4 | `worse` | -0.105 | 0.00005 | 0, 2, 4 |
| `screen-v2` | R5 q0.95 | `worse` | -0.0058 | 0.00005 | 0, 3, 3 |
| `screen-v2` | B1 | `better` | 0.084 | 0.00005 | 4, 2, 0 |
| `screen-v3` | R1 | `better` | 157.5 | 0.00005 | 13, 2, 0 |
| `screen-v3` | R4 | `worse` | -0.081 | 0.00005 | 0, 4, 11 |
| `screen-v3` | R5 q0.95 | `worse` | -0.0088 | 0.00005 | 0, 6, 9 |
| `screen-v3` | B1 | `better` | 0.047 | 0.00005 | 11, 4, 0 |

The module `packages/core/scripts/screens/build-w8.ts` starts this screen again, and its first lines have the two commands. A second run on `screen-v2` gave the same verdicts. The code of the three dropped ideas is not in it.

- **WILD-024 is kept.** R1 falls by 40% on `dense-groups` and 31% on `small-clustered`, and the R5 q95 rises by less than 5%. So the two parts of the rule hold.
  - Against `shared` on `screen-v3`, R1, the R5 q95 and B1 are `better`, and R4 is `worse`. [The snapshots](verdicts/local/screen-v3-router-topfour.json) have each label.
  - These are local screens, so they give no time. The router is opt-in, and no default changes.
  - `pnpm bench --opt-in best-response` gives its rows in the benchmark. The nightly race takes it after a screen in CI (GAME-SCREEN).
  - Its price of anarchy needs the exact routes of WILD-055, and WILD-055 has no build (GAME-ANARCHY).
- **NAT-007 is dropped.** The ants find the ways that `shared` finds, with less B1.
- **NAT-025 is dropped.** The film is no upper limit of B1. With the detour limit 3, its B1 is 0.011 over the base on `small-clustered` and 0.136 under it on `fan-out`. The film cuts the B6 max by 20% or more on 4 of 6 families, and its rule does not read B6.
- **NAT-001 is dropped.** B1 of `physarum` is under B1 of `shared-all` on 5 of 6 families. Against `shared`, it is larger on 5 of 6 families, but its rule has the base `shared-all`.

### The predictions against the results

- **WILD-024.** The verdict was a 45% guess. R1 falls more than the prediction of 25%. The share B2 rises, and the prediction had a fall. So the edges share more of their length, not less.
- **NAT-007.** B1 falls two times as much as the prediction, and the verdict is the expected one.
- **NAT-025.** The prediction had B1 0.03 higher and B6 15 degrees lower on `small-clustered`. Both stay near the base. With the detour limit 3 for the two, B1 is 0.011 higher.
- **NAT-001.** B1 falls by 0.051 on `small-clustered`, and the prediction had 0.15. The B3 q95 does not fall.

### The wave after this one

[The build queue](#the-build-queue) gives the order by expected value. The next wave takes these five, in this order:

| Order | Idea | Score | Why here |
|---:|---|---:|---|
| 1 | RULE-013, then RULE-043 | 5.43, then 13.75 | RULE-043 has the top score, and it needs the exact program of RULE-013 |
| 2 | NAT-030 | 7.54 | The erosion of a cost field, a highway step with B1, B7 and B2 as its wins |
| 3 | EDA-025 | 6.83 | An octilinear grid router, for R3, R4 and B1 |
| 4 | NAT-023 | 6.83 | A harmonic field router, for R4, R8 and B1 |
| 5 | NAT-008 | 8.88 | The mean of the ants with no samples. The score is older than the result of NAT-007, so it goes last |

Three kinds of ideas with a high score are not in this wave:

- NAT-044, NAT-045, NAT-046 and WILD-047 tune options, and they give no route of their own.
- EDA-026 orders lanes. The order of today is at most 3.6% above [its lower limit](FIELDS.md#the-least-crossings-of-a-lane-order).
- RULE-042 needs a training run. RULE-043 tells first if a learned scorer has a gain.

## Gaps

- The screen does not have `G5` and the 12 ids of waves 4 to 7 yet.
- The near pairs are a judgment. BUILD-W can find more pairs while it builds. Then it adds them to `related` or to a group.
- The stage of each record is `cataloged`. The screen results of BUILD-W move the stages.
