# Freestanding cooker

Oven with ceramic cooktop rings, control rail, plinth and an independent warming drawer.

![Freestanding cooker, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Family range**, not a concept illustration. Open `/models.html?model=indoor-props/cooker` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Family range**: Four zones and a warming drawer.
- **Studio oven**: Two zones on a compact narrow appliance.
- **Wide kitchen**: Six zones and a high splash guard.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range         | Step |   Default | Meaning                                                                              |
| ----------- | ------------- | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`     | 465 … 1140 mm |    1 |       635 | Cooktop width.                                                                       |
| `height`    | 650 … 1120 mm |    1 |       875 | Finished hob height.                                                                 |
| `depth`     | 420 … 840 mm  |    1 |       625 | Counter depth.                                                                       |
| `columns`   | 1 … 4         |    1 |         2 | Heating zones per row.                                                               |
| `rows`      | 1 … 3         |    1 |         2 | Number of heating rows.                                                              |
| `drawer`    | 0 … 219 mm    |    1 |       143 | Lower warming compartment height; zero removes it.                                   |
| `dialCount` | 1 … 9         |    1 |         6 | Rotary controls on the front console.                                                |
| `guard`     | 0 … 170 mm    |    1 |        51 | Raised rear splash guard.                                                            |
| `size`      | 0.5 … 2 ×     | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215  |    1 | `#c0c5cc` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215  |    1 | `#ad5746` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1         | 0.01 |      0.61 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1         | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1         | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2         |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 635.0 × 926.0 × 677.0 mm. Pick families: `case`, `hob`, `oven`, `drawer`, `control`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      7076 |       149592 |     6 |            27 |
| 1   |      2396 |        49896 |     6 |            21 |
| 2   |       508 |        14760 |     5 |            17 |

## Native Models review

![Freestanding cooker · Family range · native Babylon HD](context.jpg)

**Freestanding cooker · Family range** · 7,076 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
