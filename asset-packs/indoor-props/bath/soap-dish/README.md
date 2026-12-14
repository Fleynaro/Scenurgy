# Soap dish

A raised ceramic tray with draining ribs, rubber contacts and an optional soap bar.

Gallery ID: `indoor-props/soap-dish`. [Builder](index.ts).

![Generated Soap dish in the first preset](preview.jpg)

## Editable examples

- **Glazed tray**: A raised ceramic tray with draining ribs, rubber contacts and an optional soap bar.
- **Guest soap**: Small tray with a new bar.
- **Travel tray**: Shallow lip and close slats.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range      | Default | Purpose                                                                        |
| :--------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length`   | 108–201 mm |     152 | External length.                                                               |
| `width`    | 76–141 mm  |     102 | External width.                                                                |
| `floor`    | 6–18 mm    |      10 | Tray stock.                                                                    |
| `rim`      | 6–24 mm    |      14 | Raised lip height.                                                             |
| `rounding` | 8–26 mm    |      16 | Corner radius.                                                                 |
| `ribs`     | 3–11       |       7 | Number of drainage rails.                                                      |
| `rail`     | 2–6 mm     |       4 | Ridge height.                                                                  |
| `feet`     | 2–9 mm     |       5 | Rubber foot height.                                                            |
| `soap`     | 0–35 mm    |       0 | Optional soap bar thickness.                                                   |
| `scale`    | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8      | #D3DED1 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8      | #B68B63 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8      | #4E8B86 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 16 surface parts under `object`, including `tray`, `long.-1`, `end.-1`, `long.1`, `end.1`, `foot.-1.-1`, `foot.-1.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1344 |        56448 |           16 |
|   1 |               704 |        29568 |           16 |
|   2 |               448 |        18816 |           16 |

## Native Models review

![Soap dish · Glazed tray · native Babylon HD](context.jpg)

**Soap dish · Glazed tray** · 1,344 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
