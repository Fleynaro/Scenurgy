# Screwdriver

Turned driver with an independently tapered grip, steel shank, collar, tip and longitudinal soft inserts.

![Screwdriver, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Bench driver**, not a concept illustration. Open `/models.html?model=indoor-props/screwdriver` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Bench driver**: Broad ribbed grip with a medium shank.
- **Precision driver**: Narrow grip, small tip and contrasting rotating heel.
- **Stubby driver**: Bulbous grip and a very short shank.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `handle`   | 49 … 169 mm  |    1 |       113 | Length of the handle.                                                                |
| `radius`   | 8 … 31 mm    |    1 |        19 | Main grip radius.                                                                    |
| `shaft`    | 37 … 267 mm  |    1 |       121 | Exposed shank length.                                                                |
| `gauge`    | 2 … 7 mm     |    1 |         4 | Radius of the steel shank.                                                           |
| `nose`     | 0.48 … 0.97  | 0.01 |      0.74 | Grip radius at the collar relative to the palm end.                                  |
| `flutes`   | 0 … 12       |    1 |         6 | Long rubber ribs around the grip.                                                    |
| `tip`      | 5 … 26 mm    |    1 |        14 | Tapered end length.                                                                  |
| `cap`      | 2 … 17 mm    |    1 |         8 | Colour-coded heel cap length.                                                        |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#c74433` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#f4bc51` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 256.0 × 42.1 × 38.0 mm. Pick families: `grip`, `shank`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       724 |        22776 |     4 |            11 |
| 1   |       388 |        12696 |     4 |            11 |
| 2   |       140 |         4680 |     4 |             5 |

## Native Models review

![Screwdriver · Bench driver · native Babylon HD](context.jpg)

**Screwdriver · Bench driver** · 724 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
