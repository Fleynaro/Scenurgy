# Loudspeaker

Ported loudspeaker with concentric woofer surrounds, recessed cones and a separate tweeter.

![Loudspeaker, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Bookshelf pair component**, not a concept illustration. Open `/models.html?model=indoor-props/loudspeaker` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Bookshelf pair component**: Two drivers and a small front reflex vent.
- **Compact sealed box**: Short enclosure with one driver and no port.
- **Floor column**: Four vertically stacked cones in a tall enamel cabinet.

## Retained Gallery inspection

**Interact**: individual woofer excursion.
The cones flex at the baffle while their dust caps remain rigid. No audio simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 116 … 390 mm |    1 |       218 | Cabinet width.                                                                       |
| `height`   | 190 … 930 mm |    1 |       432 | Cabinet height.                                                                      |
| `depth`    | 86 … 380 mm  |    1 |       247 | Enclosure depth.                                                                     |
| `woofers`  | 1 … 4        |    1 |         2 | Number of low-frequency drivers.                                                     |
| `fill`     | 0.55 … 0.94  | 0.01 |      0.87 | Driver diameter as a fraction of its available cell.                                 |
| `tweeter`  | 16 … 64 mm   |    1 |        34 | High-frequency driver radius subject to fit.                                         |
| `port`     | 0 … 26 mm    |    1 |        17 | Bass vent radius. Zero selects a sealed front.                                       |
| `screws`   | 3 … 8        |    1 |         6 | Fasteners around each woofer.                                                        |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#81543c` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#c6b29a` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 218.0 × 432.0 × 271.1 mm. Pick families: `cabinet`, `drivers`, `baffle`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      4104 |        89856 |     5 |            23 |
| 1   |      1072 |        22800 |     5 |            11 |
| 2   |       264 |         7344 |     5 |             8 |

## Native Models review

![Loudspeaker · Bookshelf pair component · native Babylon HD](context.jpg)

**Loudspeaker · Bookshelf pair component** · 4,104 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
