# Scrub brush

A filleted hardwood block, optional bridge grip and independent bristle groups.

Gallery ID: `indoor-props/scrub-brush`. [Builder](index.ts).

![Generated Scrub brush in the first preset](preview.jpg)

## Editable examples

- **Scullery brush**: A filleted hardwood block, optional bridge grip and independent bristle groups.
- **Palm block**: Short, thick and unhandled.
- **Deck scrubber**: High bridge and pronounced splay.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length`    | 115–249 mm |     175 | Length of the stock.                                                           |
| `width`     | 49–102 mm  |      69 | Stock width.                                                                   |
| `thickness` | 13–35 mm   |      22 | Stock thickness.                                                               |
| `height`    | 23–61 mm   |      37 | Bristle length.                                                                |
| `columns`   | 7–19       |      13 | Clumps along the brush.                                                        |
| `rows`      | 3–7        |       5 | Clumps across the brush.                                                       |
| `splay`     | 0–25 %     |      12 | Outward widening of the footprint.                                             |
| `arch`      | 0–69 mm    |      43 | Optional bridge rise.                                                          |
| `grip`      | 6–15 mm    |      10 | Grip radius.                                                                   |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #B68242 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #613D27 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #D8AA60 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 69 surface parts under `object`, including `stock`, `tuft.0.0`, `tuft.0.1`, `tuft.0.2`, `tuft.0.3`, `tuft.0.4`, `tuft.1.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2680 |       103920 |           69 |
|   1 |              1556 |        62664 |           69 |
|   2 |               884 |        36552 |           69 |

## Native Models review

![Scrub brush · Scullery brush · native Babylon HD](context.jpg)

**Scrub brush · Scullery brush** · 2,680 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
