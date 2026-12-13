# Frying pan

A shallow skillet with a contrasting cooking surface, flared sides and a hanging eye.

Gallery ID: `indoor-props/frying-pan`. [Builder](index.ts).

![Generated Frying pan in the first preset](preview.jpg)

## Editable examples

- **Blue camp skillet**: A shallow skillet with a contrasting cooking surface, flared sides and a hanging eye.
- **Heavy cast iron**: Short dark grip and a thick base, deep upright walls.
- **Crêpe pan**: Thin low wall, generous flare and a raised handle.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 82–185 mm  |     128 | Outer lip radius.                                                              |
| `height` | 26–76 mm   |      43 | Rise from table to rim.                                                        |
| `flare`  | 7–35 %     |      21 | Side flare measured as a fraction of lip radius.                               |
| `floor`  | 3–10 mm    |       6 | Heat spreader thickness.                                                       |
| `reach`  | 116–255 mm |     186 | Projecting handle length.                                                      |
| `rise`   | 12–69 mm   |      33 | Lift at the end of the grip.                                                   |
| `width`  | 22–49 mm   |      33 | Wooden grip width.                                                             |
| `eye`    | 5–15 mm    |      10 | Radius of the brass hanging loop.                                              |
| `pins`   | 0–4        |       2 | Number of inset brass rivets.                                                  |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #37516A | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #825434 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #BDA05A | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 8 surface parts under `object`, including `shell`, `lining`, `anchor`, `edge`, `eye`, `pin.0`, `pin.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2168 |        46512 |            8 |
|   1 |               880 |        20352 |            8 |
|   2 |               296 |         7056 |            6 |

## Native Models review

![Frying pan · Blue camp skillet · native Babylon HD](context.jpg)

**Frying pan · Blue camp skillet** · 2,168 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
