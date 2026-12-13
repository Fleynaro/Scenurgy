# Jedi Temple · Laboratory

## HD inspection

![Suspended instruments and the central laboratory column](../../hd/jedi-temple-analysis-room.jpg)

**Jedi Temple · Laboratory** · LOD 0 · 6,392 triangles · 22 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[All annex modules](../README.md) · [Builder](index.ts) · [Reference: комната 4](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%BA%D0%BE%D0%BC%D0%BD%D0%B0%D1%82%D0%B0%204)

The architectural label **Laboratory** follows the MBII map. “Analysis room” describes the static instruments above the illuminated recessed work area; no specific character, droid model or film location is implied.

![Jedi Temple · Laboratory interior](interior.jpg)

## Construction

`laboratoryCore` and `suspendedAnalyzer` accept their own mounting frames. The deck is triangulated radially to the outer rectangle with explicit corner angles. It is cut away inside the well, so the short stair actually descends onto the circular floor. The lowered datum is private to this work area; neither external passage is lowered.

Open `/models.html?model=star-wars%2Fjedi-temple-analysis-room` or import `buildAnalysisRoom` and `analysisProfile` from `@scenurgy/star-wars-pack/levels/jedi-temple/annex`. Build with `await buildAnalysisRoom(0, { cutaway: false })`. Local +Y is up. The [socket convention, inspection layers and optical budgets](../README.md) apply to every variant.

## Editable examples

From left to right: **Jedi Temple · Laboratory**, **Single sensor**, **Survey lab**. All three are settings for one builder.

![Three generated examples](presets.jpg)

## Parameters

Lift any combination out of `analysisProfile.defaults`. The table records the actual inspector steps, not a list of fixed configurations. Material controls affect only parts using that finish. RGB entries use packed sRGB integers. LOD in the script argument takes precedence over the inspector field.

| Field          | Meaning                  | Range / step     | Default |
| -------------- | ------------------------ | ---------------- | ------- |
| `portalWidth`  | Clear width (m)          | 1.6…3.2 / 0.05   | 2.4     |
| `portalHeight` | Clear height (m)         | 2.2…3.2 / 0.05   | 2.8     |
| `wall`         | Field stone              | RGB              | #748691 |
| `stone`        | Column stone             | RGB              | #3e4e57 |
| `trim`         | Carved trim              | RGB              | #b6c4c8 |
| `floor`        | Pavement                 | RGB              | #8696a1 |
| `inlay`        | Inlaid bands             | RGB              | #32424c |
| `gold`         | Metal leaf               | RGB              | #c69655 |
| `fabric`       | Textiles                 | RGB              | #233664 |
| `glass`        | Glass tint               | RGB              | #2456a2 |
| `opacity`      | Pane opacity             | 0.14…0.94 / 0.01 | 0.58    |
| `softLight`    | Lantern colour           | RGB              | #d6f1ff |
| `coolLight`    | Cold source              | RGB              | #4581ff |
| `emission`     | Lamp strength            | 0…3 / 0.05       | 1.25    |
| `polish`       | Stone polish             | 0…1 / 0.01       | 0.71    |
| `grain`        | Mineral grain            | 0…1 / 0.01       | 0.03    |
| `seed`         | Surface seed             | 0…65535 / 1      | 875     |
| `lod`          | LOD · near / mid / far   | 0…2 / 1          | 0       |
| `width`        | Chamber width (m)        | 13…23 / 0.1      | 15.6    |
| `depth`        | Chamber depth (m)        | 14…23 / 0.1      | 16      |
| `height`       | Ceiling height (m)       | 4.8…8 / 0.1      | 5.8     |
| `well`         | Recess radius (m)        | 3.3…4.8 / 0.1    | 4.1     |
| `drop`         | Well depth (m)           | 0.54…1.24 / 0.01 | 0.84    |
| `steps`        | Steps                    | 4…7 / 1          | 5       |
| `ticks`        | Guide lights             | 42…144 / 1       | 90      |
| `core`         | Core radius (m)          | 0.83…1.29 / 0.01 | 1.23    |
| `bands`        | Upper casing joints      | 3…9 / 1          | 6       |
| `probes`       | Ceiling instruments      | 1…5 / 1          | 3       |
| `extension`    | Sensor extension (m)     | 0.12…0.74 / 0.01 | 0.42    |
| `bays`         | Service panels per wall  | 3…7 / 1          | 4       |
| `cutaway`      | Peel roof and near walls | off / on         | true    |
| `nightSky`     | Stars behind glazing     | off / on         | false   |
| `rearExit`     | Opposite passage         | off / on         | false   |

## Optical checks

![Same camera, LOD 0 through 2](detail-levels.jpg)

Interior camera: `[-3.76, 1.87, -3.8] → [1.36, 1.34, 0.59]`, vertical FOV 1.09 rad. The views above use the live Models renderer; the optical budget includes complete geometry even when showing a cutaway.

| LOD | Triangles | Resident bytes | Draws | Semantic parts | Contact faces |
| --- | --------: | -------------: | ----: | -------------: | ------------: |
| 0   |      6392 |        2730192 |    22 |            353 |          1400 |
| 1   |      4212 |         835768 |    22 |            321 |          1400 |
| 2   |      3022 |         166740 |    20 |            276 |          1400 |
