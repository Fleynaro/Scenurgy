# Rolled towel

A tight cloth roll with visible spiral ends, woven edge stripes and an optional central tie.

Gallery ID: `indoor-props/rolled-towel`. [Builder](index.ts).

![Generated Rolled towel in the first preset](preview.jpg)

## Editable examples

- **Spa bundle**: A tight cloth roll with visible spiral ends, woven edge stripes and an optional central tie.
- **Hand towel**: Short roll and close bands without sash.
- **Linen roll**: Wide bundle with one contrasting edge.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 181–534 mm |     344 | Roll length.                                                                   |
| `radius` | 42–109 mm  |      73 | Outer radius.                                                                  |
| `turns`  | 2–7        |       4 | Wound layers.                                                                  |
| `core`   | 8–32 %     |      16 | Inside radius relative to outer roll.                                          |
| `hem`    | 6–22 mm    |      11 | Width of folded selvedge.                                                      |
| `lines`  | 0–5        |       3 | Stripes per end.                                                               |
| `tie`    | 0–45 mm    |      24 | Width of optional centre sash.                                                 |
| `bias`   | 0–24 %     |      11 | Offset of sash from middle.                                                    |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #E8D6BA | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #416577 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #93612E | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 12 surface parts under `object`, including `roll`, `hem.-1`, `winding.-1`, `stripe.-1.0`, `stripe.-1.1`, `stripe.-1.2`, `hem.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2840 |        82992 |           12 |
|   1 |              1168 |        37152 |           12 |
|   2 |               320 |        13440 |           10 |

## Native Models review

![Rolled towel · Spa bundle · native Babylon HD](context.jpg)

**Rolled towel · Spa bundle** · 2,840 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
