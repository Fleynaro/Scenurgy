# Tape measure

Retractable rule with a circular cassette, sprung lock, extendable blade and ruled graduations.

![Tape measure, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Contractor tape**, not a concept illustration. Open `/models.html?model=indoor-props/tape-measure` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Contractor tape**: Extended yellow scale and dark rubber bumpers.
- **Pocket rule**: Small cassette and a short narrow scale.
- **Survey tape**: Large case with dense ruled marks.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `radius`    | 26 … 59 mm   |    1 |        41 | Radius of the circular cassette.                                                     |
| `depth`     | 21 … 61 mm   |    1 |        37 | Thickness of the casing.                                                             |
| `extension` | 18 … 365 mm  |    1 |       184 | Straight length of tape left outside the housing.                                    |
| `width`     | 9 … 32 mm    |    1 |        21 | Tape width before limiting to the cassette.                                          |
| `spacing`   | 3 … 15 mm    |    1 |         5 | Interval between successive graduation marks.                                        |
| `major`     | 3 … 10       |    1 |         5 | Minor divisions between longer marks.                                                |
| `lock`      | 5 … 29 mm    |    1 |        16 | Width of the thumb switch.                                                           |
| `hook`      | 5 … 24 mm    |    1 |        12 | Depth of the tape hook.                                                              |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#e2a23a` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#365363` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 267.0 × 88.9 × 44.5 mm. Pick families: `housing`, `tape`, `scale`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       884 |        42168 |     6 |            43 |
| 1   |       264 |        11376 |     5 |            14 |
| 2   |       104 |         4464 |     5 |             6 |

## Native Models review

![Tape measure · Contractor tape · native Babylon HD](context.jpg)

**Tape measure · Contractor tape** · 884 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
