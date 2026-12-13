# Light bulb

Exposed incandescent-style bulb with wound base, glass envelope, lead supports and configurable filaments.

![Light bulb, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Clear service bulb**, not a concept illustration. Open `/models.html?model=indoor-props/light-bulb` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Clear service bulb**: A near-spherical envelope and four warm filaments.
- **Globe filament**: Large globe with a short neck and six pale filaments.
- **Candle lamp**: Narrow long envelope on a small screw fitting.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key            | Range        | Step |   Default | Meaning                                                                              |
| -------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `radius`       | 15 … 64 mm   |    1 |        31 | Widest radius of the glass envelope.                                                 |
| `rise`         | 19 … 84 mm   |    1 |        39 | Half height of the envelope.                                                         |
| `threadRadius` | 6 … 22 mm    |    1 |        13 | Base radius before fitting to the glass.                                             |
| `turns`        | 2 … 7        |    1 |         4 | Thread turns.                                                                        |
| `spacing`      | 3 … 7 mm     |    1 |         5 | Pitch of the threaded base.                                                          |
| `neck`         | 6 … 44 mm    |    1 |        21 | Neck length above the ferrule.                                                       |
| `filaments`    | 1 … 7        |    1 |         4 | Parallel visible filament strands.                                                   |
| `tilt`         | 0 … 0.35     | 0.01 |      0.17 | Top displacement as a fraction of globe radius.                                      |
| `lightColor`   | 0 … 16777215 |    1 | `#ffd58d` | Emissive glass colour, packed sRGB8.                                                 |
| `brightness`   | 0 … 2        | 0.01 |      0.58 | Self-emission, not a scene light or luminous flux. Zero gives an unlit material.     |
| `size`         | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`        | 0 … 16777215 |    1 | `#b9b9ae` | Main coating, packed sRGB8.                                                          |
| `trim`         | 0 … 16777215 |    1 | `#66503e` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`     | 0 … 1        | 0.01 |      0.87 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`       | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`         | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`          | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 62.0 × 112.1 × 62.0 mm. Pick families: `fitting`, `envelope`, `mount`, `filament`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      3840 |        83280 |     7 |            19 |
| 1   |      1344 |        31248 |     7 |            15 |
| 2   |       236 |         7416 |     6 |            10 |

## Native Models review

![Light bulb · Clear service bulb · native Babylon HD](context.jpg)

**Light bulb · Clear service bulb** · 3,840 triangles · 1 live practical.

[HD settings and reproduction](../../README.md#native-models-review)
