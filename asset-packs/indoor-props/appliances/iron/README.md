# Clothes iron

Pressed sole with a tapered nose, arched hand grip, steam selector and filler cap.

![Clothes iron, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Steam iron**, not a concept illustration. Open `/models.html?model=indoor-props/iron` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Steam iron**: Tall steam tank and dark grip.
- **Dry press**: Solid, short, vent-free casting with a low arch.
- **Travel iron**: Small pointed sole with a narrow handle.

## Retained Gallery inspection

**Interact**: marked mechanical temperature selector.
Near and Mid only. The flanking mark travels with the selector while the tick scale stays fixed. No thermal simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`     | 156 … 371 mm |    1 |       276 | Sole length.                                                                         |
| `width`      | 68 … 169 mm  |    1 |       116 | Width across the heel.                                                               |
| `bodyHeight` | 35 … 121 mm  |    1 |        72 | Tank height.                                                                         |
| `gripHeight` | 32 … 96 mm   |    1 |        61 | Handle rise above the tank.                                                          |
| `gripRadius` | 7 … 21 mm    |    1 |        15 | Grip radius before fitting to the arch curvature.                                    |
| `tip`        | 0.19 … 0.49  | 0.01 |      0.41 | Fraction of the sole tapered towards the nose.                                       |
| `ports`      | 0 … 10       |    1 |         7 | Steam apertures along each side.                                                     |
| `dial`       | 9 … 27 mm    |    1 |        21 | Temperature selector radius.                                                         |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#37758a` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#f0c562` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 116.0 × 155.0 × 276.0 mm. Pick families: `sole`, `tank`, `steam`, `handle`, `controls`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1700 |        46776 |     4 |            21 |
| 1   |       404 |        10680 |     4 |             7 |
| 2   |       144 |         4992 |     4 |             6 |

## Native Models review

![Clothes iron · Steam iron · native Babylon HD](context.jpg)

**Clothes iron · Steam iron** · 1,700 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
