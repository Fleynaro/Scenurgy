# Jedi Temple · Processional Hall

## HD inspection

![Red stone colonnade, bronze footings and inlaid floor rings](../../hd/jedi-temple-processional-hall.jpg)

**Jedi Temple · Processional Hall** · LOD 0 · 48,910 triangles · 21 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Temple halls](../README.md) · [Reference: hall-2](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/hall-2)

![Draped standards, bronze bowls and elevated colonnade from the side aisle](interior.jpg)

Run `npm run dev`, open `/models.html?model=star-wars%2Fjedi-temple-processional-hall`. The room name describes the crossing in the supplied views, not an unverified official location. Presets: **Processional hall**, **Festival crossing** and **Daylight court**. The last removes the banners and lamps to expose the whole window rhythm.

![Default, festival and daylight presets](presets.jpg)

## Two distinct paths

`buildTempleProcessionalHall(lod, edits)` reads [processionProfile](index.ts) and the [common controls](../README.md#shared-controls). Length step .1 m unless noted, ratios .01, counts 1. Defaults in parentheses.

| Controls                                  | Domain                                                  | Result                                                                                            |
| ----------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `width`, `depth`, `height`                | 24–45 (32), 29–68 (46), 12.4–21 (15.4) m                | Hall width, axial length, ceiling height                                                          |
| `upper`, `bridgeWidth`, `bays`, `lanes`   | 4.8–7.4 (5.9) m, 7–12 (9.6) m, 4–11 (8), 2–9 (5)        | High floor, crossing width, intercolumn intervals and axial tracery                               |
| `radius`, `flutes`, `angle`               | .42–.84 (.64) m in .01 m, 5–18 (11), 0–1.1 (.75) in .05 | Shaft radius, near ribs, sash slope ΔY/ΔZ (zero removes the collar)                               |
| `windowCount`, `windowRatio`              | 5–16 (11), .32–.78 (.71)                                | Clerestory count per wall and glazed fraction                                                     |
| `fabrics`, `drop`, `widthRatio`, `points` | 0–4 (2), .34–.92 (.78), .35–.88 (.72), 5–12 (8)         | Every Nth bay hangs a standard; zero disables. Drop / headroom, width / bay and woven star points |
| `figures`, `scale`, `beacons`             | 0–3 (1), .70–1.15 (.95), 0–3 (2)                        | Votives per side, height / deck elevation, every Nth pier with a bowl (zero off)                  |

Both `front-low` and `back-low` meet a continuous lower floor. The high pair meets the crossing at the actual `upper` elevation. Disabling `rearExit` seals **both** opposite apertures. The crossing does not invent internal stairs. Allow at least 3 m per bay after 2.3 m end margins, 6.1 m to either side of the bridge and enough passage width below the column collars.

![Axial view of the upper path between inclined collars and tall windows](detail.jpg)

[Ornament builders](ornament.ts) distinguish textile, embroidery on both faces, glass, rim and luminous core. A banner is limited to 1.9 bay pitches in length, and its width to .69 of its length. Near views include the lens, fluting and pavement terminals. Far views keep the columns, glazing, fabrics and both routes but reduce tessellation and remove fine inlay.

| LOD | Triangles | Optical bytes | Draws | Parts | Contact triangles |
| --- | --------: | ------------: | ----: | ----: | ----------------: |
| 0   |    48,206 |     5,183,716 |    20 |   895 |             7,768 |
| 1   |    28,596 |     2,254,744 |    19 |   585 |             7,768 |
| 2   |    20,494 |     1,149,252 |    19 |   537 |             7,768 |

![Near, medium and far along the banners](detail-levels.jpg)

[Render settings](../README.md#reproduce-the-evidence): main `[-13.65,7.8,-15.44] → [-4.4,6.8,3.7]` FOV 1.095; deck `[-1,7.73,-19.6] → [1.6,8.4,10.9]` FOV .99; LOD strip `[-13.8,9.65,-11.1] → [-3,7,2.3]` FOV .99.
