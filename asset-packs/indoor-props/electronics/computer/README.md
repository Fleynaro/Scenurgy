# Desktop computer

Vented tower with drive caddies, a replaceable fascia, power ring and front connections.

![Desktop computer, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Graphite tower**, not a concept illustration. Open `/models.html?model=indoor-props/computer` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Graphite tower**: Full height two-drive tower with orange controls.
- **Archive workstation**: Pale chassis with four removable media bays.
- **Mini server**: Drive-free narrow enclosure with deep ventilation.

## Retained Gallery inspection

**Interact**: one sliding tray per fitted media bay. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`    | 150 … 310 mm |    1 |       210 | Width across the case.                                                               |
| `height`   | 270 … 620 mm |    1 |       440 | Case height excluding feet.                                                          |
| `depth`    | 250 … 580 mm |    1 |       415 | Backplane to fascia depth.                                                           |
| `bays`     | 0 … 4        |    1 |         2 | Independent media bays above the inlet.                                              |
| `vents`    | 3 … 22       |    1 |        13 | Front intake slats.                                                                  |
| `ports`    | 1 … 6        |    1 |         3 | Front connection count.                                                              |
| `rail`     | 5 … 24 mm    |    1 |        14 | Fascia side rail width.                                                              |
| `feet`     | 4 … 24 mm    |    1 |        11 | Isolation pad height.                                                                |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#3e4955` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#ff9436` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.57 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 210.8 × 451.0 × 428.5 mm. Pick families: `frame`, `feet`, `power`, `ports`, `drives`, `inlet`, `panel`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1460 |        79608 |     5 |            39 |
| 1   |       400 |        19680 |     5 |            28 |
| 2   |       124 |         6120 |     3 |             9 |

## Native Models review

![Desktop computer · Graphite tower · native Babylon HD](context.jpg)

**Desktop computer · Graphite tower** · 1,460 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
