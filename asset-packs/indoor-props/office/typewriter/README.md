# Typewriter

Mechanical writing machine with a raised platen, carriage knobs, type basket and stepped round keys.

![Typewriter, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Newsroom**, not a concept illustration. Open `/models.html?model=indoor-props/typewriter` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Newsroom**: Cream paper, dark shell, round keys and a carriage return.
- **Portable**: Small frame with a short platen and no paper.
- **Ledger machine**: Large cast body with five rows and a wide sheet.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 258 … 525 mm |    1 |       389 | Width of the machine.                                                                |
| `depth`    | 202 … 431 mm |    1 |       316 | Front to rear span.                                                                  |
| `height`   | 73 … 213 mm  |    1 |       127 | Height at the rear of the sloped deck.                                               |
| `columns`  | 8 … 16       |    1 |        12 | Key columns per row.                                                                 |
| `rows`     | 3 … 5        |    1 |         4 | Key rows before the space bar.                                                       |
| `platen`   | 11 … 38 mm   |    1 |        24 | Carriage roller radius.                                                              |
| `paper`    | 0 … 331 mm   |    1 |       158 | Visible paper above the roller. Zero removes it.                                     |
| `margin`   | 0.05 … 0.22  | 0.01 |      0.13 | Left and right paper margins relative to the carriage.                               |
| `lever`    | 0 … 117 mm   |    1 |        65 | Carriage return projection.                                                          |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#25333d` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#d5b37f` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.42 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 472.2 × 302.8 × 316.0 mm. Pick families: `frame`, `carriage`, `basket`, `keys`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      5312 |       186816 |     7 |           152 |
| 1   |      2912 |        98112 |     6 |           104 |
| 2   |       160 |         6336 |     5 |             8 |

## Native Models review

![Typewriter · Newsroom · native Babylon HD](context.jpg)

**Typewriter · Newsroom** · 5,312 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
