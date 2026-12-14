# Hair dryer

Handheld air dryer with tapered nozzle, inlet filter, hanging loop and grip controls.

![Hair dryer, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Home dryer**, not a concept illustration. Open `/models.html?model=indoor-props/hair-dryer` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Home dryer**: Rounded shell, tapered nozzle and two sliders.
- **Compact dryer**: Short handle and broad diffuser.
- **Salon concentrator**: Long narrow nozzle with extended swept grip.

## Retained Gallery inspection

**Interact**: two-stage concentrator removal. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `length`   | 135 … 368 mm |    1 |       249 | Motor casing length.                                                                 |
| `radius`   | 29 … 78 mm   |    1 |        54 | Outer housing radius.                                                                |
| `nozzle`   | 20 … 134 mm  |    1 |        92 | Concentrator extension.                                                              |
| `outlet`   | 0.25 … 0.85  | 0.01 |      0.49 | Relative outlet radius.                                                              |
| `handle`   | 85 … 223 mm  |    1 |       165 | Handle length.                                                                       |
| `sweep`    | 0 … 60 mm    |    1 |        36 | Handle offset at the heel.                                                           |
| `keys`     | 0 … 3        |    1 |         2 | Slider switch count.                                                                 |
| `vents`    | 3 … 13       |    1 |         7 | Inlet ribs across the end cap.                                                       |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#6c426d` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#f3bc96` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 351.5 × 241.0 × 108.0 mm. Pick families: `motor`, `nozzle`, `grip`, `inlet`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1400 |        37776 |     5 |            15 |
| 1   |       500 |        12984 |     4 |             8 |
| 2   |       140 |         4680 |     3 |             5 |

## Native Models review

![Hair dryer · Home dryer · native Babylon HD](context.jpg)

**Hair dryer · Home dryer** · 1,400 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
