# Bucket

A tapered pail with a rolled seam, adjustable bail and fitted grip.

Gallery ID: `indoor-props/bucket`. [Builder](index.ts).

![Generated Bucket in the first preset](preview.jpg)

## Editable examples

- **Galvanized pail**: A tapered pail with a rolled seam, adjustable bail and fitted grip.
- **Copper pail**: Broad vessel with a folded back loop.
- **Utility bucket**: Tall straight sides and a high bail.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 91–211 mm  |     151 | Mouth radius.                                                                  |
| `height` | 147–368 mm |     267 | Shell height.                                                                  |
| `base`   | 58–99 %    |      76 | Lower radius relative to mouth.                                                |
| `gauge`  | 2–9 mm     |       5 | Wall gauge.                                                                    |
| `bail`   | 104–263 mm |     174 | Distance from pivot to wire centre.                                            |
| `angle`  | 0–86 deg   |      19 | Swing toward the back.                                                         |
| `wire`   | 2–8 mm     |       4 | Radius of the bail.                                                            |
| `grip`   | 7–22 mm    |      14 | Grip radius.                                                                   |
| `beads`  | 0–5        |       2 | Stiffening rings.                                                              |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #8D9B9D | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #694523 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #C8A667 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 9 surface parts under `object`, including `pail`, `heel`, `lip`, `bail`, `pivot.-1`, `pivot.1`, `band.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3024 |        64416 |            9 |
|   1 |              1184 |        27264 |            9 |
|   2 |               288 |         8064 |            7 |

## Native Models review

![Bucket · Galvanized pail · native Babylon HD](context.jpg)

**Bucket · Galvanized pail** · 3,024 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
