# Microwave oven

Countertop oven with glazed door, service vents, button panel and independent handle.

![Microwave oven, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Countertop**, not a concept illustration. Open `/models.html?model=indoor-props/microwave` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Countertop**: Digital keypad with a steel handle.
- **Mechanical compact**: Small front with only a rotary control.
- **Flush black**: Handleless dark glass with broad touch controls.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 350 … 720 mm |    1 |       514 | Case width.                                                                          |
| `height`   | 198 … 492 mm |    1 |       305 | Case height.                                                                         |
| `depth`    | 239 … 540 mm |    1 |       373 | Case depth.                                                                          |
| `console`  | 55 … 158 mm  |    1 |       109 | Control column width.                                                                |
| `rim`      | 12 … 52 mm   |    1 |        31 | Window border.                                                                       |
| `keys`     | 0 … 5        |    1 |         3 | Number of control rows.                                                              |
| `vents`    | 3 … 24       |    1 |        12 | Exhaust slot count.                                                                  |
| `standOff` | 0 … 38 mm    |    1 |        19 | Handle clearance. Zero gives a flush glass door.                                     |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#c8cbce` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#53839e` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |       0.5 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 515.5 × 305.0 × 417.0 mm. Pick families: `case`, `door`, `panel`, `handle`, `exhaust`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1084 |        52584 |     6 |            29 |
| 1   |       332 |        14088 |     5 |            17 |
| 2   |       160 |         6336 |     5 |             8 |

## Native Models review

![Microwave oven · Countertop · native Babylon HD](context.jpg)

**Microwave oven · Countertop** · 1,084 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
