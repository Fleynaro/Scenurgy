# Computer mouse

Sculpted pointing device with a palm dome, separate rocker buttons, encoder and grip inserts.

![Computer mouse, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Office mouse**, not a concept illustration. Open `/models.html?model=indoor-props/mouse` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Office mouse**: Rounded shell and two thumb switches.
- **Compact pointer**: Low narrow shell without side buttons.
- **Wide palm rest**: High grip, four auxiliary buttons and a wide scroll wheel.

## Retained Gallery inspection

**Interact**: separate left and right rocker travel.
Inspect either rocker without moving the other or the encoder. No OS input events.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key            | Range        | Step |   Default | Meaning                                                                              |
| -------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`       | 75 … 168 mm  |    1 |       121 | Front to rear span.                                                                  |
| `width`        | 42 … 96 mm   |    1 |        65 | Grip width.                                                                          |
| `rise`         | 22 … 66 mm   |    1 |        39 | Height of the palm cap.                                                              |
| `split`        | 1 … 8 mm     |    1 |         3 | Separation of the main buttons.                                                      |
| `rollerWidth`  | 4 … 13 mm    |    1 |         9 | Width of the wheel.                                                                  |
| `rollerRadius` | 4 … 13 mm    |    1 |         9 | Wheel radius.                                                                        |
| `buttons`      | 0 … 4        |    1 |         2 | Count of thumb controls on the side.                                                 |
| `grip`         | 0 … 8        |    1 |         4 | Flutes on each side skirt.                                                           |
| `size`         | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`        | 0 … 16777215 |    1 | `#e9e8dd` | Main coating, packed sRGB8.                                                          |
| `trim`         | 0 … 16777215 |    1 | `#f57946` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`     | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`       | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`         | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`          | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 66.2 × 41.4 × 121.0 mm. Pick families: `base`, `palm`, `switches`, `grips`, `scroll`, `thumb`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      3612 |        71496 |     3 |            15 |
| 1   |       764 |        14664 |     3 |             7 |
| 2   |       220 |         4584 |     3 |             5 |

## Native Models review

![Computer mouse · Office mouse · native Babylon HD](context.jpg)

**Computer mouse · Office mouse** · 3,612 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
