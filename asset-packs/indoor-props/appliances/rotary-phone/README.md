# Rotary telephone

Desk telephone with raised dial, cradled handset and a swept helical cord.

![Rotary telephone, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Home telephone**, not a concept illustration. Open `/models.html?model=indoor-props/rotary-phone` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Home telephone**: Cream case with dark dial and a coiled cord.
- **Lacquered exchange**: Large dark enamel case with a broad receiver.
- **Compact desk set**: Short cradle and brightly coloured case.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`      | 159 … 314 mm |    1 |       225 | Width across the telephone base.                                                     |
| `depth`      | 153 … 342 mm |    1 |       229 | Depth of the base.                                                                   |
| `height`     | 42 … 133 mm  |    1 |        83 | Base height.                                                                         |
| `dialRadius` | 37 … 88 mm   |    1 |        59 | Radius of the dial before fitting.                                                   |
| `holes`      | 8 … 12       |    1 |        10 | Number of finger positions.                                                          |
| `receiver`   | 186 … 363 mm |    1 |       278 | Overall receiver span before ear caps.                                               |
| `lift`       | 19 … 86 mm   |    1 |        47 | Height of the handset cradle.                                                        |
| `coils`      | 0 … 18       |    1 |        11 | Number of cord coils. Zero removes the flex.                                         |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#d7caac` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#465051` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 288.6 × 159.0 × 229.0 mm. Pick families: `base`, `dial`, `cradle`, `handset`, `cord`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      6052 |       131352 |     5 |            23 |
| 1   |      2260 |        52152 |     5 |            23 |
| 2   |       192 |         6720 |     3 |             8 |

## Native Models review

![Rotary telephone · Home telephone · native Babylon HD](context.jpg)

**Rotary telephone · Home telephone** · 6,052 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
