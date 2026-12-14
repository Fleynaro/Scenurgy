# Stockpot

A twin-handled stockpot with an optional domed lid and rolled reinforcing hoops.

Gallery ID: `indoor-props/stockpot`. [Builder](index.ts).

![Generated Stockpot in the first preset](preview.jpg)

## Editable examples

- **Tomato enamel**: A twin-handled stockpot with an optional domed lid and rolled reinforcing hoops.
- **Open stew pot**: An open wider pot with a rounded belly and deeper carry loops.
- **Tall preserving pot**: Straight walls, high lid and narrow fittings.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key          | Range      | Default | Purpose                                                                        |
| :----------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`     | 90–195 mm  |     133 | Outer wall radius.                                                             |
| `height`     | 120–260 mm |     188 | Side wall height.                                                              |
| `belly`      | 0–21 %     |       5 | Extra swell at the middle of the vessel.                                       |
| `handle`     | 30–86 mm   |      49 | Side loop projection.                                                          |
| `span`       | 47–135 mm  |      88 | Distance between loop anchors.                                                 |
| `gauge`      | 4–11 mm    |       7 | Carry loop cross section.                                                      |
| `dome`       | 0–73 mm    |      32 | Lid rise; zero removes the lid and exposes the inside.                         |
| `loopHeight` | 17–56 mm   |      28 | Clearance under the raised lid loop.                                           |
| `hoops`      | 0–4        |       2 | Independent steel reinforcements near the foot.                                |
| `scale`      | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`      | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`       | sRGB8      | #B55132 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`     | sRGB8      | #31292A | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`       | sRGB8      | #B6C1CB | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`     | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`       | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`     | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 13 surface parts under `object`, including `vessel`, `cover`, `rolled-rim`, `anchor.-1.-1`, `anchor.-1.1`, `anchor.1.-1`, `anchor.1.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4520 |        94800 |           13 |
|   1 |              1776 |        39840 |           13 |
|   2 |               472 |        12720 |           11 |

## Native Models review

![Stockpot · Tomato enamel · native Babylon HD](context.jpg)

**Stockpot · Tomato enamel** · 4,520 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
