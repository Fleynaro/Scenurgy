# Jedi Temple · Briefing Room

## HD inspection

![Tiered curved benches surrounding the central projection ring](../../hd/jedi-temple-briefing-room.jpg)

**Jedi Temple · Briefing Room** · LOD 0 · 7,882 triangles · 19 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[All annex modules](../README.md) · [Builder](index.ts) · [Reference: комната 3](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%BA%D0%BE%D0%BC%D0%BD%D0%B0%D1%82%D0%B0%203)

The map’s **Briefing room** has the characteristic fan-shaped seating. The supplied three views show the ascending side banks, bronze light surrounds, transparent display and projected sphere. This is not labelled the Temple war room or assigned to a film scene.

![Jedi Temple · Briefing Room interior](interior.jpg)

![Upper landing, stairs, projector and curved seating](entry.jpg)

## Construction

The first landing is Y=0, the stage Y=−`drop`. `rearExit` moves the entire `projectionScreen` group aside for a genuine lower route. Each wedge has a physical riser and a separate seat inlay. `holoProjector` turns an independently mounted base around Y; the illuminated orbit lies in an inclined plane. The globe and orbit are static optical geometry without collision. Set `globe=0` for an idle projector.

Open `/models.html?model=star-wars%2Fjedi-temple-briefing-room` or import `buildBriefingRoom` and `briefingProfile` from `@scenurgy/star-wars-pack/levels/jedi-temple/annex`. Build with `await buildBriefingRoom(0, { cutaway: false })`. Local +Y is up. The [socket convention, inspection layers and optical budgets](../README.md) apply to every variant.

## Editable examples

From left to right: **Jedi Temple · Briefing Room**, **Teaching stage**, **Lower gallery**. All three are settings for one builder.

![Three generated examples](presets.jpg)

## Parameters

Lift any combination out of `briefingProfile.defaults`. The table records the actual inspector steps, not a list of fixed configurations. Material controls affect only parts using that finish. RGB entries use packed sRGB integers. LOD in the script argument takes precedence over the inspector field.

| Field          | Meaning                       | Range / step     | Default |
| -------------- | ----------------------------- | ---------------- | ------- |
| `portalWidth`  | Clear width (m)               | 1.6…3.2 / 0.05   | 2.4     |
| `portalHeight` | Clear height (m)              | 2.2…3.2 / 0.05   | 2.8     |
| `wall`         | Field stone                   | RGB              | #cac9cc |
| `stone`        | Column stone                  | RGB              | #48526a |
| `trim`         | Carved trim                   | RGB              | #e6e4df |
| `floor`        | Pavement                      | RGB              | #9b99a3 |
| `inlay`        | Inlaid bands                  | RGB              | #535b6e |
| `gold`         | Metal leaf                    | RGB              | #a26841 |
| `fabric`       | Textiles                      | RGB              | #685044 |
| `glass`        | Glass tint                    | RGB              | #559fed |
| `opacity`      | Pane opacity                  | 0.14…0.94 / 0.01 | 0.16    |
| `softLight`    | Lantern colour                | RGB              | #fff3db |
| `coolLight`    | Cold source                   | RGB              | #5aabfb |
| `emission`     | Lamp strength                 | 0…3 / 0.05       | 1.25    |
| `polish`       | Stone polish                  | 0…1 / 0.01       | 0.61    |
| `grain`        | Mineral grain                 | 0…1 / 0.01       | 0.08    |
| `seed`         | Surface seed                  | 0…65535 / 1      | 875     |
| `lod`          | LOD · near / mid / far        | 0…2 / 1          | 0       |
| `width`        | Theatre width (m)             | 14.4…21 / 0.1    | 15.8    |
| `depth`        | Theatre depth (m)             | 16.4…24 / 0.1    | 17.6    |
| `height`       | Ceiling above entrance (m)    | 5.3…8.2 / 0.1    | 6.5     |
| `drop`         | Stage below entrance (m)      | 1.35…2.4 / 0.05  | 1.95    |
| `steps`        | Number of risers              | 10…16 / 1        | 12      |
| `run`          | Total stair run (m)           | 3.3…4.6 / 0.1    | 4       |
| `ranks`        | Rows per bank                 | 2…6 / 1          | 4       |
| `seats`        | Seats per rank                | 5…13 / 1         | 9       |
| `pitch`        | Rise per rank (m)             | 0.3…0.48 / 0.01  | 0.42    |
| `arcAngle`     | Seating sector (degrees)      | 62…88 / 1        | 81      |
| `fins`         | Luminous piers per wall       | 6…14 / 1         | 9       |
| `radius`       | Projector radius (m)          | 0.69…1.09 / 0.01 | 0.98    |
| `globe`        | Projection radius · 0 off (m) | 0…2.1 / 0.1      | 1.7     |
| `tilt`         | Inclination (degrees)         | -38…38 / 1       | 21      |
| `rays`         | Projector channels            | 12…42 / 1        | 26      |
| `cutaway`      | Peel roof and near walls      | off / on         | true    |
| `nightSky`     | Stars behind glazing          | off / on         | false   |
| `rearExit`     | Opposite passage              | off / on         | false   |

## Optical checks

![Same camera, LOD 0 through 2](detail-levels.jpg)

Interior camera: `[4.78, 1.82, -3.65] → [-0.1, 0.31, 1.63]`, vertical FOV 1.09 rad. The views above use the live Models renderer; the optical budget includes complete geometry even when showing a cutaway.

| LOD | Triangles | Resident bytes | Draws | Semantic parts | Contact faces |
| --- | --------: | -------------: | ----: | -------------: | ------------: |
| 0   |      7882 |        2825500 |    19 |            332 |          2454 |
| 1   |      5668 |         922856 |    19 |            316 |          2454 |
| 2   |      3694 |         209412 |    19 |            282 |          2454 |
