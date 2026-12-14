# Bound notebook

Closed notebook with recessed page block, cover boards, optional wire binding, ribbon and strap.

![Bound notebook, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Travel notebook**, not a concept illustration. Open `/models.html?model=indoor-props/notebook` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Travel notebook**: Wire loops, elastic closure and a contrasting ribbon.
- **Leather ledger**: Many leaves, broad boards, cloth spine and a long bookmark.
- **Reporter pad**: Short, narrow, thin pad with dense wire loops.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range          | Step |   Default | Meaning                                                                              |
| ---------- | -------------- | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 75 … 319 mm    |    1 |       154 | Cover width.                                                                         |
| `length`   | 114 … 424 mm   |    1 |       214 | Cover length.                                                                        |
| `pages`    | 28 … 503       |    1 |       181 | Leaf count.                                                                          |
| `sheet`    | 0.06 … 0.23 mm | 0.01 |      0.11 | Leaf thickness in millimetres.                                                       |
| `cover`    | 1 … 8 mm       |    1 |         3 | Thickness of each outer board.                                                       |
| `loops`    | 0 … 32         |    1 |        14 | Number of spiral binding loops. Zero gives a cloth spine.                            |
| `strap`    | 0 … 25 mm      |    1 |         9 | Elastic strap width. Zero omits it.                                                  |
| `ribbon`   | 0 … 61 mm      |    1 |        27 | Length of the ribbon visible beyond the page edge.                                   |
| `size`     | 0.5 … 2 ×      | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215   |    1 | `#315760` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215   |    1 | `#d19756` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1          | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1          | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1          | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2          |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 170.2 × 32.3 × 242.0 mm. Pick families: `book`, `paper`, `binding`, `closure`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |     11080 |       212208 |     5 |            28 |
| 1   |      1912 |        38736 |     5 |            17 |
| 2   |        48 |         2592 |     3 |             4 |

## Native Models review

![Bound notebook · Travel notebook · native Babylon HD](context.jpg)

**Bound notebook · Travel notebook** · 11,080 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
