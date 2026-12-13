# Bench vise

Adjustable shop vise with two free jaw faces, a running screw, padded jaws and sliding tommy bar.

![Bench vise, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Bench blue**, not a concept illustration. Open `/models.html?model=indoor-props/bench-vise` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Bench blue**: Medium casting with half-open jaws.
- **Jewel work**: Small vise with narrow padded jaws.
- **Wide engineering vise**: High pedestal and broad sliding bar.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 67 … 196 mm  |    1 |       142 | Jaw width.                                                                           |
| `opening`  | 0 … 170 mm   |    1 |        62 | Clear distance between inner faces.                                                  |
| `height`   | 83 … 231 mm  |    1 |       153 | Height to the top edge.                                                              |
| `cheek`    | 13 … 46 mm   |    1 |        31 | Thickness behind each face.                                                          |
| `foot`     | 0.81 … 1.56  | 0.01 |      1.15 | Base diameter relative to jaw span.                                                  |
| `bar`      | 60 … 245 mm  |    1 |       157 | Length of the sliding bar.                                                           |
| `offset`   | -0.35 … 0.35 | 0.01 |      0.09 | Slide past the hub, relative to bar length.                                          |
| `ribs`     | 0 … 11       |    1 |         6 | Surface ridges on the moving jaw.                                                    |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#336289` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#e7bc57` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 224.6 × 153.0 × 182.3 mm. Pick families: `base`, `jaw`, `lead`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1908 |        58776 |     3 |            17 |
| 1   |       476 |        13320 |     3 |            11 |
| 2   |       172 |         6984 |     3 |             9 |

## Native Models review

![Bench vise · Bench blue · native Babylon HD](context.jpg)

**Bench vise · Bench blue** · 1,908 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
