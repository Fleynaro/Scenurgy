# Jedi Archives

## HD inspection

![Upper gallery looking across illuminated stacks beneath the vaulted ceiling](../../hd/jedi-archives.jpg)

**Jedi Archives** · LOD 0 · 134,208 triangles · 25 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Temple halls](../README.md) · [Reference folder](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/archives) · [Jocasta Nu, Star Wars Databank](https://www.starwars.com/databank/jocasta-nu)

![Upper gallery, luminous data banks, oculus and reading aisle](interior.jpg)

Run `npm run dev` and open `/models.html?model=star-wars%2Fjedi-archives`. The [three Models presets](../index.ts) are **Jedi Archives**, **Amber annex** and **Silent vault**. The short annex changes shelf spacing and crystal colour; the last removes desks and the rear opening.

![Default, amber and empty archive presets](presets.jpg)

## Section and controls

`buildJediArchives(lod, edits)` uses [archiveProfile](index.ts) plus the [shared finish, passage and inspection controls](../README.md#shared-controls). Sizes are artistic estimates. Metre dimensions step by .1, ratios by .01, counts by 1. Numbers in parentheses are defaults.

| Controls                           | Domain                                           | Geometry                                                                               |
| ---------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `width`, `depth`, `height`         | 20–34 (25), 27–66 (45), 10.8–16 (12.6) m         | Side walls, axial span, vault spring above floor                                       |
| `tier`, `aisle`, `vaultRise`       | .44–.55 (.49), 7.8–11.2 (9.4) m, 3.2–6.2 (4.6) m | Mezzanine / spring height, nave span, elliptical roof rise                             |
| `divisions`, `stackDepth`          | 3–11 (9), .48–.89 (.78)                          | Number of opposed racks **per storey**, fraction of usable wing length                 |
| `shelves`, `spines`, `lit`         | 6–17 (12), 12–52 (39), 0–1 (.68)                 | Rows, crystal samples per face and seeded illumination probability                     |
| `desks`, `deskLength`, `memorials` | 0–4 (3), 2.2–4 (3.1) m, 0–3 (1)                  | Double-ended stations, worktop length, every Nth bay carrying a bust; zero disables it |
| `spindles`, `spokes`               | 5–19 (12), 6–28 (16)                             | Nominal balusters per bay and radial members in the oculus                             |

`front-low` and optional `back-low` are on the lower floor. `front-high` sits at `tier × height` (6.174 m), on an actual crossing. The side galleries surround a **void**, not a full slab. Use an external stair to reach them from the lower floor. A 48-chord barrel shares its perimeter with the two end caps, whose projected inner rims leave a real rose opening.

![Two-sided reading station and repeated row lights](detail.jpg)

The [fittings](fittings.ts) are independently constructed. A stack has named faces, rows, frames and edge shelves. Crystal illumination belongs to its row; no separate entity or draw per spine. Seats, counters, input keys, reader panels, busts and tablets are separate optical owners. Medium and far levels coalesce horizontal samples and simplify rails and turned ornament; the rack and floor envelopes do not move.

| LOD | Triangles | Optical bytes | Draws | Parts | Contact triangles |
| --- | --------: | ------------: | ----: | ----: | ----------------: |
| 0   |   133,504 |     9,949,988 |    24 | 3,673 |             8,958 |
| 1   |    63,950 |     4,162,772 |    24 | 2,648 |             8,958 |
| 2   |    37,620 |     2,088,456 |    23 | 1,945 |             8,958 |

![Identical gallery camera at near, medium and far detail](detail-levels.jpg)

[Render settings](../README.md#reproduce-the-evidence): overview and LOD strip `[-2.8,8.7,-18.6] → [1,6.9,5]`, station `[-3.2,1.86,-16.1] → [2.45,2.4,-4.1]`, both FOV .88.
