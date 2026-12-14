# Writing pen

Turned writing pen with contrasting section, shoulder rings, pocket clip and retractable tip.

![Writing pen, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Office roller**, not a concept illustration. Open `/models.html?model=indoor-props/pen` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Office roller**: Blue lacquer and a short banded grip.
- **Pocket clicker**: Compact barrel, exposed button and slim clip.
- **Writing desk**: Large turned barrel with a brass ferrule and no clip.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`   | 72 … 189 mm  |    1 |       126 | Barrel length before the nose and button.                                            |
| `radius`   | 3 … 11 mm    |    1 |         6 | Barrel radius.                                                                       |
| `section`  | 0.15 … 0.51  | 0.01 |      0.28 | Grip length as a fraction of the barrel.                                             |
| `nose`     | 7 … 31 mm    |    1 |        17 | Metal nose length.                                                                   |
| `tip`      | 0 … 7 mm     |    1 |         3 | Exposed tip projection. Zero is retracted.                                           |
| `cap`      | 0 … 15 mm    |    1 |         6 | Rear button projection.                                                              |
| `clip`     | 0 … 0.43     | 0.01 |      0.31 | Pocket clip length as a fraction of the barrel.                                      |
| `bands`    | 0 … 8        |    1 |         3 | Textured relief bands on the section.                                                |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#1b4d70` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#2d3642` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.35 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 152.0 × 15.0 × 12.5 mm. Pick families: `barrel`, `front`, `rear`, `clip`, `grip`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       772 |        26520 |     6 |            11 |
| 1   |       372 |        12600 |     6 |            11 |
| 2   |       192 |         6912 |     5 |             8 |

## Native Models review

![Writing pen · Office roller · native Babylon HD](context.jpg)

**Writing pen · Office roller** · 772 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
