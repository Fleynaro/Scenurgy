# Dustpan

A tapered scoop with a flexible edge, curved cheeks and an upswept grip.

Gallery ID: `indoor-props/dustpan`. [Builder](index.ts).

![Generated Dustpan in the first preset](preview.jpg)

## Editable examples

- **Slate dustpan**: A tapered scoop with a flexible edge, curved cheeks and an upswept grip.
- **Broom pan**: Shallow collector and low grip.
- **Hand pan**: Compact scoop and deep walls.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `width`  | 160–357 mm |     275 | Width of the mouth.                                                            |
| `length` | 127–264 mm |     197 | Length of the tray.                                                            |
| `height` | 38–104 mm  |      71 | Height of the rear wall.                                                       |
| `taper`  | 2–37 %     |      19 | Rear narrowing.                                                                |
| `wall`   | 3–8 mm     |       5 | Floor thickness.                                                               |
| `lip`    | 7–32 mm    |      18 | Projection of the collecting edge.                                             |
| `handle` | 91–274 mm  |     161 | Grip length.                                                                   |
| `lift`   | 19–132 mm  |      64 | Rise above socket.                                                             |
| `grip`   | 9–21 mm    |      14 | Grip radius.                                                                   |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #37606A | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #26343A | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #D7A050 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 8 surface parts under `object`, including `underside`, `pan`, `cheek.-1`, `cheek.1`, `back`, `mount`, `squeegee`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |               360 |        14640 |            8 |
|   1 |               200 |         8304 |            8 |
|   2 |               120 |         5136 |            8 |

## Native Models review

![Dustpan · Slate dustpan · native Babylon HD](context.jpg)

**Dustpan · Slate dustpan** · 360 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
