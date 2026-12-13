# Workshop hammer

Household joinery mallet with a through handle, cast central eye and interchangeable face caps.

![Workshop hammer, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Joinery mallet**, not a concept illustration. Open `/models.html?model=indoor-props/hammer` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Joinery mallet**: Cylindrical soft faces and a long molded grip.
- **Craft mallet**: Short turned handle and small unbanded grip.
- **Flooring mallet**: Wide replaceable pads with a heavy ribbed grip.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`   | 176 … 489 mm |    1 |       329 | Handle reach from the centre eye.                                                    |
| `span`     | 65 … 181 mm  |    1 |       121 | Head length across both faces.                                                       |
| `radius`   | 15 … 44 mm   |    1 |        26 | Diameter control expressed as the face radius.                                       |
| `grip`     | 9 … 25 mm    |    1 |        16 | Handle radius at the heel.                                                           |
| `taper`    | 0.5 … 1      | 0.01 |      0.78 | Relative shaft radius at the head.                                                   |
| `sleeve`   | 0.1 … 0.8    | 0.01 |      0.43 | Fraction of the handle under the grip.                                               |
| `bands`    | 0 … 14       |    1 |         6 | Raised rings along the grip.                                                         |
| `caps`     | 4 … 31 mm    |    1 |        15 | Width of the soft striking caps before fitting.                                      |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#30445a` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#edb442` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 355.0 × 52.0 × 121.0 mm. Pick families: `shaft`, `grip`, `head`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       724 |        22776 |     5 |            11 |
| 1   |       388 |        12696 |     5 |            11 |
| 2   |       140 |         4680 |     4 |             5 |

## Native Models review

![Workshop hammer · Joinery mallet · native Babylon HD](context.jpg)

**Workshop hammer · Joinery mallet** · 724 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
