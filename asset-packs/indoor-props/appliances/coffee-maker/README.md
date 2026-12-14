# Coffee maker

Espresso station with group heads, pressure gauge, raised cup rail and channelled drip tray.

![Coffee maker, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Home espresso**, not a concept illustration. Open `/models.html?model=indoor-props/coffee-maker` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Home espresso**: Single brew head and a brass-ring gauge.
- **Coffee bar**: Three groups and a broad cup warmer.
- **Counter compact**: Slim button-operated unit without gauge or rail.

## Retained Gallery inspection

**Interact**: removable drip tray. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 185 … 542 mm |    1 |       316 | Width of the housing.                                                                |
| `height`   | 265 … 610 mm |    1 |       402 | Overall height.                                                                      |
| `depth`    | 210 … 536 mm |    1 |       342 | Footprint depth.                                                                     |
| `heads`    | 1 … 3        |    1 |         1 | Brew groups above the tray.                                                          |
| `slots`    | 4 … 18       |    1 |        11 | Tray drainage grooves.                                                               |
| `dial`     | 0 … 44 mm    |    1 |        28 | Pressure gauge radius; zero omits the gauge.                                         |
| `buttons`  | 1 … 7        |    1 |         3 | Selector buttons.                                                                    |
| `rail`     | 0 … 42 mm    |    1 |        20 | Raised cup-surround height.                                                          |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#984336` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#e8b360` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 316.0 × 422.0 × 400.2 mm. Pick families: `frame`, `tray`, `brew`, `gauge`, `control`, `warmer`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1032 |        42480 |     7 |            26 |
| 1   |       508 |        20904 |     7 |            25 |
| 2   |       212 |         8568 |     5 |            11 |

## Native Models review

![Coffee maker · Home espresso · native Babylon HD](context.jpg)

**Coffee maker · Home espresso** · 1,032 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
