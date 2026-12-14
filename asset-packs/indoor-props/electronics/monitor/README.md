# Monitor

Flat-panel display with adjustable bezel, stand offset, chin, status strip and desktop foot.

![Monitor, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Studio panel**, not a concept illustration. Open `/models.html?model=indoor-props/monitor` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Studio panel**: Narrow trim and broad display.
- **Tall reference**: Portrait-oriented thick bezel and high support.
- **Panoramic**: Wide low panel with an extended base.

## Retained Gallery inspection

**Interact**: adjustable stand height. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key         | Range        | Step |   Default | Meaning                                                                              |
| ----------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`     | 305 … 940 mm |    1 |       585 | Outside horizontal extent.                                                           |
| `height`    | 210 … 560 mm |    1 |       342 | Outside panel height.                                                                |
| `thickness` | 12 … 86 mm   |    1 |        31 | Housing thickness.                                                                   |
| `bezel`     | 3 … 34 mm    |    1 |        11 | Width of the border around the active area.                                          |
| `chin`      | 6 … 45 mm    |    1 |        17 | Extra space below the image.                                                         |
| `lift`      | 28 … 250 mm  |    1 |        85 | Space under the screen.                                                              |
| `postWidth` | 18 … 130 mm  |    1 |        54 | Centre support width.                                                                |
| `footDepth` | 100 … 340 mm |    1 |       194 | Front to back span of the stand.                                                     |
| `size`      | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`     | 0 … 16777215 |    1 | `#313a45` | Main coating, packed sRGB8.                                                          |
| `trim`      | 0 … 16777215 |    1 | `#6dbdff` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`  | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`    | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`      | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`       | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 585.0 × 427.0 × 194.0 mm. Pick families: `stand`, `display`, `controls`, `cooling`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |       656 |        31584 |     6 |            28 |
| 1   |       200 |         7920 |     5 |            10 |
| 2   |        60 |         3240 |     4 |             5 |

## Native Models review

![Monitor · Studio panel · native Babylon HD](context.jpg)

**Monitor · Studio panel** · 656 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
