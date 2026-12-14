# Lantern

Indoor carry lantern with enclosed glazing, separate burner, cast frame, vented roof and bail.

![Lantern, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Carriage lantern**, not a concept illustration. Open `/models.html?model=indoor-props/lantern` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Carriage lantern**: Bronze-coloured frame and a tall carrying bail.
- **Utility light**: Short square body with a cool emitter and one rail.
- **Hanging glass**: Tall narrow glazing, fine corner posts and a high cap.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key          | Range        | Step |   Default | Meaning                                                                              |
| ------------ | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`      | 85 … 269 mm  |    1 |       156 | Frame width.                                                                         |
| `depth`      | 79 … 208 mm  |    1 |       138 | Frame depth.                                                                         |
| `height`     | 115 … 419 mm |    1 |       227 | Glazing compartment height.                                                          |
| `post`       | 5 … 19 mm    |    1 |        10 | Width of corner stock.                                                               |
| `roof`       | 24 … 118 mm  |    1 |        66 | Height of the tapered rain cap.                                                      |
| `bail`       | 0 … 148 mm   |    1 |        83 | Loop rise. Zero removes the handle.                                                  |
| `crossbars`  | 0 … 5        |    1 |         2 | Horizontal rails per glazed face.                                                    |
| `ventCount`  | 3 … 13       |    1 |         7 | Upper vent count on each side.                                                       |
| `lightColor` | 0 … 16777215 |    1 | `#ffad4f` | Emissive glass colour, packed sRGB8.                                                 |
| `brightness` | 0 … 2        | 0.01 |      0.58 | Self-emission, not a scene light or luminous flux. Zero gives an unlit material.     |
| `size`       | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`      | 0 … 16777215 |    1 | `#5e6051` | Main coating, packed sRGB8.                                                          |
| `trim`       | 0 … 16777215 |    1 | `#c69a55` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`   | 0 … 1        | 0.01 |      0.65 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`     | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`       | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`        | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 168.4 × 416.0 × 168.4 mm. Pick families: `frame`, `pane`, `guard`, `hood`, `burner`, `handle`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      2388 |        71112 |     5 |            26 |
| 1   |       688 |        20784 |     4 |            19 |
| 2   |       320 |        11664 |     4 |            15 |

## Native Models review

![Lantern · Carriage lantern · native Babylon HD](context.jpg)

**Lantern · Carriage lantern** · 2,388 triangles · 1 live practical.

[HD settings and reproduction](../../README.md#native-models-review)
