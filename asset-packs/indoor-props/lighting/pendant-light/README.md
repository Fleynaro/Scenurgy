# Pendant light

Ceiling rose with a suspended hub, radial arms and independently sized pendant shades.

![Pendant light, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Cluster pendant**, not a concept illustration. Open `/models.html?model=indoor-props/pendant-light` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Cluster pendant**: Four lacquered shades on paired drops.
- **Single dining light**: Single broad reflector under a long cable.
- **Gallery chandelier**: Eight shallow shades with strongly offset drops.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range         | Step |   Default | Meaning                                                                              |
| ------------ | ------------- | ---: | --------: | ------------------------------------------------------------------------------------ |
| `drop`       | 147 … 1450 mm |    1 |       480 | Cable length to the hub.                                                             |
| `arms`       | 1 … 8         |    1 |         4 | Number of illuminated drops.                                                         |
| `spread`     | 72 … 577 mm   |    1 |       242 | Radius of the pendant cluster.                                                       |
| `shade`      | 28 … 164 mm   |    1 |        87 | Desired shade radius before fitting.                                                 |
| `height`     | 37 … 248 mm   |    1 |       124 | Shade depth.                                                                         |
| `flare`      | 0.12 … 0.99   | 0.01 |       0.4 | Top-to-bottom radius ratio of a shade.                                               |
| `stagger`    | 0 … 167 mm    |    1 |        37 | Height offset for alternating drops.                                                 |
| `collar`     | 8 … 51 mm     |    1 |        25 | Length of the decorative socket.                                                     |
| `lightColor` | 0 … 16777215  |    1 | `#ffd58d` | Emissive glass colour, packed sRGB8.                                                 |
| `brightness` | 0 … 2         | 0.01 |      0.58 | Self-emission, not a scene light or luminous flux. Zero gives an unlit material.     |
| `size`       | 0.5 … 2 ×     | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215  |    1 | `#1f5856` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215  |    1 | `#e7b869` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1         | 0.01 |      0.57 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1         | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1         | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2         |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 662.4 × 763.0 × 662.4 mm. Pick families: `ceiling`, `cluster`, `pendants`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      5188 |       120984 |     4 |            27 |
| 1   |      2036 |        51000 |     4 |            27 |
| 2   |       644 |        21528 |     4 |            23 |

## Native Models review

![Pendant light · Cluster pendant · native Babylon HD](context.jpg)

**Pendant light · Cluster pendant** · 5,188 triangles · 1 live practical.

[HD settings and reproduction](../../README.md#native-models-review)
