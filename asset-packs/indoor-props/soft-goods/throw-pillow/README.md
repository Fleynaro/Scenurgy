# Throw pillow

A stuffed cushion with independent puff, corner pinch, inset tuft and contrasting piping.

Gallery ID: `indoor-props/throw-pillow`. [Builder](index.ts).

![Generated Throw pillow in the first preset](preview.jpg)

## Editable examples

- **Velvet cushion**: A stuffed cushion with independent puff, corner pinch, inset tuft and contrasting piping.
- **Bolster pillow**: Oblong shallow cushion without a centre button.
- **Tufted silk**: High loft with a deep central pinch and thick piping.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 266–724 mm |     477 | Main seam length.                                                              |
| `width`  | 221–654 mm |     413 | Width across the seam.                                                         |
| `puff`   | 42–158 mm  |      93 | Maximum loft per side.                                                         |
| `pinch`  | 0–68 %     |      29 | Corner pull.                                                                   |
| `tuft`   | 0–73 %     |      41 | Depth of the central button depression.                                        |
| `button` | 0–31 mm    |      17 | Button radius.                                                                 |
| `cord`   | 1–9 mm     |       5 | Seam cord radius.                                                              |
| `crease` | 0–17 %     |       8 | Ripple amplitude.                                                              |
| `folds`  | 3–11       |       6 | Number of gather ripples.                                                      |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #376466 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #7BB0A4 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #DFB362 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 7 surface parts under `object`, including `cover.-1`, `long-pipe.-1`, `short-pipe.-1`, `long-pipe.1`, `short-pipe.1`, `button`, `cover.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              5848 |       113856 |            7 |
|   1 |              1648 |        34896 |            7 |
|   2 |               424 |        10272 |            7 |

## Native Models review

![Throw pillow · Velvet cushion · native Babylon HD](context.jpg)

**Throw pillow · Velvet cushion** · 5,848 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
