# Graduated ruler

Desk scale with independently marked edges, measuring groove and coloured end blocks.

![Graduated ruler, direct near-level geometry](preview.jpg)

The CPU studio render above uses **School ruler**, not a concept illustration. Open `/models.html?model=indoor-props/ruler` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **School ruler**: Two independent printed scales and an inset blue stripe.
- **Drafting rule**: Long metal body with dense graduation marks.
- **Workshop stick**: Thick single scale with large marks.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key           | Range        | Step |   Default | Meaning                                                                              |
| ------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`      | 92 … 772 mm  |    1 |       308 | Total length.                                                                        |
| `width`       | 16 … 83 mm   |    1 |        35 | Rule width.                                                                          |
| `thickness`   | 2 … 17 mm    |    1 |         6 | Stock thickness.                                                                     |
| `margin`      | 3 … 19 mm    |    1 |         7 | Unmarked allowance at each end.                                                      |
| `division`    | 2 … 17 mm    |    1 |         5 | Tick pitch on the first edge.                                                        |
| `major`       | 2 … 10       |    1 |         5 | Number of minor ticks between large strokes.                                         |
| `secondPitch` | 0 … 19 mm    |    1 |         8 | Tick spacing opposite the primary edge. Zero disables the second scale.              |
| `channel`     | 0 … 9 mm     |    1 |         4 | Width of the central coloured insert.                                                |
| `size`        | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`       | 0 … 16777215 |    1 | `#e3bb77` | Main coating, packed sRGB8.                                                          |
| `trim`        | 0 … 16777215 |    1 | `#265277` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`    | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`      | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`        | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`         | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 308.3 × 6.5 × 35.5 mm. Pick families: `rule`, `marks`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1296 |        70560 |     3 |           100 |
| 1   |       288 |        15552 |     2 |            24 |
| 2   |        36 |         1944 |     2 |             3 |

## Native Models review

![Graduated ruler · School ruler · native Babylon HD](context.jpg)

**Graduated ruler · School ruler** · 1,296 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
