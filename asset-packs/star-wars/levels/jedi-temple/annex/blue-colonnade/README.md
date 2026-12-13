# Jedi Temple · Blue-Runner Colonnade

## HD inspection

![Blue runner and raised column bases at the edge of the aisle](../../hd/jedi-temple-blue-colonnade.jpg)

**Jedi Temple · Blue-Runner Colonnade** · LOD 0 · 3,324 triangles · 20 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[All annex modules](../README.md) · [Builder](index.ts) · [Reference: коридор 2](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%BA%D0%BE%D1%80%D0%B8%D0%B4%D0%BE%D1%80%202)

A descriptive name for the blue carpet, fluted black shafts, pale stone footings and wall lanterns. The textile pigment is a parameter rather than a blue style switch.

![Jedi Temple · Blue-Runner Colonnade interior](interior.jpg)

## Construction

`flutedPier` builds a sloped plinth, a shaft and matching upper cap. Individual dark grooves are dropped in the far representation while the 16-sided collision proxy persists. The shared bend planner continues the full width of the woven runner around either corner. The side door retains a rounded head even where the end architraves are squared.

Open `/models.html?model=star-wars%2Fjedi-temple-blue-colonnade` or import `buildBlueColonnade` and `blueProfile` from `@scenurgy/star-wars-pack/levels/jedi-temple/annex`. Build with `await buildBlueColonnade(0, { cutaway: false })`. Local +Y is up. The [socket convention, inspection layers and optical budgets](../README.md) apply to every variant.

## Editable examples

From left to right: **Jedi Temple · Blue-Runner Colonnade**, **Ochre corner**, **Long return**. All three are settings for one builder.

![Three generated examples](presets.jpg)

## Parameters

Lift any combination out of `blueProfile.defaults`. The table records the actual inspector steps, not a list of fixed configurations. Material controls affect only parts using that finish. RGB entries use packed sRGB integers. LOD in the script argument takes precedence over the inspector field.

| Field          | Meaning                                    | Range / step     | Default |
| -------------- | ------------------------------------------ | ---------------- | ------- |
| `portalWidth`  | Clear width (m)                            | 1.6…3.2 / 0.05   | 2.4     |
| `portalHeight` | Clear height (m)                           | 2.2…3.2 / 0.05   | 2.8     |
| `wall`         | Field stone                                | RGB              | #cdc6bd |
| `stone`        | Column stone                               | RGB              | #313137 |
| `trim`         | Carved trim                                | RGB              | #e6dfd2 |
| `floor`        | Pavement                                   | RGB              | #e9e6e2 |
| `inlay`        | Inlaid bands                               | RGB              | #475c79 |
| `gold`         | Metal leaf                                 | RGB              | #c69655 |
| `fabric`       | Textiles                                   | RGB              | #234ca5 |
| `glass`        | Glass tint                                 | RGB              | #5897c9 |
| `opacity`      | Pane opacity                               | 0.14…0.94 / 0.01 | 0.22    |
| `softLight`    | Lantern colour                             | RGB              | #faf9ff |
| `coolLight`    | Cold source                                | RGB              | #548dff |
| `emission`     | Lamp strength                              | 0…3 / 0.05       | 1.25    |
| `polish`       | Stone polish                               | 0…1 / 0.01       | 0.61    |
| `grain`        | Mineral grain                              | 0…1 / 0.01       | 0.08    |
| `seed`         | Surface seed                               | 0…65535 / 1      | 875     |
| `lod`          | LOD · near / mid / far                     | 0…2 / 1          | 0       |
| `width`        | Clear hall envelope (m)                    | 6.8…9 / 0.1      | 7.6     |
| `depth`        | Entry to far outside wall (m)              | 18…38 / 0.1      | 24      |
| `height`       | Clear ceiling (m)                          | 4.7…9 / 0.1      | 6.4     |
| `turn`         | Turn · −1 to −X / 0 straight / +1 to +X    | -1…1 / 1         | 0       |
| `returnLength` | Straight after turn (m)                    | 7…26 / 0.1       | 13      |
| `sidePort`     | Side exit · −1 to −X / 0 sealed / +1 to +X | -1…1 / 1         | 0       |
| `piers`        | Pairs per straight leg                     | 2…8 / 1          | 4       |
| `radius`       | Column radius (m)                          | 0.23…0.45 / 0.01 | 0.34    |
| `runnerWidth`  | Carpet width (m)                           | 1.4…3.6 / 0.05   | 2.9     |
| `markers`      | Inlay / weave repeats per leg              | 4…28 / 1         | 14      |
| `flutes`       | Flutes per shaft                           | 5…18 / 1         | 12      |
| `bevel`        | Slope rise (m)                             | 0.14…0.72 / 0.01 | 0.53    |
| `footing`      | Stone plinth height (m)                    | 0.67…1.27 / 0.01 | 0.87    |
| `cutaway`      | Peel roof and near walls                   | off / on         | true    |
| `nightSky`     | Stars behind glazing                       | off / on         | false   |
| `rearExit`     | Opposite passage                           | off / on         | true    |

## Optical checks

![Same camera, LOD 0 through 2](detail-levels.jpg)

Interior camera: `[-0.66, 1.65, -7.04] → [-0.28, 2.49, 4]`, vertical FOV 1.06 rad. The views above use the live Models renderer; the optical budget includes complete geometry even when showing a cutaway.

| LOD | Triangles | Resident bytes | Draws | Semantic parts | Contact faces |
| --- | --------: | -------------: | ----: | -------------: | ------------: |
| 0   |      3324 |        2555720 |    22 |            269 |           934 |
| 1   |      2372 |         730296 |    22 |            253 |           934 |
| 2   |      1330 |          73308 |    20 |            149 |           934 |
