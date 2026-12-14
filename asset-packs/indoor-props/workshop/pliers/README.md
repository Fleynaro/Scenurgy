# Pliers

Crossed plier jaws with a central pivot, opposing grips and individually spaced serrations.

![Pliers, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Combination pliers**, not a concept illustration. Open `/models.html?model=indoor-props/pliers` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Combination pliers**: Bright insulated grips and short shaped jaws.
- **Long nose**: Slender extended working faces with a compact grip.
- **Wide grip**: Large pivot and broad handle spread.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`   | 70 … 210 mm  |    1 |       126 | Pivot to handle heel.                                                                |
| `jaw`      | 20 … 85 mm   |    1 |        48 | Pivot to jaw tip.                                                                    |
| `spread`   | 21 … 92 mm   |    1 |        57 | Grip centre spacing at the heels.                                                    |
| `gap`      | 0 … 26 mm    |    1 |         7 | Inside separation at the jaw tips.                                                   |
| `cheek`    | 5 … 15 mm    |    1 |         9 | Width behind each working face.                                                      |
| `grip`     | 5 … 14 mm    |    1 |         9 | Handle covering radius.                                                              |
| `pivot`    | 7 … 24 mm    |    1 |        14 | Pivot casting radius.                                                                |
| `teeth`    | 0 … 13       |    1 |         7 | Serration count on each working face.                                                |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#c44938` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#f4bb4d` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 175.6 × 19.3 × 75.8 mm. Pick families: `jaw`, `shaft`, `grip`, `pivot`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1080 |        42192 |     4 |            26 |
| 1   |       400 |        13920 |     4 |            12 |
| 2   |       188 |         7272 |     2 |             9 |

## Native Models review

![Pliers · Combination pliers · native Babylon HD](context.jpg)

**Pliers · Combination pliers** · 1,080 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
