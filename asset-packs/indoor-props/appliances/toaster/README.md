# Toaster

Multi-slot toaster with lever track, browning dial, crumb tray and top trim.

![Toaster, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Breakfast toaster**, not a concept illustration. Open `/models.html?model=indoor-props/toaster` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Breakfast toaster**: Two deep slots and high side lever.
- **Long bread**: Single wide chamber in brushed metal.
- **Family size**: Four narrow slots and a lowered lever.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `slots`      | 1 … 4        |    1 |         2 | Bread openings across the top.                                                       |
| `length`     | 152 … 416 mm |    1 |       274 | Bread slot length.                                                                   |
| `gap`        | 18 … 47 mm   |    1 |        32 | Slot mouth width.                                                                    |
| `rib`        | 12 … 38 mm   |    1 |        21 | Distance across the bridge between slots.                                            |
| `height`     | 112 … 265 mm |    1 |       171 | Shell height.                                                                        |
| `rounding`   | 3 … 28 mm    |    1 |        16 | Edge bevel.                                                                          |
| `lever`      | 0.15 … 0.8   | 0.01 |      0.69 | Lever position as a fraction of the appliance height.                                |
| `dialRadius` | 9 … 33 mm    |    1 |        19 | Browning knob radius before fitting.                                                 |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#bb4436` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#e9c179` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 346.0 × 177.7 × 146.0 mm. Pick families: `body`, `rack`, `lever`, `control`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       556 |        29256 |     5 |            21 |
| 1   |       140 |         6600 |     5 |             9 |
| 2   |       100 |         4824 |     5 |             7 |

## Native Models review

![Toaster · Breakfast toaster · native Babylon HD](context.jpg)

**Toaster · Breakfast toaster** · 556 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
