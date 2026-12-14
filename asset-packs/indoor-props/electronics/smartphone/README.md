# Smartphone

A thin glazed handset with configurable bezels, rear optics, side keys and earpiece.

![Smartphone, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Glass handset**, not a concept illustration. Open `/models.html?model=indoor-props/smartphone` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Glass handset**: Thin border, triple optics and polished band.
- **Rugged phone**: Wide bumper with twin camera inserts.
- **Small handset**: Single camera, short panel and large lower bezel.

## Retained Gallery inspection

**Interact**: recessed SIM tray, card and contacts.
The tray retains its rear guide inside the handset.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`     | 51 … 108 mm  |    1 |        74 | Narrow side of the handset.                                                          |
| `length`    | 95 … 204 mm  |    1 |       153 | Long side of the handset.                                                            |
| `thickness` | 5 … 23 mm    |    1 |         9 | Body below the lens module.                                                          |
| `rim`       | 1 … 10 mm    |    1 |         3 | Inset from the long edges.                                                           |
| `chin`      | 3 … 21 mm    |    1 |         8 | Inset from the ends.                                                                 |
| `cameras`   | 1 … 4        |    1 |         3 | Lenses across the rear housing.                                                      |
| `lens`      | 3 … 9 mm     |    1 |         7 | Lens radius before packing.                                                          |
| `buttons`   | 0 … 4        |    1 |         2 | Raised volume keys.                                                                  |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#485967` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#8ed0de` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.75 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 75.0 × 12.2 × 153.3 mm. Pick families: `case`, `panel`, `camera`, `controls`, `audio`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1080 |        41040 |     5 |            18 |
| 1   |       336 |        12384 |     5 |            12 |
| 2   |       108 |         4104 |     3 |             5 |

## Native Models review

![Smartphone · Glass handset · native Babylon HD](context.jpg)

**Smartphone · Glass handset** · 1,080 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
