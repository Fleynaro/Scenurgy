# Paintbrush

Flat brush with tapering wooden stem, metal ferrule, crimp ribs and individually grouped bristles.

![Paintbrush, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Flat brush**, not a concept illustration. Open `/models.html?model=indoor-props/paintbrush` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Flat brush**: Wide light bristles and a coloured lacquered handle.
- **Varnish brush**: Broad soft bundle and a short handle.
- **Detail brush**: Fine taper with narrow ferrule and long stem.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `handle`    | 77 … 235 mm  |    1 |       141 | Wooden handle length.                                                                |
| `thickness` | 8 … 32 mm    |    1 |        17 | Thickness through the ferrule.                                                       |
| `width`     | 19 … 126 mm  |    1 |        66 | Width of the bristle bundle.                                                         |
| `hair`      | 24 … 104 mm  |    1 |        56 | Length of the visible bristles.                                                      |
| `ferrule`   | 18 … 74 mm   |    1 |        39 | Length of the folded metal band.                                                     |
| `strands`   | 4 … 30       |    1 |        15 | Separate longitudinal groups in the bristle bundle.                                  |
| `spread`    | 0.7 … 1.4    | 0.01 |      1.08 | Ratio between end width and ferrule width.                                           |
| `ridges`    | 0 … 6        |    1 |         3 | Raised crimps on the metal band.                                                     |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#387667` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#e8c691` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 236.1 × 21.8 × 71.3 mm. Pick families: `shaft`, `head`, `bundle`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       972 |        54216 |     3 |            21 |
| 1   |       284 |        14376 |     3 |            21 |
| 2   |       232 |        11952 |     3 |            18 |

## Native Models review

![Paintbrush · Flat brush · native Babylon HD](context.jpg)

**Paintbrush · Flat brush** · 972 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
