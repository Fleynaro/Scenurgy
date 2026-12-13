# Jedi Temple · Skylight Hall

## HD inspection

![Arc of doors and two narrow skylights above the blue landing](../../hd/jedi-temple-skylight-hall.jpg)

**Jedi Temple · Skylight Hall** · LOD 0 · 38,728 triangles · 23 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Temple halls](../README.md) · [Reference: hall-1](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/hall-1)

![Glazed roof slots, proscenium and raised rear landing](interior.jpg)

Run `npm run dev`, open `/models.html?model=star-wars%2Fjedi-temple-skylight-hall`. This descriptive label refers to the glazed ceiling, not an asserted canonical room name. **Skylight hall**, **Copper stairs** and **High arcade** combine the same parameters. The latter two change the number of roof wells, flights, ribs, doors and plinths, not just the carpet dye.

![Blue nave, smaller copper stair hall and six-slot arcade](presets.jpg)

## Rise and light

`buildTempleSkylightHall(lod, edits)` uses [skylightProfile](index.ts) and the [common controls](../README.md#shared-controls). Dimensions are estimates. Length step .1 m unless noted, ratios .01, counts 1. Defaults in parentheses.

| Controls                                    | Domain                                                          | Result                                                                        |
| ------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `width`, `depth`, `height`                  | 32–54 (40), 32–54 (38), 9.2–15 (11.5) m                         | Outer span, length and ceiling                                                |
| `lights`, `lengthRatio`, `slotRatio`, `lip` | 1–7 (4), .38–.84 (.69), .22–.82 (.53), .08–.65 (.32) m in .01 m | Oval count, span / width, diameter / pitch, bronze rim drop                   |
| `doorPairs`, `ribs`                         | 1–3 (2), 1–5 (4)                                                | Closed panels per side of the central aperture and proscenium depth           |
| `rise`, `stairs`, `stageRatio`              | 1.6–3 (2.4) m, 10–22 (15), .52–.88 (.76)                        | Rear landing height, main tread count and flight / room width                 |
| `flanks`, `balcony`, `treads`, `windows`    | 1–2 (2), 2.5–3.5 (2.9) m, 12–24 (16), 2–6 (5)                   | Stair pairs per wall, side height, steps per side flight and windows per wall |
| `effigies`, `statueHeight`                  | 0–2 (2), 3–6.7 (4.8) m                                          | Number of votive pairs and sculpture height                                   |

The main [flight](stairs.ts) climbs from `front-low` at Y=0 towards `back-high` at the requested rise. The 5.15 m run terminates on a 3.05 m landing. The end frame reserves the full aperture before positioning any lamps. The side pairs share landings over blind arches, **not** extra connections. Each stair riser must be ≤.24 m, and each side terrace needs ≥8.8 m of axial room. The [roof](roof.ts) needs a straight span between end curves. Each glazed slot is a real cut in the ceiling. At LOD0/1 the carpet chart contains only yarn variation; changing a window does not paint a light pool on the carpet. The renderer owns any illumination cast through glazing.

![Side flights rising around vaulted blind door recesses](detail.jpg)

Every step, cheek, well, pane, arch, light, pillar and votive is individually addressable. Lower levels omit small relief, reduce angular samples and drop the far floor and stone charts without shifting any riser or threshold.

| LOD | Triangles | Optical bytes | Draws | Parts | Contact triangles |
| --- | --------: | ------------: | ----: | ----: | ----------------: |
| 0   |    38,024 |     5,668,880 |    22 |   931 |             9,828 |
| 1   |    25,716 |     2,407,480 |    22 |   668 |             9,828 |
| 2   |    18,272 |     1,025,376 |    22 |   495 |             9,828 |

![Near, medium and far views towards the stage](detail-levels.jpg)

[Render settings](../README.md#reproduce-the-evidence): main `[-2.1,2.9,-15.3] → [3.7,5.15,8.9]` FOV 1.13; side `[-6.5,1.85,-2.6] → [20,3.7,-4]` FOV .79; LOD strip `[2.1,2.1,-16.9] → [0,4.15,10]` FOV .83.
