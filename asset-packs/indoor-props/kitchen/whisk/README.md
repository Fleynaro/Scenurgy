# Balloon whisk

A wire whisk with independently bowed loops, a turned handle and a crimped throat.

Gallery ID: `indoor-props/whisk`. [Builder](index.ts).

![Generated Balloon whisk in the first preset](preview.jpg)

## Editable examples

- **Beech balloon**: A wire whisk with independently bowed loops, a turned handle and a crimped throat.
- **Sauce whisk**: Small stiff balloon with five thick loops and a long handle.
- **Pastry whisk**: Wide fine loops with a long, close neck.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range      | Default | Purpose                                                                        |
| :-------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length`  | 103–242 mm |     177 | Balloon length from ferrule to tip.                                            |
| `radius`  | 24–57 mm   |      39 | Maximum loop radius.                                                           |
| `loops`   | 3–12       |       7 | Number of separate wire loops.                                                 |
| `wire`    | 1–3 mm     |       1 | Wire radius.                                                                   |
| `bow`     | 35–95 %    |      64 | Controls how late the wire opens toward its tip.                               |
| `stagger` | 0–25 mm    |      10 | Separation between the ends of successive loops.                               |
| `handle`  | 83–176 mm  |     132 | Length of the turned grip.                                                     |
| `grip`    | 8–21 mm    |      14 | Outer grip radius.                                                             |
| `ferrule` | 9–31 mm    |      20 | Length of the compressed metal binding.                                        |
| `scale`   | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8      | #B5C5C8 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8      | #613320 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8      | #D6AE6A | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 9 surface parts under `object`, including `handle`, `ferrule`, `wire.0`, `wire.1`, `wire.2`, `wire.3`, `wire.4`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3690 |        73428 |            9 |
|   1 |              1366 |        29484 |            9 |
|   2 |               434 |        10596 |            9 |

## Native Models review

![Balloon whisk · Beech balloon · native Babylon HD](context.jpg)

**Balloon whisk · Beech balloon** · 3,690 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
