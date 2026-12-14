# Blender

Tapered transparent jug with a measuring scale, side handle, removable lid and powered base.

![Blender, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Glass jug**, not a concept illustration. Open `/models.html?model=indoor-props/blender` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Glass jug**: Conical mixing jug with a row of pushbuttons.
- **Bar mixer**: Wide container on a low all-metal base.
- **Tall pitcher**: Deep narrow jug with extended handle.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key           | Range        | Step |   Default | Meaning                                                                              |
| ------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `base`        | 120 … 246 mm |    1 |       171 | Drive housing width.                                                                 |
| `motorHeight` | 82 … 230 mm  |    1 |       147 | Drive casing height.                                                                 |
| `jarHeight`   | 134 … 352 mm |    1 |       239 | Height of the glass body.                                                            |
| `mouth`       | 58 … 121 mm  |    1 |        89 | Jug opening radius.                                                                  |
| `heel`        | 34 … 77 mm   |    1 |        54 | Seating ring radius before fitting to the drive.                                     |
| `handle`      | 25 … 78 mm   |    1 |        47 | Handle stand-off at its apex.                                                        |
| `marks`       | 2 … 12       |    1 |         7 | Graduations on the jug.                                                              |
| `keys`        | 1 … 8        |    1 |         4 | Front control buttons.                                                               |
| `size`        | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`       | 0 … 16777215 |    1 | `#317774` | Main coating, packed sRGB8.                                                          |
| `trim`        | 0 … 16777215 |    1 | `#eeb654` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`    | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`      | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`        | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`         | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 222.1 × 419.0 × 186.0 mm. Pick families: `drive`, `jug`, `control`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1268 |        40152 |     5 |            17 |
| 1   |       440 |        13008 |     4 |            10 |
| 2   |       176 |         5568 |     4 |             6 |

## Native Models review

![Blender · Glass jug · native Babylon HD](context.jpg)

**Blender · Glass jug** · 1,268 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

[Compare Standard and Ultra geometry with fixed HD materials](../../README.md#geometry-inspection)
