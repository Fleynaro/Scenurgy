# Sewing machine

Cantilevered sewing head with a feed bed, thread spool, presser foot and hand wheel.

![Sewing machine, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Domestic machine**, not a concept illustration. Open `/models.html?model=indoor-props/sewing-machine` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Domestic machine**: Enamel case with two stitch selectors.
- **Mechanical machine**: Dark casting, visible hand wheel and a narrow bed.
- **Quilting station**: Deep throat and long work bed with extra selectors.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`     | 265 … 620 mm |    1 |       442 | Length of the machine bed.                                                           |
| `depth`     | 119 … 301 mm |    1 |       196 | Bed depth.                                                                           |
| `height`    | 189 … 433 mm |    1 |       317 | Arm height above the base.                                                           |
| `throat`    | 0.29 … 0.65  | 0.01 |      0.52 | Gap between the needle housing and the upright.                                      |
| `bed`       | 18 … 67 mm   |    1 |        38 | Thickness of the working platform.                                                   |
| `wheel`     | 28 … 85 mm   |    1 |        53 | Hand-wheel radius.                                                                   |
| `spool`     | 0 … 67 mm    |    1 |        39 | Height of thread on the bobbin. Zero leaves an empty spindle.                        |
| `selectors` | 0 … 4        |    1 |         2 | Stitch-selection controls.                                                           |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#eee8d8` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#2b8384` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 470.3 × 411.0 × 196.0 mm. Pick families: `frame`, `head`, `drive`, `thread`, `control`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       864 |        32832 |     4 |            12 |
| 1   |       368 |        13152 |     4 |            12 |
| 2   |       160 |         6336 |     4 |             8 |

## Native Models review

![Sewing machine · Domestic machine · native Babylon HD](context.jpg)

**Sewing machine · Domestic machine** · 864 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
