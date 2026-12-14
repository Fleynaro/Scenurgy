# Camera

Interchangeable lens camera with grip, zoom barrel, viewfinder hood and independent control hardware.

![Camera, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Photo body**, not a concept illustration. Open `/models.html?model=indoor-props/camera` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Photo body**: Standard lens, broad grip and a raised finder.
- **Travel rangefinder**: Compact body with a pancake lens and no hood.
- **Long focus**: Extended barrel with six relief bands.

## Retained Gallery inspection

**Interact**: telescoping barrel and rigid zoom collars. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`      | 95 … 191 mm  |    1 |       141 | Camera body width.                                                                   |
| `height`     | 58 … 146 mm  |    1 |        91 | Camera body height.                                                                  |
| `depth`      | 27 … 82 mm   |    1 |        52 | Distance through the body.                                                           |
| `lensRadius` | 16 … 55 mm   |    1 |        36 | Front lens radius subject to body clearance.                                         |
| `extension`  | 22 … 180 mm  |    1 |        72 | Lens projection from the body.                                                       |
| `rings`      | 1 … 6        |    1 |         3 | Focus and zoom collars.                                                              |
| `finder`     | 0 … 32 mm    |    1 |        20 | Raised viewfinder hood height.                                                       |
| `grip`       | 3 … 34 mm    |    1 |        18 | Handgrip projection.                                                                 |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#434850` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#c88444` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 141.0 × 111.0 × 129.6 mm. Pick families: `body`, `lens`, `finder`, `controls`, `rear`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      1808 |        51168 |     5 |            17 |
| 1   |       612 |        17112 |     5 |            12 |
| 2   |        92 |         3816 |     3 |             5 |

## Native Models review

![Camera · Photo body · native Babylon HD](context.jpg)

**Camera · Photo body** · 1,808 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
