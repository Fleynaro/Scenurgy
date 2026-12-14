# Insulated wire

A continuous wound lead with adjustable turns, open ends, conductor exposure and termination sleeves.

![Insulated wire, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Patch lead**, not a concept illustration. Open `/models.html?model=indoor-props/wire` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Patch lead**: Three oval windings and exposed copper tips.
- **Short jumper**: Single winding with minimal terminal sleeves.
- **Coiled extension**: Large six-turn jacketed cable without bare conductor.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `radius`   | 14 … 145 mm  |    1 |        48 | Coil centreline radius.                                                              |
| `turns`    | 1 … 8        |    1 |         3 | Complete turns around the coil axis.                                                 |
| `gauge`    | 1 … 6 mm     |  0.1 |       2.6 | Outside radius of the jacket.                                                        |
| `gap`      | 0 … 10 mm    |    1 |         1 | Free vertical space between neighbouring turns.                                      |
| `tail`     | 20 … 158 mm  |    1 |        72 | Tangent length of each lead.                                                         |
| `strip`    | 0 … 32 mm    |    1 |        13 | Exposed copper at either end. Zero leaves both ends insulated.                       |
| `sleeve`   | 0 … 18 mm    |    1 |         8 | Length of the terminal sleeve.                                                       |
| `flatten`  | 0.6 … 1      | 0.01 |      0.86 | Depth-to-width ratio, fitted to the minimum jacket bend radius.                      |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#156a88` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#ec8e4c` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 170.0 × 25.3 × 88.5 mm. Pick families: `lead`, `sleeve`, `copper`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      3452 |        69960 |     3 |             7 |
| 1   |      1236 |        26424 |     3 |             7 |
| 2   |       300 |         6504 |     1 |             3 |

## Native Models review

![Insulated wire · Patch lead · native Babylon HD](context.jpg)

**Insulated wire · Patch lead** · 3,452 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
