# Jedi Archives · Stack Hall

## HD inspection

![Aisle between tall green stacks with an arched portal at its far end](../../hd/jedi-temple-stack-hall.jpg)

**Jedi Archives · Stack Hall** · LOD 0 · 45,764 triangles · 20 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[All annex modules](../README.md) · [Builder](index.ts) · [Reference: зал хранилище](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%B7%D0%B0%D0%BB%20%D1%85%D1%80%D0%B0%D0%BD%D0%B8%D0%BB%D0%B8%D1%89%D0%B5)

Freestanding four-faced record banks, not the existing two-storey reading gallery. The source explicitly says the floor texture failed to load: a continuous stone slab runs under all aisles. The visible contents identify archive stacks, not a specific Holocron Vault.

![Jedi Archives · Stack Hall interior](interior.jpg)

## Construction

`recordBank` addresses each bank, side, and shelf independently. Shelf lights are a stable function of the seed, station, side and row. LOD1 groups adjacent cells in pairs, LOD2 in fours. Near-detail glints are omitted above a 15,000-cell worst-case estimate; the room never needs one mesh per lamp.

Open `/models.html?model=star-wars%2Fjedi-temple-stack-hall` or import `buildStackHall` and `stackProfile` from `@scenurgy/star-wars-pack/levels/jedi-temple/annex`. Build with `await buildStackHall(0, { cutaway: false })`. Local +Y is up. The [socket convention, inspection layers and optical budgets](../README.md) apply to every variant.

## Editable examples

From left to right: **Jedi Archives · Stack Hall**, **Cobalt aisle**, **Amber index**. All three are settings for one builder.

![Three generated examples](presets.jpg)

## Parameters

Lift any combination out of `stackProfile.defaults`. The table records the actual inspector steps, not a list of fixed configurations. Material controls affect only parts using that finish. RGB entries use packed sRGB integers. LOD in the script argument takes precedence over the inspector field.

| Field          | Meaning                  | Range / step     | Default |
| -------------- | ------------------------ | ---------------- | ------- |
| `portalWidth`  | Clear width (m)          | 1.6…3.2 / 0.05   | 2.4     |
| `portalHeight` | Clear height (m)         | 2.2…3.2 / 0.05   | 2.8     |
| `wall`         | Field stone              | RGB              | #384946 |
| `stone`        | Column stone             | RGB              | #122724 |
| `trim`         | Carved trim              | RGB              | #7f9da6 |
| `floor`        | Pavement                 | RGB              | #575864 |
| `inlay`        | Inlaid bands             | RGB              | #194944 |
| `gold`         | Metal leaf               | RGB              | #877953 |
| `fabric`       | Textiles                 | RGB              | #233664 |
| `glass`        | Glass tint               | RGB              | #5897c9 |
| `opacity`      | Pane opacity             | 0.14…0.94 / 0.01 | 0.22    |
| `softLight`    | Lantern colour           | RGB              | #bffbfd |
| `coolLight`    | Cold source              | RGB              | #32967a |
| `emission`     | Lamp strength            | 0…3 / 0.05       | 0.95    |
| `polish`       | Stone polish             | 0…1 / 0.01       | 0.61    |
| `grain`        | Mineral grain            | 0…1 / 0.01       | 0.17    |
| `seed`         | Surface seed             | 0…65535 / 1      | 875     |
| `lod`          | LOD · near / mid / far   | 0…2 / 1          | 0       |
| `width`        | Hall width (m)           | 12…26 / 0.1      | 15.4    |
| `depth`        | Hall depth (m)           | 18…38 / 0.1      | 24      |
| `height`       | Hall height (m)          | 6.4…13 / 0.1     | 9.3     |
| `banks`        | Freestanding pairs       | 1…3 / 1          | 2       |
| `rows`         | Indexed shelves          | 12…36 / 1        | 24      |
| `cells`        | Long-face cells          | 5…27 / 1         | 18      |
| `thickness`    | Rack thickness (m)       | 0.84…2.4 / 0.01  | 1.53    |
| `aisle`        | Central aisle (m)        | 3.2…5.4 / 0.1    | 3.6     |
| `occupancy`    | Illuminated cells        | 0.16…1 / 0.01    | 0.84    |
| `clearance`    | Top reveal (m)           | 0.22…1.9 / 0.01  | 0.71    |
| `panels`       | Wall panel groups        | 3…12 / 1         | 6       |
| `cutaway`      | Peel roof and near walls | off / on         | true    |
| `nightSky`     | Stars behind glazing     | off / on         | false   |
| `rearExit`     | Opposite passage         | off / on         | false   |

## Optical checks

![Same camera, LOD 0 through 2](detail-levels.jpg)

Interior camera: `[0.68, 1.65, -10.73] → [0, 2.77, 6]`, vertical FOV 1.06 rad. The views above use the live Models renderer; the optical budget includes complete geometry even when showing a cutaway.

| LOD | Triangles | Resident bytes | Draws | Semantic parts | Contact faces |
| --- | --------: | -------------: | ----: | -------------: | ------------: |
| 0   |     45764 |        4891320 |    20 |           1117 |           336 |
| 1   |      6696 |         989328 |    20 |            701 |           336 |
| 2   |      4110 |         233892 |    19 |            541 |           336 |
