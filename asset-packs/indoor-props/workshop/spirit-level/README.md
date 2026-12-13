# Spirit level

Box-section level with two offset round witnesses and an independent central vial.

![Spirit level, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Masonry level**, not a concept illustration. Open `/models.html?model=indoor-props/spirit-level` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Masonry level**: Long beam with an angled reference vial.
- **Pocket level**: Small body with a horizontal side witness.
- **Joinery level**: Extra-long reference beam and two vertical end vials.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range         | Step |   Default | Meaning                                                                              |
| ---------- | ------------- | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`   | 175 … 1190 mm |    1 |       538 | Length of the level body.                                                            |
| `height`   | 31 … 96 mm    |    1 |        57 | Height of the rail.                                                                  |
| `depth`    | 15 … 57 mm    |    1 |        28 | Thickness of the body.                                                               |
| `endCap`   | 4 … 35 mm     |    1 |        15 | Soft cap length.                                                                     |
| `inset`    | 0.12 … 0.32   | 0.01 |      0.21 | Side vial position relative to body length.                                          |
| `bubble`   | 0.09 … 0.31   | 0.01 |      0.17 | Bubble radius as a fraction of the vial diameter.                                    |
| `marks`    | 0 … 16        |    1 |         9 | Scale ticks along the bottom face.                                                   |
| `angle`    | 0 … 90 deg    |    1 |        45 | Axis of the right vial relative to horizontal.                                       |
| `size`     | 0.5 … 2 ×     | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215  |    1 | `#e4a737` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215  |    1 | `#b7e768` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1         | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1         | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1         | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2         |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 553.0 × 59.0 × 41.5 mm. Pick families: `beam`, `vial`, `scale`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      2376 |        59328 |     5 |            21 |
| 1   |       660 |        17064 |     4 |            12 |
| 2   |       204 |         7560 |     3 |             9 |

## Native Models review

![Spirit level · Masonry level · native Babylon HD](context.jpg)

**Spirit level · Masonry level** · 2,376 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
