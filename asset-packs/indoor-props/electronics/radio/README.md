# Radio receiver

Portable receiver with vernier dial, pierced grille, tuning knobs, carrying loop and telescopic aerial.

![Radio receiver, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Transistor set**, not a concept illustration. Open `/models.html?model=indoor-props/radio` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Transistor set**: Turquoise fascia and a portable arch.
- **Table receiver**: Broad stationary cabinet with no aerial or handle.
- **Pocket receiver**: Small sealed case with a long external aerial.

## Retained Gallery inspection

**Interact**: vernier knob and needle; optional telescopic aerial. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`      | 170 … 530 mm |    1 |       325 | Width across the front.                                                              |
| `height`     | 102 … 320 mm |    1 |       196 | Cabinet height.                                                                      |
| `depth`      | 55 … 220 mm  |    1 |       110 | Front to rear cabinet depth.                                                         |
| `slats`      | 5 … 22       |    1 |        13 | Raised grille bars.                                                                  |
| `knobs`      | 1 … 5        |    1 |         2 | Independent knobs below the dial.                                                    |
| `dialHeight` | 20 … 69 mm   |    1 |        42 | Dial height before fitting into the upper half.                                      |
| `handle`     | 0 … 88 mm    |    1 |        49 | Clear handle height. Zero removes the handle.                                        |
| `aerial`     | 0 … 370 mm   |    1 |       121 | Extended antenna height.                                                             |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#2b807d` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#e2b773` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 325.0 × 317.2 × 129.0 mm. Pick families: `cabinet`, `grille`, `tuner`, `controls`, `carry`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      2024 |        80976 |     8 |            44 |
| 1   |       628 |        22200 |     7 |            23 |
| 2   |       172 |         5928 |     6 |             7 |

## Native Models review

![Radio receiver · Transistor set · native Babylon HD](context.jpg)

**Radio receiver · Transistor set** · 2,024 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
