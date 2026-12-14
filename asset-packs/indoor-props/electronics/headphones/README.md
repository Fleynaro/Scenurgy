# Headphones

Over-ear headphones with adjustable cups, padded headband, ear seals and an optional microphone boom.

![Headphones, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Studio cans**, not a concept illustration. Open `/models.html?model=indoor-props/headphones` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Studio cans**: Deep cushions with large over-ear drivers.
- **Communications headset**: Slim cups, short arch and forward microphone.
- **Personal stereo**: Lightweight small earphones and bright headband.

## Retained Gallery inspection

**Interact**: optional microphone boom. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `gap`      | 85 … 192 mm  |    1 |       136 | Clear spacing between ear cushions.                                                  |
| `radius`   | 24 … 64 mm   |    1 |        46 | Outside radius of each cup.                                                          |
| `cupDepth` | 15 … 56 mm   |    1 |        28 | Depth of each driver cup.                                                            |
| `pad`      | 4 … 19 mm    |    1 |        12 | Ear cushion thickness before fit.                                                    |
| `arch`     | 73 … 206 mm  |    1 |       148 | Height from ear centres to the headband crown.                                       |
| `band`     | 5 … 17 mm    |    1 |        11 | Padding radius before fitting to headband curvature.                                 |
| `boom`     | 0 … 154 mm   |    1 |         0 | Forward microphone reach. Zero omits the microphone.                                 |
| `rings`    | 0 … 3        |    1 |         1 | Trim lines on the exterior of each ear.                                              |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#43556b` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#c2844b` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 246.0 × 205.0 × 92.0 mm. Pick families: `band`, `ears`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      5016 |        96336 |     4 |            10 |
| 1   |      1736 |        34608 |     4 |            10 |
| 2   |       324 |         7800 |     3 |             7 |

## Native Models review

![Headphones · Studio cans · native Babylon HD](context.jpg)

**Headphones · Studio cans** · 5,016 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
