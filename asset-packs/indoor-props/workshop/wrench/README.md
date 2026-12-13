# Combination wrench

Combination spanner with a real open mouth, ring end, recessed handle strip and optional grip ridges.

![Combination wrench, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Combination spanner**, not a concept illustration. Open `/models.html?model=indoor-props/wrench` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Combination spanner**: Long satin shank and an orange size marker.
- **Pocket repair**: Narrow small opening and a short untextured handle.
- **Heavy shop**: Broad cheeks, large eye and eleven raised grip strips.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`     | 105 … 355 mm |    1 |       214 | Span between the ring and the shoulder of the open jaw.                              |
| `opening`    | 6 … 39 mm    |    1 |        19 | Free width between the opposing jaw faces.                                           |
| `jawDepth`   | 10 … 58 mm   |    1 |        29 | Reach of the open jaw.                                                               |
| `cheek`      | 3 … 13 mm    |    1 |         8 | Material left on each side of the open jaw.                                          |
| `ringRadius` | 5 … 29 mm    |    1 |        12 | Inside radius at the other end.                                                      |
| `stock`      | 4 … 17 mm    |    1 |         9 | Section thickness of the forging.                                                    |
| `shank`      | 9 … 33 mm    |    1 |        16 | Shaft width.                                                                         |
| `ribCount`   | 0 … 12       |    1 |         5 | Number of grip ridges over the handle inlay.                                         |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#b7c7cf` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#e58c38` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.92 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 265.6 × 11.6 × 45.2 mm. Pick families: `handle`, `socket`, `jaw`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1296 |        44640 |     4 |            13 |
| 1   |       400 |        12384 |     4 |            13 |
| 2   |       148 |         5688 |     3 |             8 |

## Native Models review

![Combination wrench · Combination spanner · native Babylon HD](context.jpg)

**Combination wrench · Combination spanner** · 1,296 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
