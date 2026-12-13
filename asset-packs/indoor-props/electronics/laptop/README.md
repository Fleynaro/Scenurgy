# Laptop computer

Open clamshell notebook with an actual pivot, key deck, hinge barrels, trackpad and panel.

![Laptop computer, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Silver notebook**, not a concept illustration. Open `/models.html?model=indoor-props/laptop` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Silver notebook**: Balanced ultrabook with a large multi-touch pad.
- **Field terminal**: Thick rubberised edge and four knuckles.
- **Netbook**: Compact body with a narrow touch surface.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key            | Range        | Step |   Default | Meaning                                                                              |
| -------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`        | 237 … 445 mm |    1 |       344 | Case width.                                                                          |
| `depth`        | 165 … 310 mm |    1 |       237 | Base depth.                                                                          |
| `thickness`    | 8 … 34 mm    |    1 |        15 | Bottom case thickness.                                                               |
| `screenHeight` | 140 … 300 mm |    1 |       212 | Display housing height.                                                              |
| `rim`          | 4 … 26 mm    |    1 |        11 | Display border.                                                                      |
| `columns`      | 10 … 18      |    1 |        14 | Keys across the deck.                                                                |
| `rows`         | 4 … 7        |    1 |         6 | Number of key rows.                                                                  |
| `padWidth`     | 55 … 167 mm  |    1 |       114 | Touchpad width.                                                                      |
| `hinges`       | 1 … 4        |    1 |         2 | Number of coaxial hinge knuckles.                                                    |
| `size`         | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`        | 0 … 16777215 |    1 | `#9ea9b6` | Main coating, packed sRGB8.                                                          |
| `trim`         | 0 … 16777215 |    1 | `#283242` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`     | 0 … 1        | 0.01 |      0.77 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`       | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`         | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`          | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 344.0 × 227.0 × 237.0 mm. Pick families: `base`, `lid`, `input`, `hinge`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      4112 |       233760 |     6 |            92 |
| 1   |      1156 |        60504 |     6 |            91 |
| 2   |       116 |         5112 |     5 |             7 |

## Native Models review

![Laptop computer · Silver notebook · native Babylon HD](context.jpg)

**Laptop computer · Silver notebook** · 4,112 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
