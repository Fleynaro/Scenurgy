# Tool case

Moulded carry box with separate halves, raised grip, latch plates and strengthening ribs.

![Tool case, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Repair case**, not a concept illustration. Open `/models.html?model=indoor-props/tool-case` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Repair case**: Two bright catches with a raised handle.
- **Instrument box**: Small shallow case with a single catch.
- **Large tool chest**: Four catches, raised lid and reinforced face.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`     | 215 … 685 mm |    1 |       421 | Span of the lid.                                                                     |
| `depth`     | 123 … 405 mm |    1 |       233 | Front to back span.                                                                  |
| `height`    | 84 … 327 mm  |    1 |       181 | Case height before handle.                                                           |
| `lidShare`  | 0.16 … 0.61  | 0.01 |      0.33 | Fraction of the total height occupied by the lid.                                    |
| `catches`   | 1 … 5        |    1 |         2 | Number of locking tabs across the lid.                                               |
| `ribs`      | 0 … 12       |    1 |         6 | Moulded ribs across the front panel.                                                 |
| `lift`      | 16 … 123 mm  |    1 |        52 | Inside height of the carrying loop.                                                  |
| `gripWidth` | 0.22 … 0.8   | 0.01 |      0.44 | Carrying loop width relative to the case.                                            |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#303c46` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#eb9a32` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 424.0 × 241.0 × 246.0 mm. Pick families: `body`, `carry`, `latch`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       704 |        41088 |     4 |            16 |
| 1   |       192 |        10368 |     4 |            16 |
| 2   |        96 |         5184 |     4 |             8 |

## Native Models review

![Tool case · Repair case · native Babylon HD](context.jpg)

**Tool case · Repair case** · 704 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
