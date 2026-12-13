# Jedi Temple · Beacon Room

## HD inspection

![Circular pad, blue floor strips and a bank of wall consoles](../../hd/jedi-temple-beacon-room.jpg)

**Jedi Temple · Beacon Room** · LOD 0 · 4,414 triangles · 18 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[All annex modules](../README.md) · [Builder](index.ts) · [Reference: комната 1](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%BA%D0%BE%D0%BC%D0%BD%D0%B0%D1%82%D0%B0%201)

The opposing stations, twin screens, and raised central walkway match the footprint labelled **Beacon room** on the Movie Battles II map. This is a visual inference about a fan map, not a claim about the canonical position of a scene.

![Jedi Temple · Beacon Room interior](interior.jpg)

## Construction

`beaconStation` builds the aligned ceiling head, lens, two displays and individually indexed consoles. The bridge remains at the entry datum; only the side wells descend, by `drop / steps` per tread. Fixture supports are rooted on each bay floor and the upper axial path remains clear.

Open `/models.html?model=star-wars%2Fjedi-temple-beacon-room` or import `buildBeaconRoom` and `beaconProfile` from `@scenurgy/star-wars-pack/levels/jedi-temple/annex`. Build with `await buildBeaconRoom(0, { cutaway: false })`. Local +Y is up. The [socket convention, inspection layers and optical budgets](../README.md) apply to every variant.

## Editable examples

From left to right: **Jedi Temple · Beacon Room**, **Compact relay**, **Through station**. All three are settings for one builder.

![Three generated examples](presets.jpg)

## Parameters

Lift any combination out of `beaconProfile.defaults`. The table records the actual inspector steps, not a list of fixed configurations. Material controls affect only parts using that finish. RGB entries use packed sRGB integers. LOD in the script argument takes precedence over the inspector field.

| Field          | Meaning                  | Range / step     | Default |
| -------------- | ------------------------ | ---------------- | ------- |
| `portalWidth`  | Clear width (m)          | 1.6…3.2 / 0.05   | 2.4     |
| `portalHeight` | Clear height (m)         | 2.2…3.2 / 0.05   | 2.8     |
| `wall`         | Field stone              | RGB              | #9da6b7 |
| `stone`        | Column stone             | RGB              | #182537 |
| `trim`         | Carved trim              | RGB              | #d3d6e4 |
| `floor`        | Pavement                 | RGB              | #9b9cab |
| `inlay`        | Inlaid bands             | RGB              | #46698c |
| `gold`         | Metal leaf               | RGB              | #c69655 |
| `fabric`       | Textiles                 | RGB              | #233664 |
| `glass`        | Glass tint               | RGB              | #5897c9 |
| `opacity`      | Pane opacity             | 0.14…0.94 / 0.01 | 0.22    |
| `softLight`    | Lantern colour           | RGB              | #faf9ff |
| `coolLight`    | Cold source              | RGB              | #548dff |
| `emission`     | Lamp strength            | 0…3 / 0.05       | 1.25    |
| `polish`       | Stone polish             | 0…1 / 0.01       | 0.56    |
| `grain`        | Mineral grain            | 0…1 / 0.01       | 0.09    |
| `seed`         | Surface seed             | 0…65535 / 1      | 875     |
| `lod`          | LOD · near / mid / far   | 0…2 / 1          | 0       |
| `width`        | Room width (m)           | 13…20 / 0.1      | 14      |
| `depth`        | Room depth (m)           | 9…16 / 0.1       | 11      |
| `height`       | Ceiling (m)              | 4.3…7 / 0.1      | 4.7     |
| `spine`        | Bridge width (m)         | 3.2…4.6 / 0.1    | 3.5     |
| `drop`         | Recess depth (m)         | 0.35…0.79 / 0.01 | 0.54    |
| `steps`        | Steps per flank          | 3…5 / 1          | 3       |
| `screenPairs`  | Console pairs            | 1…4 / 1          | 3       |
| `displayWidth` | Wall display span (m)    | 1.12…2.08 / 0.01 | 1.73    |
| `lensRadius`   | Lens radius (m)          | 0.33…0.57 / 0.01 | 0.47    |
| `decks`        | Equipped sides           | 1…2 / 1          | 2       |
| `cutaway`      | Peel roof and near walls | off / on         | true    |
| `nightSky`     | Stars behind glazing     | off / on         | false   |
| `rearExit`     | Opposite passage         | off / on         | false   |

## Optical checks

![Same camera, LOD 0 through 2](detail-levels.jpg)

Interior camera: `[1.5, 1.62, -4.01] → [-3.38, 1.31, 1.44]`, vertical FOV 1.12 rad. The views above use the live Models renderer; the optical budget includes complete geometry even when showing a cutaway.

| LOD | Triangles | Resident bytes | Draws | Semantic parts | Contact faces |
| --- | --------: | -------------: | ----: | -------------: | ------------: |
| 0   |      4414 |        2624948 |    18 |            316 |          1772 |
| 1   |      3034 |         770924 |    18 |            284 |          1772 |
| 2   |      2098 |         117132 |    18 |            220 |          1772 |
