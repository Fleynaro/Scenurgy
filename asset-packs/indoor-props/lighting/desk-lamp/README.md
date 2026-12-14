# Desk lamp

Jointed task lamp with two separate arms, articulated hinge hardware, angled shade and broad circular foot.

![Desk lamp, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Architect lamp**, not a concept illustration. Open `/models.html?model=indoor-props/desk-lamp` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Architect lamp**: Twin upper and lower links, broad enamel reflector.
- **Reading light**: Low compact arm with a short downward reflector.
- **Inspection lamp**: Long three-bar arm with cool-coloured glass.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `radius`     | 55 … 154 mm  |    1 |        94 | Radius of the weighted foot.                                                         |
| `lift`       | 120 … 486 mm |    1 |       284 | Height of the main elbow above the stand.                                            |
| `reach`      | 89 … 401 mm  |    1 |       221 | Horizontal throw from elbow to shade.                                                |
| `setback`    | 0 … 148 mm   |    1 |        66 | Elbow displacement behind the hinge.                                                 |
| `shade`      | 37 … 140 mm  |    1 |        91 | Radius of the shade mouth.                                                           |
| `length`     | 47 … 229 mm  |    1 |       125 | Length of the shade.                                                                 |
| `angle`      | 0 … 68 deg   |    1 |        28 | Forward tilt of the head from vertical.                                              |
| `bars`       | 1 … 3        |    1 |         2 | Link bars per stage.                                                                 |
| `lightColor` | 0 … 16777215 |    1 | `#ffd58d` | Emissive glass colour, packed sRGB8.                                                 |
| `brightness` | 0 … 2        | 0.01 |      0.58 | Self-emission, not a scene light or luminous flux. Zero gives an unlit material.     |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#276c68` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#d9a15d` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.52 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 391.0 × 376.0 × 188.0 mm. Pick families: `foot`, `links`, `joints`, `shade`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1196 |        37128 |     4 |            13 |
| 1   |       572 |        18408 |     4 |            13 |
| 2   |       336 |        11232 |     4 |            12 |

## Native Models review

![Desk lamp · Architect lamp · native Babylon HD](context.jpg)

**Desk lamp · Architect lamp** · 1,196 triangles · 1 live practical.

[HD settings and reproduction](../../README.md#native-models-review)
