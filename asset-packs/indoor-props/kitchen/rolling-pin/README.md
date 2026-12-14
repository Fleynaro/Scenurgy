# Rolling pin

A rolling barrel with contrasting end grain, turned grips and raised bearing collars.

Gallery ID: `indoor-props/rolling-pin`. [Builder](index.ts).

![Generated Rolling pin in the first preset](preview.jpg)

## Editable examples

- **Honey beech**: A rolling barrel with contrasting end grain, turned grips and raised bearing collars.
- **Heavy bakery pin**: Large parallel barrel, wide bearing collars and short handles.
- **Confectioner**: Tapered small barrel with long dark grips.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 170–450 mm |     285 | Straight barrel length.                                                        |
| `radius` | 21–53 mm   |      35 | Barrel radius at its centre.                                                   |
| `taper`  | 0–31 %     |       9 | Reduction at the ends.                                                         |
| `handle` | 55–149 mm  |      96 | Exposed grip length per end.                                                   |
| `grip`   | 11–20 mm   |      17 | Maximum grip radius.                                                           |
| `waist`  | 45–91 %    |      66 | Grip waist radius relative to its end.                                         |
| `collar` | 3–18 mm    |       8 | Axle collar width.                                                             |
| `rings`  | 0–4        |       2 | Burnished rings near the ends.                                                 |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #D2995F | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #773E27 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #EBB972 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 9 surface parts under `object`, including `roller`, `bearing.-1`, `bearing.1`, `grip.-1`, `grip.1`, `ring.-1.0`, `ring.-1.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2192 |        51744 |            9 |
|   1 |               768 |        21504 |            9 |
|   2 |               192 |         5760 |            5 |

## Native Models review

![Rolling pin · Honey beech · native Babylon HD](context.jpg)

**Rolling pin · Honey beech** · 2,192 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
