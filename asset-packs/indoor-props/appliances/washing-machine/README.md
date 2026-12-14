# Washing machine

Front-loading washer with separate drum glass, seal, detergent drawer, controls and service hatch.

![Washing machine, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Front loader**, not a concept illustration. Open `/models.html?model=indoor-props/washing-machine` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Front loader**: Standard-width unit with an enamel housing.
- **Slim studio**: Shallow case with a narrow rim and fewer controls.
- **Commercial drum**: Large steel body and a broad access ring.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range         | Step |   Default | Meaning                                                                              |
| ---------- | ------------- | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 470 … 810 mm  |    1 |       604 | Housing width.                                                                       |
| `height`   | 650 … 1140 mm |    1 |       857 | Counter height.                                                                      |
| `depth`    | 390 … 855 mm  |    1 |       595 | Housing depth.                                                                       |
| `diameter` | 260 … 640 mm  |    1 |       458 | Requested porthole diameter before fitting to the front.                             |
| `rim`      | 9 … 65 mm     |    1 |        35 | Width of the door rim.                                                               |
| `buttons`  | 1 … 7         |    1 |         4 | Small selector keys.                                                                 |
| `plinth`   | 20 … 97 mm    |    1 |        57 | Lower service panel height.                                                          |
| `handle`   | 0 … 39 mm     |    1 |        19 | Depth of the catch; zero makes it flush.                                             |
| `size`     | 0.5 … 2 ×     | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215  |    1 | `#f2f0ea` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215  |    1 | `#3080a1` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1         | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1         | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1         | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2         |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 604.0 × 857.0 × 658.0 mm. Pick families: `cabinet`, `door`, `drawer`, `control`, `service`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1668 |        53784 |     5 |            16 |
| 1   |       552 |        16752 |     5 |            15 |
| 2   |       172 |         6984 |     5 |             9 |

## Native Models review

![Washing machine · Front loader · native Babylon HD](context.jpg)

**Washing machine · Front loader** · 1,668 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

[Compare Standard and Ultra geometry with fixed HD materials](../../README.md#geometry-inspection)
