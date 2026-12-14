# Hand drill

Traditional geared crank drill with a timber grip, visible drive wheel, spindle and auxiliary knob.

![Hand drill, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Cabinet shop**, not a concept illustration. Open `/models.html?model=indoor-props/hand-drill` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Cabinet shop**: Red frame with a brass hand wheel.
- **Small hand brace**: Short handle with a narrow four-spoke drive.
- **Long frame drill**: Ten spokes and a long crank arm.

## Retained Gallery inspection

**Interact**: geared crank, drive wheel and spindle. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`     | 128 … 258 mm |    1 |       188 | Axial frame length without the rear handle.                                          |
| `gripLength` | 58 … 149 mm  |    1 |       101 | Turned handle length.                                                                |
| `gripRadius` | 9 … 28 mm    |    1 |        18 | Handle radius.                                                                       |
| `wheel`      | 28 … 77 mm   |    1 |        54 | Radius of the crank wheel.                                                           |
| `spokes`     | 3 … 12       |    1 |         6 | Number of wheel spokes.                                                              |
| `offset`     | 0.42 … 0.91  | 0.01 |      0.76 | Crank radius relative to wheel radius.                                               |
| `knob`       | 13 … 53 mm   |    1 |        32 | Distance across the turning knob.                                                    |
| `collar`     | 11 … 29 mm   |    1 |        19 | Chuck shoulder radius.                                                               |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#983a31` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#ddae56` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 343.0 × 80.0 × 118.0 mm. Pick families: `drive`, `handle`, `front`, `wheel`, `crank`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1628 |        42024 |     4 |            14 |
| 1   |       700 |        19368 |     4 |            14 |
| 2   |       244 |         7416 |     4 |             8 |

## Native Models review

![Hand drill · Cabinet shop · native Babylon HD](context.jpg)

**Hand drill · Cabinet shop** · 1,628 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
