# Integrated circuit

Dual inline package with separate metal legs, pin-one witness, bent shoulders and printed traces.

![Integrated circuit, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Logic package**, not a concept illustration. Open `/models.html?model=indoor-props/integrated-circuit` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Logic package**: Sixteen leads on a 2.54 mm grid.
- **Ceramic DIP**: Wide ceramic body and closely spaced shoulders.
- **Miniature package**: Short six-pin housing with a single index line.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `pins`      | 3 … 24       |    1 |         8 | Leads per long side. The package grows with pitch.                                   |
| `pitch`     | 1 … 5 mm     | 0.01 |      2.54 | Lead centre spacing.                                                                 |
| `bodyWidth` | 4 … 18 mm    |  0.1 |       7.4 | Moulding width excluding the leads.                                                  |
| `thickness` | 1 … 6 mm     |  0.1 |       3.4 | Vertical body thickness.                                                             |
| `standoff`  | 1 … 9 mm     |  0.1 |       3.3 | Lead drop to the board.                                                              |
| `reach`     | 0.5 … 5 mm   |  0.1 |       1.4 | Shoulder projection on each side.                                                    |
| `leadShare` | 0.12 … 0.8   | 0.01 |      0.27 | Lead width divided by pitch.                                                         |
| `markLines` | 0 … 5        |    1 |         3 | Printed identification strokes.                                                      |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#2e3035` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#efe7c9` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.02 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 20.3 × 6.7 × 10.4 mm. Pick families: `package`, `pins`, `mark`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1532 |        88104 |     3 |            37 |
| 1   |       424 |        22320 |     3 |            34 |
| 2   |       108 |         5832 |     2 |             9 |

## Native Models review

![Integrated circuit · Logic package · native Babylon HD](context.jpg)

**Integrated circuit · Logic package** · 1,532 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
