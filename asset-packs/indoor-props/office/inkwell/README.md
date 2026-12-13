# Inkwell

Desk ink vessel with domed reservoir, foot, hinge, raised lid and visible ink meniscus.

![Inkwell, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Writing room**, not a concept illustration. Open `/models.html?model=indoor-props/inkwell` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Writing room**: Lacquered bottle with open brass cap.
- **Monastic desk**: Plain squat vessel with an open mouth and no fittings.
- **Calligraphy set**: High reservoir, raised foot and twelve small brass studs.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `radius`    | 19 … 76 mm   |    1 |        46 | Reservoir radius.                                                                    |
| `height`    | 23 … 103 mm  |    1 |        54 | Height from plinth to neck.                                                          |
| `neck`      | 8 … 34 mm    |    1 |        21 | Neck opening radius before fitting.                                                  |
| `foot`      | 2 … 21 mm    |    1 |         8 | Thickness of the broad foot.                                                         |
| `rim`       | 2 … 9 mm     |    1 |         4 | Width of the mouth ring.                                                             |
| `fill`      | 0.1 … 1      | 0.01 |       0.8 | Position of the ink surface within the neck.                                         |
| `ornaments` | 0 … 12       |    1 |         6 | Small metal points around the foot.                                                  |
| `lid`       | 0 … 34 mm    |    1 |        15 | Height of the opened stopper. Zero omits lid and hinge.                              |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#22374a` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#bc9254` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.45 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 114.1 × 112.0 × 114.1 mm. Pick families: `base`, `bottle`, `ink`, `stopper`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      4924 |        94968 |     4 |            13 |
| 1   |      1316 |        27144 |     4 |            13 |
| 2   |       252 |         6744 |     4 |             7 |

## Native Models review

![Inkwell · Writing room · native Babylon HD](context.jpg)

**Inkwell · Writing room** · 4,924 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
