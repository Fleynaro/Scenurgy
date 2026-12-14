# Oil lamp

Oil reservoir with a fitted burner, vented gallery, wick, chimney, flame and optional loop.

![Oil lamp, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Reading lamp**, not a concept illustration. Open `/models.html?model=indoor-props/oil-lamp` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Reading lamp**: Brass fittings, tall chimney and side handle.
- **Low chamber lamp**: Short foot, broad reservoir and low flame.
- **Tall parlour lamp**: Long slender pedestal without a side loop.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `reservoir`  | 42 … 121 mm  |    1 |        72 | Maximum radius of the reservoir.                                                     |
| `bowl`       | 22 … 78 mm   |    1 |        41 | Half height of the reservoir.                                                        |
| `pedestal`   | 0 … 165 mm   |    1 |        46 | Height above the weighted foot.                                                      |
| `chimney`    | 94 … 298 mm  |    1 |       175 | Chimney height.                                                                      |
| `waist`      | 15 … 48 mm   |    1 |        28 | Chimney radius at the rim.                                                           |
| `flame`      | 9 … 73 mm    |    1 |        41 | Height of the flame inside the chimney.                                              |
| `vents`      | 4 … 16       |    1 |         9 | Vertical gallery vents.                                                              |
| `handle`     | 0 … 75 mm    |    1 |        35 | Loop reach beyond the bowl. Zero omits it.                                           |
| `lightColor` | 0 … 16777215 |    1 | `#ff9c3d` | Emissive glass colour, packed sRGB8.                                                 |
| `brightness` | 0 … 2        | 0.01 |      0.58 | Self-emission, not a scene light or luminous flux. Zero gives an unlit material.     |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#866240` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#cf9e55` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.74 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 170.8 × 340.9 × 144.0 mm. Pick families: `base`, `fuel`, `burner`, `glass`, `bowl`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      3540 |        76632 |     7 |            19 |
| 1   |      1016 |        22128 |     6 |            10 |
| 2   |       264 |         7440 |     6 |             8 |

## Native Models review

![Oil lamp · Reading lamp · native Babylon HD](context.jpg)

**Oil lamp · Reading lamp** · 3,540 triangles · 1 live practical.

[HD settings and reproduction](../../README.md#native-models-review)
