# Calculator

Desktop calculator with recessed display, addressable seven-segment digits, arithmetic keys and a solar strip.

![Calculator, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Desk total**, not a concept illustration. Open `/models.html?model=indoor-props/calculator` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Desk total**: Five-column keyboard with a solar strip.
- **Pocket**: Narrow, thin four-column layout without solar cells.
- **Engineering**: Large keypad with many columns and a long register.

## Retained Gallery inspection

**Interact**: editable seven-segment register with blank positions.
Near only. Each decimal place has ten digit stops and a blank. This is a readout, not an arithmetic evaluator.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`     | 69 … 213 mm  |    1 |       128 | Case width.                                                                          |
| `length`    | 101 … 293 mm |    1 |       183 | Case depth along the key columns.                                                    |
| `thickness` | 6 … 31 mm    |    1 |        19 | Height at the screen end.                                                            |
| `columns`   | 4 … 8        |    1 |         5 | Numeric and operator columns.                                                        |
| `rows`      | 4 … 8        |    1 |         5 | Number of key rows.                                                                  |
| `digits`    | 3 … 12       |    1 |         7 | Number of visible digit places.                                                      |
| `solar`     | 0 … 7        |    1 |         4 | Small upper solar cells. Zero removes the strip.                                     |
| `entry`     | 0 … 9999999  |    1 |     30248 | Non-negative display value, truncated to available places.                           |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#384956` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#e58549` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 128.0 × 25.1 × 183.0 mm. Pick families: `case`, `display`, `power`, `keyboard`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      2000 |       113952 |     6 |            84 |
| 1   |       384 |        20736 |     5 |            32 |
| 2   |        36 |         1944 |     3 |             3 |

## Native Models review

![Calculator · Desk total · native Babylon HD](context.jpg)

**Calculator · Desk total** · 2,000 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
