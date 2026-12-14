# Broom

Bound straw reeds in a flared fan with a fitted wooden handle.

Gallery ID: `indoor-props/broom`. [Builder](index.ts).

![Generated Broom in the first preset](preview.jpg)

## Editable examples

- **Hearth broom**: Bound straw reeds in a flared fan with a fitted wooden handle.
- **Village besom**: Heavy branches and a long staff.
- **Pantry brush**: Short narrow brush with close bindings.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range       | Default | Purpose                                                                        |
| :--------- | :---------- | ------: | :----------------------------------------------------------------------------- |
| `length`   | 600–1460 mm |    1060 | Handle length above socket.                                                    |
| `shaft`    | 9–22 mm     |      14 | Pole radius.                                                                   |
| `bristles` | 148–341 mm  |     252 | Brush length.                                                                  |
| `spread`   | 130–359 mm  |     234 | Width at the tips.                                                             |
| `bundle`   | 39–103 mm   |      68 | Width at top of binding.                                                       |
| `tufts`    | 11–33       |      22 | Reed clusters across the fan.                                                  |
| `layers`   | 2–4         |       3 | Depth rows.                                                                    |
| `curl`     | 0–55 mm     |      19 | Side bend at the tips.                                                         |
| `bands`    | 1–5         |       3 | Binding row count.                                                             |
| `cap`      | 0–61 mm     |      32 | Painted crown length.                                                          |
| `scale`    | 50–180 %    |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %    |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8       | #C69447 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8       | #845634 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8       | #B84928 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %     |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %     |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2         |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 72 surface parts under `object`, including `reeds.0.0`, `reeds.0.1`, `reeds.0.2`, `reeds.0.3`, `reeds.0.4`, `reeds.0.5`, `reeds.0.6`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              7720 |       191184 |           72 |
|   1 |              2944 |        85632 |           72 |
|   2 |              1364 |        47784 |           72 |

## Native Models review

![Broom · Hearth broom · native Babylon HD](context.jpg)

**Broom · Hearth broom** · 7,720 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
