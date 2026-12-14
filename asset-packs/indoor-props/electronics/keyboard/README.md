# Keyboard

Staggered key matrix with sculpted rows, a wide space bar and an optional numeric island.

![Keyboard, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Workstation**, not a concept illustration. Open `/models.html?model=indoor-props/keyboard` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Workstation**: Full number pad with tall, dark keycaps.
- **Travel board**: Flat compact keyboard without a numeric block.
- **Terminal**: Thick rim, deep caps and separate macro column.

## Retained Gallery inspection

**Interact**: Escape, Return and Space key travel.
Three marked switches move independently; the rest remain batched. No typing emulator.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `columns`    | 10 … 16      |    1 |        13 | Main row count across; the final row reserves space for a long key.                  |
| `rows`       | 4 … 7        |    1 |         6 | Rows including the modifier row.                                                     |
| `pitch`      | 14 … 23 mm   |    1 |        19 | Centre spacing shared by both key fields.                                            |
| `travel`     | 2 … 12 mm    |    1 |         7 | Visible key height above the switch plate.                                           |
| `stagger`    | 0 … 5 mm     |    1 |         3 | Lateral offset every other row.                                                      |
| `rim`        | 3 … 16 mm    |    1 |         8 | Edge allowance around the keys.                                                      |
| `padColumns` | 0 … 5        |    1 |         4 | Number pad width in keys. Zero removes the entire island.                            |
| `rise`       | 0 … 12 mm    |    1 |         6 | Total sculpting rise from front row to rear.                                         |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#36425a` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#64dacc` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 353.4 × 28.4 × 130.0 mm. Pick families: `chassis`, `keys`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      5452 |       313224 |     6 |           193 |
| 1   |      1176 |        63504 |     5 |            98 |
| 2   |       504 |        27216 |     5 |            42 |

## Native Models review

![Keyboard · Workstation · native Babylon HD](context.jpg)

**Keyboard · Workstation** · 5,452 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
