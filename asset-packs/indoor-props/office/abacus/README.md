# Abacus

Framed counting rack with horizontal rods, independently split beads and a graduated divider.

![Abacus, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Classroom rack**, not a concept illustration. Open `/models.html?model=indoor-props/abacus` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Classroom rack**: Seven rows with grouped colour changes.
- **Small counter**: Four lines of six beads and a thin frame.
- **Ledger rack**: Tall twelve-rail frame with large beads.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `rows`      | 3 … 12       |    1 |         7 | Horizontal counting rows.                                                            |
| `beads`     | 4 … 13       |    1 |        10 | Bead count per row.                                                                  |
| `radius`    | 6 … 19 mm    |    1 |        11 | Outer bead radius.                                                                   |
| `thickness` | 6 … 24 mm    |    1 |        13 | Axial width of a bead.                                                               |
| `travel`    | 39 … 213 mm  |    1 |        92 | Empty working run on every rail.                                                     |
| `clearance` | 3 … 18 mm    |    1 |         7 | Air gap between rows.                                                                |
| `frame`     | 7 … 31 mm    |    1 |        18 | Cross-section of rails around the rack.                                              |
| `shift`     | 0 … 12       |    1 |         3 | Initial count shifted to the left on the first row.                                  |
| `stride`    | 0 … 7        |    1 |         2 | Count increment between adjacent rows.                                               |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#925b35` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#bb3d34` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 268.0 × 239.0 × 24.5 mm. Pick families: `frame`, `rails`, `rows`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      6644 |       218424 |     5 |           151 |
| 1   |      2204 |        74664 |     4 |            81 |
| 2   |       972 |        37704 |     4 |            81 |

## Native Models review

![Abacus · Classroom rack · native Babylon HD](context.jpg)

**Abacus · Classroom rack** · 6,644 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
