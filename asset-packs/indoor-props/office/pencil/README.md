# Drawing pencil

Lacquered wooden pencil with revealed wood, coloured core, ferrule grooves and replaceable-looking eraser.

![Drawing pencil, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Graphite**, not a concept illustration. Open `/models.html?model=indoor-props/pencil` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Graphite**: Golden lacquer with a dark core and pink eraser.
- **Watercolour**: Thick blue lead without a ferrule or eraser.
- **Sketch stub**: Short broad barrel, thick charcoal and fully exposed grain.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`     | 55 … 221 mm  |    1 |       161 | Painted stock length.                                                                |
| `radius`     | 2 … 11 mm    |  0.5 |         4 | Outside radius.                                                                      |
| `lead`       | 0.4 … 4 mm   |  0.1 |       1.2 | Core radius before fitting to the stock.                                             |
| `woodLength` | 6 … 37 mm    |    1 |        14 | Exposed wood taper.                                                                  |
| `point`      | 0 … 7 mm     |    1 |         3 | Visible colour core.                                                                 |
| `eraser`     | 0 … 28 mm    |    1 |        12 | Length beyond the ferrule, zero omits the fitting.                                   |
| `grooves`    | 0 … 6        |    1 |         3 | Crimp grooves in the metal ferrule.                                                  |
| `stripe`     | 0 … 0.42     | 0.01 |      0.17 | Width of the long back stripe relative to pencil diameter.                           |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#e3a141` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#30373c` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 199.0 × 9.1 × 9.1 mm. Pick families: `stock`, `tail`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       636 |        21096 |     5 |             9 |
| 1   |       316 |        10536 |     5 |             9 |
| 2   |       140 |         4680 |     5 |             5 |

## Native Models review

![Drawing pencil · Graphite · native Babylon HD](context.jpg)

**Drawing pencil · Graphite** · 636 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
