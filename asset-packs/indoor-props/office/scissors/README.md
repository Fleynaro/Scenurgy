# Paper scissors

Rounded craft scissors with independently proportioned finger loops, offset shanks and a pivot cap.

![Paper scissors, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Stationery**, not a concept illustration. Open `/models.html?model=indoor-props/scissors` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Stationery**: Wide lower loop and contrasting fastener.
- **School craft**: Short broad ends, symmetric small loops and soft rims.
- **Tailoring desk**: Extended shanks with long asymmetric loops.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key           | Range        | Step |   Default | Meaning                                                                              |
| ------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`      | 58 … 163 mm  |    1 |       101 | Span from pivot to rounded ends.                                                     |
| `width`       | 5 … 21 mm    |    1 |        12 | Width of each metal arm.                                                             |
| `handle`      | 38 … 103 mm  |    1 |        67 | Distance from pivot to loop centres.                                                 |
| `loopWidth`   | 11 … 31 mm   |    1 |        17 | Thumb opening radius.                                                                |
| `fingerRatio` | 1 … 2.2      | 0.01 |      1.58 | Ratio between the long finger loop and the thumb loop.                               |
| `padding`     | 2 … 7 mm     |    1 |         4 | Radius of the molded edge before curvature fitting.                                  |
| `spread`      | 0 … 27 deg   |    1 |        10 | Opening half-angle of the two arms.                                                  |
| `pivot`       | 4 … 13 mm    |    1 |         8 | Radius of the fastener.                                                              |
| `size`        | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`       | 0 … 16777215 |    1 | `#33769d` | Main coating, packed sRGB8.                                                          |
| `trim`        | 0 … 16777215 |    1 | `#f4a243` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`    | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`      | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`        | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`         | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 203.3 × 10.6 × 107.3 mm. Pick families: `arms`, `grip`, `joint`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      2000 |        47136 |     4 |            10 |
| 1   |       692 |        16056 |     3 |             9 |
| 2   |       260 |         7704 |     3 |             9 |

## Native Models review

![Paper scissors · Stationery · native Babylon HD](context.jpg)

**Paper scissors · Stationery** · 2,000 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
