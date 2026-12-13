# Jedi Temple · Terminal Colonnade

## HD inspection

![Workstations and dark piers framing a striped white passage](../../hd/jedi-temple-terminal-colonnade.jpg)

**Jedi Temple · Terminal Colonnade** · LOD 0 · 3,718 triangles · 19 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[All annex modules](../README.md) · [Builder](index.ts) · [Reference: коридор 1](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%BA%D0%BE%D1%80%D0%B8%D0%B4%D0%BE%D1%80%201)

A descriptive name for the silver passage with dark posts, curved feet, path indicators, side terminals and a secondary door. The unobstructed end sockets permit the same room to be reused in many arrangements.

![Jedi Temple · Terminal Colonnade interior](interior.jpg)

![The positive X return, viewed at floor level](bend.jpg)

## Construction

`instrumentPier` revolves the post and samples a quarter-circle for the curved apron. A fixed physical proxy remains independent of the optical sampling. `pedestalScreen` repeats along full, clear bays, never inside a lateral mouth. The low-level `turn` and `sidePort` settings are independent.

Open `/models.html?model=star-wars%2Fjedi-temple-terminal-colonnade` or import `buildTerminalColonnade` and `terminalProfile` from `@scenurgy/star-wars-pack/levels/jedi-temple/annex`. Build with `await buildTerminalColonnade(0, { cutaway: false })`. Local +Y is up. The [socket convention, inspection layers and optical budgets](../README.md) apply to every variant.

## Editable examples

From left to right: **Jedi Temple · Terminal Colonnade**, **Return toward +X**, **Return toward −X**. All three are settings for one builder.

![Three generated examples](presets.jpg)

## Parameters

Lift any combination out of `terminalProfile.defaults`. The table records the actual inspector steps, not a list of fixed configurations. Material controls affect only parts using that finish. RGB entries use packed sRGB integers. LOD in the script argument takes precedence over the inspector field.

| Field          | Meaning                                    | Range / step     | Default |
| -------------- | ------------------------------------------ | ---------------- | ------- |
| `portalWidth`  | Clear width (m)                            | 1.6…3.2 / 0.05   | 2.4     |
| `portalHeight` | Clear height (m)                           | 2.2…3.2 / 0.05   | 2.8     |
| `wall`         | Field stone                                | RGB              | #b5bccb |
| `stone`        | Column stone                               | RGB              | #313c4b |
| `trim`         | Carved trim                                | RGB              | #c5cddf |
| `floor`        | Pavement                                   | RGB              | #888da1 |
| `inlay`        | Inlaid bands                               | RGB              | #475c79 |
| `gold`         | Metal leaf                                 | RGB              | #c69655 |
| `fabric`       | Textiles                                   | RGB              | #233664 |
| `glass`        | Glass tint                                 | RGB              | #5897c9 |
| `opacity`      | Pane opacity                               | 0.14…0.94 / 0.01 | 0.22    |
| `softLight`    | Lantern colour                             | RGB              | #faf9ff |
| `coolLight`    | Cold source                                | RGB              | #548dff |
| `emission`     | Lamp strength                              | 0…3 / 0.05       | 1.25    |
| `polish`       | Stone polish                               | 0…1 / 0.01       | 0.61    |
| `grain`        | Mineral grain                              | 0…1 / 0.01       | 0.09    |
| `seed`         | Surface seed                               | 0…65535 / 1      | 875     |
| `lod`          | LOD · near / mid / far                     | 0…2 / 1          | 0       |
| `width`        | Clear hall envelope (m)                    | 6.8…9 / 0.1      | 7.6     |
| `depth`        | Entry to far outside wall (m)              | 18…38 / 0.1      | 24      |
| `height`       | Clear ceiling (m)                          | 4.3…7 / 0.1      | 4.8     |
| `turn`         | Turn · −1 to −X / 0 straight / +1 to +X    | -1…1 / 1         | 0       |
| `returnLength` | Straight after turn (m)                    | 7…26 / 0.1       | 13      |
| `sidePort`     | Side exit · −1 to −X / 0 sealed / +1 to +X | -1…1 / 1         | 0       |
| `piers`        | Pairs per straight leg                     | 2…8 / 1          | 5       |
| `radius`       | Column radius (m)                          | 0.23…0.45 / 0.01 | 0.34    |
| `runnerWidth`  | Runner width (m)                           | 1.4…3.6 / 0.05   | 2       |
| `markers`      | Inlay / weave repeats per leg              | 4…28 / 1         | 14      |
| `screens`      | Kiosks per free bay                        | 0…2 / 1          | 2       |
| `interval`     | Kiosk spacing (bays)                       | 1…6 / 1          | 2       |
| `screenHeight` | Kiosk height (m)                           | 0.9…1.58 / 0.01  | 1.21    |
| `cutaway`      | Peel roof and near walls                   | off / on         | true    |
| `nightSky`     | Stars behind glazing                       | off / on         | false   |
| `rearExit`     | Opposite passage                           | off / on         | true    |

## Optical checks

![Same camera, LOD 0 through 2](detail-levels.jpg)

Interior camera: `[-0.61, 1.71, -6.23] → [-0.3, 1.7, 4]`, vertical FOV 1.14 rad. The views above use the live Models renderer; the optical budget includes complete geometry even when showing a cutaway.

| LOD | Triangles | Resident bytes | Draws | Semantic parts | Contact faces |
| --- | --------: | -------------: | ----: | -------------: | ------------: |
| 0   |      3718 |        2589188 |    19 |            291 |          2726 |
| 1   |      2506 |         743324 |    19 |            243 |          2726 |
| 2   |      1720 |          95040 |    19 |            207 |          2726 |
