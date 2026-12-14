# Stapler

Hinged desk stapler with a steel feed magazine, inset anvil and an inclined press.

![Stapler, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Desk press**, not a concept illustration. Open `/models.html?model=indoor-props/stapler` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Desk press**: Compact blue shell with a ribbed thumb pad.
- **Pocket stapler**: Short body and a smooth slim cover.
- **Archive press**: Long lever, large throat and extra side fittings.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key           | Range        | Step |   Default | Meaning                                                                              |
| ------------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`      | 92 … 311 mm  |    1 |       174 | Length along the desk.                                                               |
| `width`       | 21 … 84 mm   |    1 |        46 | Base width.                                                                          |
| `sole`        | 5 … 23 mm    |    1 |        11 | Thickness of the anti-slip pad.                                                      |
| `clearance`   | 5 … 54 mm    |    1 |        21 | Distance between anvil and magazine.                                                 |
| `pressHeight` | 9 … 56 mm    |    1 |        26 | Height of the pressing cover.                                                        |
| `slope`       | 0 … 21 mm    |    1 |         9 | Change in nose height along the press.                                               |
| `pins`        | 1 … 5        |    1 |         2 | Pivot-side fasteners.                                                                |
| `ribs`        | 0 … 16       |    1 |         8 | Rubber thumb ribs on the press.                                                      |
| `size`        | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`       | 0 … 16777215 |    1 | `#375c77` | Main coating, packed sRGB8.                                                          |
| `trim`        | 0 … 16777215 |    1 | `#e68448` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`    | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`      | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`        | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`         | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 46.0 × 81.1 × 174.0 mm. Pick families: `base`, `hinge`, `feed`, `lever`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       628 |        34296 |     4 |            15 |
| 1   |       212 |        10296 |     4 |            15 |
| 2   |        60 |         3240 |     4 |             5 |

## Native Models review

![Stapler · Desk press · native Babylon HD](context.jpg)

**Stapler · Desk press** · 628 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
