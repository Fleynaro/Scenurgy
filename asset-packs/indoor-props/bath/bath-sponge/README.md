# Bath sponge

A rounded sponge with optional scrub layer, separately labelled pore impressions and cord.

Gallery ID: `indoor-props/bath-sponge`. [Builder](index.ts).

![Generated Bath sponge in the first preset](preview.jpg)

## Editable examples

- **Ochre sponge**: A rounded sponge with optional scrub layer, separately labelled pore impressions and cord.
- **Guest pad**: Round corners, plain foam and a long loop.
- **Household scrub**: Flat wide slab and coarse dark lining.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range     | Default | Purpose                                                                        |
| :--------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `length`   | 94–209 mm |     148 | Pad length.                                                                    |
| `width`    | 68–138 mm |      91 | Width of pad.                                                                  |
| `height`   | 23–71 mm  |      43 | Foam depth.                                                                    |
| `rounding` | 13–53 mm  |      29 | Corner rounding.                                                               |
| `liner`    | 0–15 mm   |       7 | Optional scouring layer.                                                       |
| `spots`    | 0–74      |      37 | Number of visible pores.                                                       |
| `size`     | 1–5 mm    |       3 | Largest pore radius.                                                           |
| `loop`     | 0–43 mm   |      23 | Hanging loop projection.                                                       |
| `cord`     | 2–5 mm    |       3 | Cord radius.                                                                   |
| `scale`    | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8     | #E0AD53 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8     | #567971 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8     | #99552A | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 40 surface parts under `object`, including `liner`, `foam`, `pore.0`, `pore.1`, `pore.2`, `pore.3`, `pore.4`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              5040 |       128448 |           40 |
|   1 |              2016 |        60672 |           40 |
|   2 |               104 |         3792 |            3 |

## Native Models review

![Bath sponge · Ochre sponge · native Babylon HD](context.jpg)

**Bath sponge · Ochre sponge** · 5,040 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
